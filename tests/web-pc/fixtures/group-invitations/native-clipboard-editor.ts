import { expect, type Locator, type Page } from '@playwright/test';

export async function withLocalEditor(page: Page, body: (f: {editor:Locator; paste():Promise<string>}) => Promise<void>) {
  const context = page.context();
  const origin = new URL(page.url()).origin;
  const chromium = context.browser()?.browserType().name() === 'chromium';
  if (chromium) await context.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  const local = await context.newPage();
  try {
    const address = origin + '/test-local-editor-' + crypto.randomUUID();
    await local.route(address,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<label>Локальный редактор<textarea></textarea></label>'}));
    await local.goto(address);
    const editor = local.getByRole('textbox',{name:'Локальный редактор'});
    await expect(editor).toHaveValue('');
    await page.bringToFront();
    await body({editor, async paste() {
      const before = await editor.inputValue();
      if (chromium) {
        await page.bringToFront();
        await expect.poll(() => page.evaluate(async () => Boolean(await navigator.clipboard.readText()))).toBe(true);
      }
      await local.bringToFront();
      await editor.focus();
      await editor.press('ControlOrMeta+v');
      await expect.poll(() => editor.inputValue().then(text => text !== before)).toBe(true);
      return editor.inputValue();
    }});
  } finally { await local.close(); }
}

export function renderedConditions(modal: Locator) {
  return {
    phone: modal.getByText(/Позвоните на единый номер.*наберите добавочный номер/is),
    expiry: modal.getByText(/Доступ по ссылке (?:не ограничен|будет предоставлен до|до|действует до)/i),
  };
}
