import { expect, test } from 'bun:test';
import { chromium } from '@playwright/test';
import { expectPrivateHistoryHidden } from '../../tests/web-pc/fixtures/group-links/expired-access';

test('expired invitation rejects visible private history even when the group name is absent', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const controlText = 'TEST_Private_history_38ac';
    await page.setContent(`<p>Ссылка не найдена</p><main data-testid="chat-main"><div data-testid="messages-list"><div data-testid="message-text">Сообщение П1: ${controlText}</div></div></main>`);
    const failure = await expectPrivateHistoryHidden(page, controlText).then(() => undefined, (error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    await page.getByTestId('messages-list').evaluate(el => el.remove());
    await expectPrivateHistoryHidden(page, controlText);
  } finally { await browser.close(); }
}, 15_000);
