// Источник: Ввод ручных tests, строка 036bf811-cca1-4593-a6ce-e03e97a7c24e
// Редакция: 8a555c8c6fedc3a6a0d194da216467fca08dfb3a4e410e305442c6171de8b828
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { openPeerChat, withNewText, forwardPanel } from '../fixtures/personal-messages/private-text';
import { groupTile, openGroup } from '../fixtures/conferences/group';
import { readVisibleMessageTexts } from '../fixtures/channels/visible-message-payload';

test('SM-0106 Переслать сообщение в выбранную группу', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const chat = await openPeerChat(page);
    await withNewText(chat, testInfo, async f => {
      const sent = await f.send();
      await expect.poll(() => readVisibleMessageTexts(sent.getByTestId('message-text'))).toEqual([f.text]);
      await sent.getByTestId('message-bubble').click({ button: 'right' });
      const forward = page.getByTestId('context-menu').filter({ visible: true }).getByText('Переслать', { exact: true });
      const picker = forwardPanel(page);
      await forward.click();
      await expect(picker.heading).toBeVisible();
      await test.step('1. Выбрать только ранее созданную тестовую группу.', async () => {
        const group = groupTile(page,name);
        await expect(group.getByTestId('chat-name')).toHaveText(name);
        await group.click();
        await expect(group).toHaveAttribute('data-state','active');
      });
      await test.step('2. Отправить пересылаемое сообщение.', () => page.getByTestId('chat-keyboard-send-button').click());
      await test.step('3. П2 открыть группу.', async () => {
        await openGroup(peer, name);
        const forwarded = peer.getByTestId('chat-main').getByTestId('messages-list')
          .getByTestId('message-bubble-wrapper').and(peer.locator('[data-state="forward"]'))
          .getByTestId('message-text');
        // Ожидание 1: После шага 3 сообщение из личной переписки появилось в выбранной группе.
        await expect.poll(async () => (await readVisibleMessageTexts(forwarded)).filter(text => text === f.text))
          .toEqual([f.text]);
      });
    });
  });
});
