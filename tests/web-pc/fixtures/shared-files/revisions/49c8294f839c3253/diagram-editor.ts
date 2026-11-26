import { expect, type Frame, type Locator, type Page } from '@playwright/test';

type Cell = { id: string; vertex?: boolean };
type DrawGraph = {
  container: HTMLElement;
  getModel(): { cells: Record<string, Cell>; isVertex(cell: Cell): boolean };
  getView(): { getState(cell: Cell): { shape?: { node: Element }; text?: { node: Element }; style: Record<string, string> } | null };
};
type DrawUi = { editor: { graph: DrawGraph }; getCurrentFile?(): { getTitle(): string } | null };
declare global { interface Window { Draw?: { loadPlugin(callback: (ui: DrawUi) => void): void } } }

export async function diagramEditor(page: Page, filename: string) {
  async function locate() {
    const matches = [];
    for (const frame of page.frames()) {
      // Техдолг: .geDiagramContainer; проверен: уникален и работает; EditorUi.createDiv создаёт контейнер основного графа.
      const canvas = frame.locator('.geDiagramContainer').filter({ visible: true });
      if (await canvas.count() !== 1 || !await canvas.evaluate(el => [...el.querySelectorAll('svg')].some(svg =>
        svg.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && svg.getBoundingClientRect().width > 0))) continue;
      const file = await canvas.evaluate(el => {
        let title: string | undefined;
        window.Draw?.loadPlugin(ui => {
          if (ui.editor.graph.container === el) title = ui.getCurrentFile?.()?.getTitle();
        });
        return title;
      });
      if (file !== undefined && file !== filename) continue;
      // Техдолг: .geFilename; проверен: уникален и работает; имя файла в строке меню редактора диаграмм.
      const headers = await frame.locator('.geFilename').filter({ visible: true }).allInnerTexts();
      const tabTitle = await frame.title();
      const named = headers.length ? headers.length === 1 && headers[0].trim() === filename :
        tabTitle === filename || tabTitle.startsWith(filename + ' - ');
      if (named) matches.push({ frame, canvas });
    }
    return matches.length === 1 ? matches[0] : undefined;
  }
  let found: Awaited<ReturnType<typeof locate>>;
  await expect.poll(async () => !!(found = await locate()), {
    message: 'В одном экземпляре редактора открыты точное имя файла и видимое полотно схемы',
  }).toBe(true);
  if (!found) throw Error('Редактор схем закрыл рабочую область.');
  return found;
}

export async function rectangles(canvas: Locator) {
  return canvas.evaluate(el => {
    type Shape = { id: string; label: string; x: number; y: number };
    const result: Shape[] = [];
    function visible(node: Element) {
      const bounds = node.getBoundingClientRect();
      return node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && bounds.width > 0 && bounds.height > 0;
    }
    function collect(id: string, shape: Element, title?: Element) {
      if (!el.contains(shape) || (title && !el.contains(title))) return;
      const primitives = shape.matches('rect') ? [shape] : [...shape.querySelectorAll('rect,path,ellipse,polygon')].filter(visible);
      if (primitives.length !== 1 || !primitives[0].matches('rect') || !visible(primitives[0])) return;
      const rect = primitives[0];
      if (Number(rect.getAttribute('rx') ?? 0) || Number(rect.getAttribute('ry') ?? 0)) return;
      const labels = title ? (title.matches('text,foreignObject') ? [title] : [...title.querySelectorAll('text,foreignObject')]).filter(visible) : [];
      const unique = [...new Set(labels.map(label => label.textContent?.trim() ?? ''))];
      if (unique.length > 1) return;
      const r = rect.getBoundingClientRect(), c = el.getBoundingClientRect();
      result.push({ id, label: unique[0] ?? '', x: r.left + r.width / 2 - c.left, y: r.top + r.height / 2 - c.top });
    }
    let ready = false;
    window.Draw?.loadPlugin(ui => {
      const graph = ui.editor.graph;
      if (graph.container !== el) return;
      ready = true;
      const model = graph.getModel();
      for (const cell of Object.values(model.cells)) {
        if (!model.isVertex(cell)) continue;
        const state = graph.getView().getState(cell);
        if (!state?.shape || (state.style.shape && state.style.shape !== 'rectangle') || state.style.rounded === '1') continue;
        collect(cell.id, state.shape.node, state.text?.node);
      }
    });
    if (!ready) {
      const groups = [...el.querySelectorAll('svg [data-cell-id],svg [data-cellid]')];
      for (const group of groups) {
        if (group.querySelector('[data-cell-id],[data-cellid]')) continue;
        const id = group.getAttribute('data-cell-id') ?? group.getAttribute('data-cellid');
        if (id) collect(id, group, group);
      }
      if (!groups.length) throw Error('Редактор не предоставил сопоставление графических объектов с их ID.');
    }
    return result;
  });
}

type SlideShape = {
  isTitlePlaceholder?(): boolean;
  getPlaceholderType?(): number | undefined;
  getDocContent?(): { Content: { GetText(): string }[] } | null;
};
type SlidesSdk = { WordControl?: { m_oLogicDocument?: { GetCurrentSlide(): { cSld: { spTree: SlideShape[] } } } } };
export async function selectedSlideText(frame: Frame) {
  const page = frame.page();
  await expect.poll(() => frame.evaluate(() => document.hasFocus())).toBe(true);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(frame.url()).origin });
  const sentinel = 'TEST_Контроль_' + crypto.randomUUID();
  await frame.evaluate(v => navigator.clipboard.writeText(v), sentinel);
  const handle = await frame.evaluateHandle(() => document.activeElement);
  try {
    const focused = handle.asElement();
    if (!focused) throw Error('Элемент с фокусом для чтения заголовка не найден.');
    await focused.press('ControlOrMeta+a');
    await focused.press('ControlOrMeta+c');
  } finally { await handle.dispose(); }
  await expect.poll(() => frame.evaluate(() => navigator.clipboard.readText()).then(text => text !== sentinel)).toBe(true);
  const copied = (await frame.evaluate(() => navigator.clipboard.readText())).trim();
  const titles = await frame.evaluate(() => {
    const win = window as Window & { editor?: SlidesSdk; Asc?: { editor?: SlidesSdk }; AscFormat?: { phType_title: number; phType_ctrTitle: number } };
    const presentation = (win.editor ?? win.Asc?.editor)?.WordControl?.m_oLogicDocument?.GetCurrentSlide();
    if (!presentation) throw Error('В этой рамке отсутствует активный слайд редактора.');
    return presentation.cSld.spTree.filter(shape => {
      if (shape.isTitlePlaceholder) return shape.isTitlePlaceholder();
      const type = shape.getPlaceholderType?.();
      return type !== undefined && (type === win.AscFormat?.phType_title || type === win.AscFormat?.phType_ctrTitle);
    }).map(shape => shape.getDocContent?.()?.Content.map(p => p.GetText()).join('\n').trim());
  });
  expect(titles, 'Скопирован текст поля заголовка открытого слайда').toEqual([copied]);
  return copied;
}

export async function slidePosition(frame: Frame) {
  // Техдолг: #status-label-pages; проверен: уникален и работает; ONLYOFFICE PE Statusbar._updatePagesCaption.
  const status=frame.locator('#status-label-pages');
  await expect(status).toBeVisible();
  const values=(await status.innerText()).match(/\d+/g)?.map(Number);
  if (!values || values.length!==2 || values[0]<1 || values[1]<values[0]) throw Error('Строка состояния редактора не подтвердила номер и количество слайдов.');
  return { active:values[0], total:values[1] };
}
