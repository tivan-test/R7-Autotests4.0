// Источник: Ввод ручных tests, строка 102f66bc-d383-46c6-83df-2a1f9757ad99
// Редакция: 98391e1057e36c8b4290a6b92506d14640a7143a52c8d61b1cceb394b7c3c5c8
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { withInvitedGroup, accessPanel } from '../fixtures/group-invitations/invited-group';

test('RG-0161 Проверить группу без ссылки и добавочного номера', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withInvitedGroup(browser, page, testInfo, { link: false, extension: false }, async f => {
    const info = await test.step('1. Открыть панель «Информация о группе».', () => f.openOwnerPanel());
    const ui = accessPanel(info);
    await test.step('2. Прокрутить ниже списка вложений.', async () => {
      await info.getByTestId('action-button-open-room-members').scrollIntoViewIfNeeded();
      await expect(ui.address).toHaveCount(0);
      await expect(ui.number).toHaveCount(0);
    });
    await test.step('3. Открыть «Участники группы».', async () => {
      await info.getByTestId('action-button-open-room-members').click();
      // Ожидание 1: После шага 3 в панели нет ни ссылки для вступления, ни выделенного добавочного номера. Контакт П2 присутствует в «Участники группы».
      const members = page.getByTestId('info-panel-details');
      await expect(members.getByTestId('info-panel-details-title')).toHaveText('Участники группы');
      await expect(members.getByTestId('participant-title').getByText(participantName(2), { exact: true })).toBeVisible();
      await expect(members.getByTestId('access-link')).toHaveCount(0);
      await expect(members.getByTestId('chat-info-panel-external-number')).toHaveCount(0);
    });
  });
});
