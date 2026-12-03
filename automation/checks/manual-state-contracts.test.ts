import { expect, test } from 'bun:test';
import { chromium, firefox, webkit } from '@playwright/test';
import { expectNeutralChat } from '../../tests/web-pc/fixtures/group-links/expired-access';
import { requireExtensionNumberOff } from '../../tests/web-pc/fixtures/conferences/required-extension-number';

for (const [engine, browserType] of Object.entries({ chromium, firefox, webkit })) {
  test(`MANUAL-STATE ${engine}: an expired link cannot hide an open chat behind an absent title`, async () => {
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage();
      const origin = 'http://r7-contract.invalid';
      await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<main data-testid="chat-main"></main>' }));
      const neutral = '<p>Ссылка не найдена</p><main data-testid="chat-main"><p>Выберите чат для начала общения!</p></main>';
      await page.goto(origin + '/chats/roomId/3-target');
      await page.setContent('<p>Ссылка не найдена</p><main data-testid="chat-main"><div data-testid="messages-list">Идёт загрузка</div></main>');
      expect(await expectNeutralChat(page, origin).catch(error => error)).toBeInstanceOf(Error);
      await page.goto(origin + '/chats');
      await page.setContent(neutral);
      await expectNeutralChat(page, origin);
      for (const id of ['messages-list', 'chat-keyboard-input']) {
        await page.getByTestId('chat-main').evaluate((main, id) => {
          const element = document.createElement('div'); element.dataset.testid = id; element.textContent = 'Данные чата'; main.append(element);
        }, id);
        expect(await expectNeutralChat(page, origin).catch(error => error)).toBeInstanceOf(Error);
        await page.getByTestId(id).evaluate(element => element.remove());
      }
      const sentinel = 'synthetic-private-invite-marker';
      await page.goto('http://other-contract.invalid/chats#join/' + sentinel);
      await page.setContent(neutral);
      const foreign = await expectNeutralChat(page, origin).catch(error => error);
      expect(foreign).toBeInstanceOf(Error);
      expect(String(foreign)).not.toContain(sentinel);
    } finally { await browser.close(); }
  }, 35_000);

  test(`MANUAL-STATE ${engine}: the mandatory extension switch must be present and operable`, async () => {
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage();
      await page.setContent('<form data-testid="wizard"></form>');
      const form = page.getByTestId('wizard');
      expect(await requireExtensionNumberOff(form).catch(error => error)).toBeInstanceOf(Error);
      await page.setContent('<form data-testid="wizard"><label data-testid="extension-number-switch-wrapper" style="display:block;padding:10px">' +
        '<input type="checkbox" checked style="position:absolute;opacity:0;width:1px;height:1px;pointer-events:none">' +
        '<span>Добавочный номер</span></label></form>');
      await requireExtensionNumberOff(form);
      expect(await form.getByLabel('Добавочный номер', { exact: true }).isChecked()).toBe(false);
      await requireExtensionNumberOff(form);
      await form.getByLabel('Добавочный номер', { exact: true }).evaluate(input => (input as HTMLInputElement).disabled = true);
      expect(await requireExtensionNumberOff(form).catch(error => error)).toBeInstanceOf(Error);
      await form.getByLabel('Добавочный номер', { exact: true }).evaluate(input => (input as HTMLInputElement).disabled = false);
      await form.getByText('Добавочный номер', { exact: true }).evaluate(label => (label as HTMLElement).style.display = 'none');
      expect(await requireExtensionNumberOff(form).catch(error => error)).toBeInstanceOf(Error);
    } finally { await browser.close(); }
  }, 30_000);
}
