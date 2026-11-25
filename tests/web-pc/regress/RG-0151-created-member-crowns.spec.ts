// Источник: Ввод ручных tests, строка d2d50d7c-4ab6-46f3-a7b3-9e0b5fe98660
// Редакция: 408bc5d70a512fd0d7bbd1720c75ff043a3897eba248ea117270912b805fc8de
import { expect, test } from '@playwright/test';
import { withRoleGroup,roleIcon } from '../fixtures/selected-members/revisions/6c4e7f7d9015f593/participants';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { infoPanel,openGroup,thirdName } from '../fixtures/conferences/group';
import { closeOptionalInvite } from '../fixtures/creation-options/group-creation';

test('RG-0151 Проверить роль после создания группы', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withRoleGroup(page,browser,testInfo,false,async ({name,submit}) => {
    await test.step('1. Нажать «Создать».', () => submit());
    await test.step('2. Закрыть приглашение, если оно показано.', () => closeOptionalInvite(page));
    await test.step('3. В «Информация о группе» открыть «Участники группы».', async () => {
      await page.goto('/chats'); await openGroup(page,name);
      const info=await infoPanel(page,name); await info.getByTestId('action-button-open-room-members').click();
      const members=page.getByTestId('info-panel-details').getByTestId('participant');
      const member=(person:string) => members.filter({has:page.getByTestId('participant-title').getByText(person,{exact:true})});
      const second=member(participantName(2)),third=member(thirdName());
      // Ожидание 1: После шага 3 у П2 видна отметка повышенной роли, у П3 она отсутствует.
      await expect(second).toBeVisible(); await expect(roleIcon(second)).toBeVisible();
      await expect(third).toBeVisible(); await expect(roleIcon(third)).toBeHidden();
    });
    await page.goto(page.url());
  });
});
