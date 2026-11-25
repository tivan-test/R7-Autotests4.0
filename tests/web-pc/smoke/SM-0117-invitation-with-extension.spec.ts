// Источник: Ввод ручных tests, строка 5c7a7fe6-e2be-4d0a-9aad-1905a160a5c0
// Редакция: 2e1a6e60f114dbaa47a057615129c98a5b15518770d6480cad630afe0a97d082
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { fullAddress } from '../fixtures/group-invitations/invited-group';
import { wizardInvitation } from '../fixtures/group-members/access';

test('SM-0117 Увидеть ссылку и добавочный номер в окне приглашения', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await wizardInvitation(browser, page, testInfo, true, async f => {
    await test.step('1. Нажать «Создать».', () => f.create());
    await test.step('2. Прочитать окно «Приглашение».', async () => {
      // Ожидание 1: После шага 2 указаны введённое название и П1 как приглашающий. В тексте есть действующая ссылка на эту группу, указание на бессрочный доступ и добавочный номер.
      await expect(f.invite.modal).toContainText(f.name);
      await expect(f.invite.modal).toContainText(participantName(1));
      await expect(f.invite.modal).toContainText('Доступ по ссылке не ограничен');
      const number=f.invite.modal.getByText(/\*[1-9]\d*\*/).filter({visible:true});
      await expect(number).toBeVisible();
      await expect(number).toContainText(/\*[1-9]\d*\*/);
      const url = new URL(await fullAddress(f.invite.link));
      expect(url.protocol).toMatch(/^https?:$/);
      await expect(f.invite.link).toBeVisible();
    });
  });
});
