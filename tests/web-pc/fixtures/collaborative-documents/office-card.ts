import { expect, type Locator, type Page } from '@playwright/test';
import { fileDialog } from '../attachment-ui';

export async function openCard(page: Page, row: Locator, filename: string, edit: boolean) {
  // Техдолг: .r7DocumentFragment__QFvcN; проверен: уникален и работает; MessageFragmentR7Document размещает команду открытия рядом с названием.
  const card = row.locator('.r7DocumentFragment__QFvcN').filter({ has: page.getByText(filename, { exact: true }) });
  await expect(card.getByText(filename, { exact: true })).toBeVisible();
  const command = card.getByText('Открыть', { exact: true });
  const dialog = fileDialog(page).filter({ hasText: /Открытие документа/i });
  let opened: Page | undefined;
  const capture = (popup: Page) => { opened = popup; };
  page.on('popup', capture);
  async function close() {
    page.off('popup', capture);
    if (opened && !opened.isClosed()) await opened.close();
    if (await dialog.isVisible()) await page.keyboard.press('Escape');
  }
  try {
    await command.click();
    await expect.poll(async () => Boolean(opened) || await dialog.isVisible()).toBe(true);
    return {
      async choose() {
        if (await dialog.isVisible()) {
          await dialog.getByRole('button', { name: edit ? /^открыть$/i : /^только для чтения$/i }).click();
        }
        await expect.poll(() => Boolean(opened)).toBe(true);
      },
      editor() {
        if (!opened) throw Error('Не открыто окно редактора.');
        return opened;
      },
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
