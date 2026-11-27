import { retainEditorFailure } from '../../../editor-evidence';
import { expect, type Frame, type Locator, type Page, type TestInfo } from '@playwright/test';
import type { FileKind } from '../../collaborative-file';

export async function workspace(page: Page, filename: string, kind: FileKind, info?: Pick<TestInfo, 'attach'>) {
  const editorPath = kind === 'sheet' ? /\/apps\/spreadsheeteditor\/(?:main|mobile)\/index\.html$/i :
    /\/apps\/presentationeditor\/(?:main|mobile)\/index\.html$/i;
  const titles = [filename, filename + '*', filename + ' (Только чтение)', filename + ' (Read only)'];
  async function locate() {
    for (const frame of page.frames()) {
      if (!editorPath.test(new URL(frame.url() || 'about:blank').pathname)) continue;
      // Техдолг: #ws-canvas; проверен: уникален и работает; SDK WorkbookView рисует лист с ячейками на этом полотне.
      const sheet = frame.locator('#ws-canvas');
      // Техдолг: #id_viewer; проверен: уникален и работает; основное полотно SDK презентаций внутри presentationeditor.
      const slides = frame.locator('#id_viewer');
      const canvas = kind === 'sheet' ? sheet : slides;
      if (!await canvas.isVisible()) continue;
      // Техдолг: #title-doc-name; проверен: уникален и работает; поле имени файла классического заголовка.
      const header = frame.locator('#title-doc-name');
      // Техдолг: #rib-doc-name; проверен: уникален и работает; поле имени файла в интерфейсе с лентой.
      const ribbon = frame.locator('#rib-doc-name');
      const names = await header.or(ribbon).filter({ visible: true }).evaluateAll(elements =>
        elements.map(el => el instanceof HTMLInputElement ? el.value : el.textContent ?? ''));
      if (names.length ? names.every(name => titles.includes(name)) : await frame.title() === filename) return { frame, canvas };
    }
  }
  let found: Awaited<ReturnType<typeof locate>>;
  try {
    await expect.poll(async () => Boolean(found = await locate()), {
      message: 'В рамке соответствующего редактора видны полотно и точное имя файла из карточки',
    }).toBe(true);
  } catch (error) {
    await retainEditorFailure(page, info).catch(() => {});
    throw error;
  }
  if (!found) throw Error('Рабочая область редактора закрылась.');
  return found;
}

export async function selectB2(frame: Frame) {
  // Техдолг: #ce-cell-name; проверен: уникален и работает; поле адреса обновляет обработчик выбора ячейки.
  const address = frame.locator('#ce-cell-name');
  await address.fill('A2');
  await address.press('Enter');
  await expect(address).not.toBeFocused();
  await frame.page().keyboard.press('ArrowRight');
  // B2 должен записать сам редактор после навигации по листу.
  await expect(address).toHaveValue('B2');
  // Техдолг: #ce-cell-content; проверен: уникален и работает; контейнер строки формул или поле старой версии.
  const bar = frame.locator('#ce-cell-content');
  // Техдолг: #ce-scroll-content; проверен: уникален и работает; узел ввода в составной строке формул.
  const inner = bar.locator('#ce-scroll-content');
  await expect(bar).toBeVisible();
  return await inner.count() ? inner : bar;
}

export async function expectFormulaValue(field: Locator, text: string) {
  await expect(field).toBeVisible();
  await expect.poll(() => field.evaluate(el =>
    el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement ? el.value : (el as HTMLElement).innerText)).toBe(text);
}
