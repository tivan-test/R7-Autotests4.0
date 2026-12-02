// Источник: Ввод ручных tests, строка c0bc8441-e4b1-4ed9-8bfe-f83634c9788a
// Редакция: 0abdbb707e68f076afb419bd0222e8b4e6d1cdca7df7d871bef8890dac9dc95e
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { openPeerChat, withNewText, forwardPanel } from '../fixtures/personal-messages/private-text';
import { groupTile } from '../fixtures/conferences/group';

test('SM-0108 Открыть выбор чата для пересылки', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const chat = await openPeerChat(page);
    await withNewText(chat, testInfo, async f => {
      const sent = await f.send();
      await sent.getByTestId('message-bubble').click({ button: 'right' });
      const forward = page.getByTestId('context-menu').filter({ visible: true }).getByText('Переслать', { exact: true });
      const picker = forwardPanel(page);
      await expect(groupTile(peer, name)).toBeVisible();
      await test.step('1. Выбрать «Переслать» в меню этого сообщения.', async () => {
        await forward.click();
        // Ожидание 1: После шага 1 открыт выбор чата для пересылки.
        await expect(picker.heading).toBeVisible();
        await expect(picker.hint).toBeVisible();
      });
    });
  });
});
