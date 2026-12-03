// Источник: Ввод ручных tests, строка d4712885-d92d-4dc9-a99e-4014a9a3b0b0
// Редакция: 3fdeb723869825500f0f0e0c47cebc9abdce24624fcf31300e97f1060d1d17b8
import { expect, test } from '@playwright/test';
import { chatHeader, contactInfo, contactChoice, withCommonGroup } from '../fixtures/contact-cards/revisions/e97dad6b1b9231ec/contact';
import { groupTile } from '../fixtures/conferences/group';
import { participantName } from '../fixtures/calls-and-stickers/call';

test('SM-0078 Поместить контакт П2 в редактор выбранной группы', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withCommonGroup(browser, page, testInfo, async group => {
    const { info } = await contactInfo(page);
    await info.getByTestId('action-button-share-contact').click();
    await expect(contactChoice(page)).toBeVisible();
    const main = page.getByTestId('chat-main');
    const input = main.getByTestId('chat-keyboard-input');
    const mention = '@' + participantName(2);
    // Техдолг: span.text--highlight[contenteditable="false"]; проверен: уникален и работает; useTextApplyFormat. Нужен testid сущности контакта.
    const entity = input.locator('span.text--highlight[contenteditable="false"]');
    await expect(entity).toHaveCount(1);
    await expect(entity).toHaveText(mention);
    await expect(entity).toHaveAttribute('data-userid', /^[a-z0-9_-]+$/i);
    const peerId = await entity.getAttribute('data-userid');
    expect(peerId).toBeTruthy();
    await test.step('1. Выбрать только созданную тестовую группу.', async () => {
      const tile = groupTile(page, group);
      await tile.click();
      // Ожидание 1: После шага 1 открыта выбранная группа, в её редакторе находится ссылка на контакт П2.
      await expect(tile).toHaveAttribute('data-state', 'active');
      const active = page.getByTestId('chats-list').getByTestId('chat-item').and(page.locator('[data-state="active"]'));
      await expect(active).toHaveCount(1);
      await expect(main).toBeVisible();
      await expect(chatHeader(page)).toHaveText(group);
      await expect(entity).toHaveCount(1);
      await expect(entity).toBeVisible();
      await expect(entity).toHaveText(mention);
      await expect.poll(async () => (await entity.getAttribute('data-userid')) === peerId).toBe(true);
    });
  });
});
