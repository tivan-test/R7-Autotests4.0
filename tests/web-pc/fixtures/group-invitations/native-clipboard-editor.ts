import { expect, type Locator, type Page } from '@playwright/test';

export async function withLocalEditor(page: Page, body: (f: {editor:Locator; paste():Promise<string>}) => Promise<void>) {
  const context = page.context();
  const origin = new URL(page.url()).origin;
  const chromium = context.browser()?.browserType().name() === 'chromium';
  if (chromium) await context.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  const local = await context.newPage();
  try {
    const address = origin + '/test-local-editor-' + crypto.randomUUID();
    await local.route(address, route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><meta charset="utf-8"><label>Локальный редактор<textarea></textarea></label>',
    }));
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

export async function copyInvitationAddress(page: Page, expected: string, copy: () => Promise<void>) {
  let address = '';
  await withLocalEditor(page, async sink => {
    const sentinel = 'TEST_Буфер_' + crypto.randomUUID();
    await sink.editor.fill(sentinel);
    await sink.editor.press('ControlOrMeta+a');
    await sink.editor.press('ControlOrMeta+c');
    await sink.editor.clear();
    expect(await sink.paste() === sentinel, 'Проверочная строка действительно попала в буфер').toBe(true);
    await sink.editor.clear();
    await page.bringToFront();
    await copy();
    await expect.poll(async () => {
      await sink.editor.clear();
      address = await sink.paste();
      return address === expected;
    }, { message: 'В буфере полная ссылка, отображённая в информации о группе' }).toBe(true);
  });
  return address;
}

export function renderedConditions(modal: Locator) {
  return {
    phone: modal.getByText(/Позвоните на единый номер.*наберите добавочный номер/is),
    expiry: modal.getByText(/Доступ по ссылке (?:не ограничен|будет предоставлен до|до|действует до)/i),
  };
}
