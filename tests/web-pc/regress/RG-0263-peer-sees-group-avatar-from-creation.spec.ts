// Источник: Ввод ручных tests, строка 68b8f706-9e14-4ba4-9f72-f2c9e163b34c
// Редакция: c666ca4a92e1e6c57a05a88ddb8661459fa915cb41f0b4fe0a9f304e620bd172
import { expect, test } from '@playwright/test';
import { withCreatedGroup, closeOptionalInvite } from '../fixtures/creation-options/group-creation';
import { putAvatar, matchesAvatar } from '../fixtures/creation-options/wizard-avatar';
import { withPair, participantName } from '../fixtures/calls-and-stickers/call';
import { openGroup, infoPanel } from '../fixtures/conferences/group';

test('RG-0263 Проверить тот же аватар у участника', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withPair(browser, page, async peer => {
    const invited = participantName(2);
    await withCreatedGroup(page, testInfo, false, [invited], async (f, name, submit) => {
      await putAvatar(page, f.form);
      await f.members();
      await f.select(invited);
      await submit(f.create);
      await closeOptionalInvite(page);
      await peer.goto('/chats');
      await test.step('1. На П2 открыть созданную группу.', () => openGroup(peer, name));
      await test.step('2. На П2 открыть «Информация о группе».', async () => {
        const info = await infoPanel(peer, name);
        const avatar = info.getByTestId('chat-info-panel-room-info').getByTestId('avatar');
        // Ожидание 1: После шага 2 рядом с названием группы у П2 виден тот же рисунок.
        await expect(avatar).toBeVisible();
        await expect.poll(() => matchesAvatar(avatar)).toBe(true);
      });
    });
  });
});
