import { expect, type FileChooser, type Locator, type Page } from '@playwright/test';

export async function openFileChooser(page: Page, option: Locator) {
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), option.click()]);
  return picker;
}

export async function cancelWithoutFiles(picker: FileChooser) {
  // Playwright перехватывает системный выбор. Пустой список завершает его без передачи файла.
  await picker.setFiles([]);
  const numberOfFiles = await picker.element().evaluate(input =>
    input instanceof HTMLInputElement && input.type === 'file' ? input.files?.length : null);
  expect(numberOfFiles).toBe(0);
}
