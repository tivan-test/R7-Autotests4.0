// Источник: Ввод ручных tests, строка 15890c99-0aff-445e-a5e9-bf872abf7dcf
// Редакция: b52814bd7f000ddc8323362ad3925e8d573839779aaa0da9f63226e22f653f80
import { expect, test } from '@playwright/test';
import { openGroup } from '../fixtures/conferences/group';
import { chatHeader } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';
import { withInvitation } from '../fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message';

test('RG-0156 Открыть доступ П3 после принятия заявки', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withInvitation(browser, page, testInfo, true, async f => {
    await f.submit();
    await f.selectRequest();
    await test.step('1. В заявках этой группы на П1 открыть заявку «Третий Авто Тестович» и одобрить её.', () => f.decide(true));
    await test.step('2. На П3 открыть группу из «Чатов».', async () => {
      await f.guest.goto('/chats');
      await openGroup(f.guest, f.name);
      // Ожидание 1: После шага 2 П3 может открыть чат с нужным названием и просматривать сообщения.
      await expect(chatHeader(f.guest)).toHaveText(f.name);
      await expect(f.guest.getByTestId('messages-list').getByTestId('message-text').filter({ hasText:f.text })).toBeVisible();
    });
  });
});
