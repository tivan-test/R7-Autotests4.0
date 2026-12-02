// Источник: Ввод ручных tests, строка 87236f20-2b39-4a65-832c-8291f306a24a
// Редакция: 63e57584555da44480c767593954769b7a0b49d81448cb61711cc6c6713ad042
import { expect, test } from '@playwright/test';
import { fullAddress } from '../fixtures/group-invitations/invited-group';
import { wizardInvitation } from '../fixtures/group-members/access';

test('RG-0174 Увидеть приглашение в группу со ссылкой без добавочного номера', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await wizardInvitation(browser, page, testInfo, false, async f => {
    await test.step('1. Нажать «Создать».', () => f.create());
    await test.step('2. Прочитать окно «Приглашение».', async () => {
      // Ожидание 1: После шага 2 в приглашении есть ссылка на созданную группу. Указание набрать добавочный номер отсутствует.
      await expect(f.invite.modal).toContainText(f.name);
      await expect(f.invite.modal).not.toContainText(/добавочн(?:ый|ого|ому|ом)\s+номер|единый номер|\*\d+\*/i);
      await expect(f.invite.copy('Добавочный номер:')).toBeHidden();
      const url = new URL(await fullAddress(f.invite.link));
      expect(url.protocol).toMatch(/^https?:$/);
      await expect(f.invite.link).toBeVisible();
    });
  });
});
