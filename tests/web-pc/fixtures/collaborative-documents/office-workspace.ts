import { expect, type Frame, type Page } from '@playwright/test';
import { type FileKind } from './collaborative-file';

function sheetCanvas(frame: Frame) {
  // Техдолг: #ws-canvas; проверен: уникален и работает; рабочее полотно табличного редактора.
  return frame.locator('#ws-canvas');
}
function slideCanvas(frame: Frame) {
  // Техдолг: #id_viewer; проверен: уникален и работает; основное полотно редактора презентаций.
  return frame.locator('#id_viewer');
}
export async function workspace(page: Page, filename: string, kind: FileKind) {
  await expect.poll(async () => {
    if ((await page.title()).includes(filename)) return true;
    for (const frame of page.frames()) if (await frame.getByText(filename, { exact: true }).filter({ visible: true }).count()) return true;
    return false;
  }).toBe(true);
  async function found() {
    for (const frame of page.frames()) if (await (kind === 'sheet' ? sheetCanvas(frame) : slideCanvas(frame)).isVisible()) return frame;
    return undefined;
  }
  await expect.poll(async () => !!(await found())).toBe(true);
  const frame = (await found())!;
  return { frame, canvas: kind === 'sheet' ? sheetCanvas(frame) : slideCanvas(frame) };
}

export async function selectB2(frame: Frame) {
  // Техдолг: #ce-cell-name; проверен: уникален и работает; адресное поле табличного редактора.
  const name = frame.locator('#ce-cell-name');
  await name.fill('B2');
  await name.press('Enter');
  await expect(name).toHaveValue('B2');
  // Техдолг: #ce-cell-content; проверен: уникален и работает; строка формул показывает значение выбранной ячейки.
  return frame.locator('#ce-cell-content');
}
