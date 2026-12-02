import { retainEditorFailure } from '../editor-evidence';
import { expect, type Frame, type Page, type TestInfo } from '@playwright/test';

export async function diagramEditor(page: Page, filename: string, info?: Pick<TestInfo, 'attach'>) {
  async function locate() {
    const matches = [];
    for (const frame of page.frames()) {
      // Техдолг: .geDiagramContainer; проверен: уникален и работает; основной контейнер draw.io.
      const canvas = frame.locator('.geDiagramContainer').filter({ visible: true });
      if (await canvas.count() !== 1 || !await canvas.evaluate(el => [...el.querySelectorAll('svg')].some(svg =>
        svg.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && svg.getBoundingClientRect().width > 0))) continue;
      // Техдолг: .geFilename; проверен: уникален и работает; видимое имя открытого файла без названия приложения.
      const headers = await frame.locator('.geFilename').filter({ visible: true }).allInnerTexts();
      if (headers.length ? headers.length === 1 && headers[0].trim() === filename : await frame.title() === filename) {
        matches.push({ frame, canvas });
      }
    }
    return matches.length === 1 ? matches[0] : undefined;
  }
  let found: Awaited<ReturnType<typeof locate>>;
  try {
    await expect.poll(async () => !!(found = await locate()), { message: 'В одной рамке видны точное имя файла и полотно схемы' }).toBe(true);
  } catch (error) {
    await retainEditorFailure(page, info).catch(() => {});
    throw error;
  }
  if (!found) throw Error('Редактор схем закрыл рабочую область.');
  return found;
}

type ModelCell = { id: string };
type Graph = { container: Element; getModel(): { cells: Record<string, ModelCell>; isVertex(cell: ModelCell): boolean };
  getView(): { getState(cell: ModelCell): { shape?: { node: Element }; text?: { node: Element }; style: Record<string,string> } | null } };
type Snapshot = { vertices: string[]; rectangles: {id: string; label: string; x: number; y: number}[] };

function frameIdentity() {
  const path: number[] = [];
  let cursor: Window = window;
  while (cursor !== cursor.parent) {
    const parent = cursor.parent;
    let index = 0;
    while (index < parent.length && parent.frames[index] !== cursor) index++;
    path.unshift(index);
    cursor = parent;
  }
  return JSON.stringify([location.href, path]);
}

// Executed on the array returned by Chromium Runtime.queryObjects, in the existing editor's own realm.
function snapshot(this: Graph[]): Snapshot {
  const canvases = [...document.querySelectorAll('.geDiagramContainer')].filter(el => el.checkVisibility());
  const graphs = this.filter(graph => canvases.includes(graph.container) && typeof graph.getModel === 'function');
  if (graphs.length !== 1) throw Error('Не удалось выделить один граф видимого полотна.');
  const graph = graphs[0], el = graph.container, model = graph.getModel();
  const vertices = Object.values(model.cells).filter(cell => model.isVertex(cell));
  const ids = vertices.map(cell => cell.id);
  if (ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length) throw Error('Модель не подтвердила уникальные ID всех vertex.');
  const result: Snapshot = { vertices: ids, rectangles: [] };
  const visible = (node: Element) => node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
    node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0;
  for (const cell of vertices) {
    const state = graph.getView().getState(cell);
    if (!state?.shape || !el.contains(state.shape.node) || (state.style.shape && state.style.shape !== 'rectangle') ||
        state.style.rounded === '1') continue;
    const shape = state.shape.node;
    const primitives = (shape.matches('rect') ? [shape] : [...shape.querySelectorAll('rect,path,ellipse,polygon')]).filter(visible);
    if (primitives.length !== 1 || !primitives[0].matches('rect')) continue;
    const rect = primitives[0], title = state.text?.node;
    if (Number(rect.getAttribute('rx') ?? 0) || Number(rect.getAttribute('ry') ?? 0) || (title && !el.contains(title))) continue;
    const texts = title ? (title.matches('text,foreignObject') ? [title] : [...title.querySelectorAll('text,foreignObject')]).filter(visible) : [];
    const labels = [...new Set(texts.map(item => item.textContent?.trim() ?? ''))];
    if (labels.length > 1) continue;
    const r = rect.getBoundingClientRect(), c = el.getBoundingClientRect();
    result.rectangles.push({id:cell.id, label:labels[0] ?? '', x:r.left+r.width/2-c.left, y:r.top+r.height/2-c.top});
  }
  return result;
}

export async function drawingSnapshot(frame: Frame): Promise<Snapshot> {
  const page = frame.page(), context = page.context();
  const session = await context.newCDPSession(frame).catch(() => context.newCDPSession(page));
  const group = 'w29-' + crypto.randomUUID();
  try {
    const key = await frame.evaluate(frameIdentity);
    const realms: number[] = [];
    session.on('Runtime.executionContextCreated', ({context: realm}) => { if (realm.auxData?.isDefault) realms.push(realm.id); });
    await session.send('Runtime.enable');
    for (const realm of realms) {
      const match = await session.send('Runtime.evaluate', {contextId:realm, expression:'(' + frameIdentity.toString() + ')()', returnByValue:true});
      if (match.result.value !== key) continue;
      const prototype = await session.send('Runtime.evaluate', {contextId:realm, objectGroup:group,
        expression:'typeof mxGraph === "function" ? mxGraph.prototype : undefined'});
      if (!prototype.result.objectId) break;
      const objects = await session.send('Runtime.queryObjects', {prototypeObjectId:prototype.result.objectId, objectGroup:group});
      const result = await session.send('Runtime.callFunctionOn', {objectId:objects.objects.objectId!, functionDeclaration:snapshot.toString(),
        objectGroup:group, returnByValue:true});
      if (result.exceptionDetails) throw Error('Не удалось прочитать модель видимого графа: ' + result.exceptionDetails.exception?.description);
      return result.result.value as Snapshot;
    }
    throw Error('В выбранной рамке не найдена уже созданная модель mxGraph.');
  } finally {
    try { await session.send('Runtime.releaseObjectGroup',{objectGroup:group}); } finally { await session.detach(); }
  }
}
