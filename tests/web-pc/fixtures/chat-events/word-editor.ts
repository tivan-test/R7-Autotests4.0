import { expect, type Page, type TestInfo } from '@playwright/test';
import { retainEditorFailure } from '../editor-evidence';
import { copyFreshText } from '../native-clipboard-source';

export async function wordEditor(page: Page, filename: string, info?: Pick<TestInfo, 'attach'>) {
  async function locate() {
    for (const frame of page.frames()) {
      const path = new URL(frame.url() || 'about:blank').pathname;
      if (!/\/documenteditor\//i.test(path)) continue;
      // Техдолг: #id_viewer; проверен: уникален и работает; полотно приложения Document Editor.
      const canvas = frame.locator('#id_viewer');
      if (!await canvas.isVisible()) continue;
      // Техдолг: #title-doc-name; проверен: уникален и работает; поле заголовка в классическом интерфейсе редактора.
      const header = frame.locator('#title-doc-name');
      // Техдолг: #rib-doc-name; проверен: уникален и работает; поле заголовка в интерфейсе редактора с лентой.
      const ribbon = frame.locator('#rib-doc-name');
      const accepted = [filename, filename + '*', filename + ' (Только чтение)', filename + ' (Read only)'];
      const exact = await header.or(ribbon).filter({ visible: true }).evaluateAll((elements, titles) =>
        elements.some(element => element instanceof HTMLInputElement && titles.includes(element.value)), accepted);
      if (!exact && await frame.title() !== filename) continue;
      // Техдолг: #id_main_view; проверен: уникален и работает; область редактора содержит полотно и интерактивный слой над ним.
      const surface = frame.locator('#id_main_view');
      return { frame, canvas, surface };
    }
  }
  try {
    await expect.poll(async () => !!await locate(), { message: 'В рамке текстового редактора видны рабочая область и точное имя файла' }).toBe(true);
  } catch (error) {
    await retainEditorFailure(page, info).catch(() => {});
    throw error;
  }
  const found = await locate();
  if (!found) throw Error('Рабочая область текстового редактора закрылась.');
  return found;
}

export function paragraphsFromClipboard(text: string) {
  return text.split(/\r\n|\r|\n/);
}

export async function copyParagraphsFromWord(page: Page, filename: string, info?: Pick<TestInfo, 'attach'>) {
  const { surface } = await wordEditor(page, filename, info);
  const copied = await copyFreshText(page, async () => {
    await surface.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+c');
  });
  return paragraphsFromClipboard(copied);
}
