// Источник: Ввод ручных tests, строка c763f0f2-ed67-4d9c-845b-86ffc856add1
// Редакция: 792ff04c914f36bca5da60d433553fb7ce0be922a840d70b0598241df6a46aed
import { expect, test } from '@playwright/test';
import { withClosedGroup } from '../fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { openGroup } from '../fixtures/conferences/group';

test('SM-0102 Увидеть служебную запись о создании закрытой группы', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withClosedGroup(browser, page, testInfo, { staged: true }, async group => {
    await test.step('1. Нажать «Создать». В «Чатах» открыть группу по заданному названию.', async () => {
      await group.create();
      await openGroup(page, group.name);
      // Ожидание 1: После шага 1 в истории созданной группы видна служебная запись о создании. В ней указаны П1 и заданное название группы.
      const service = page.getByTestId('messages-list').getByTestId('message-bubble-wrapper').and(page.locator('[data-option="service"]')).filter({ hasText: 'создал(а) группу' });
      await expect(service).toHaveCount(1);
      await expect(service).toBeVisible();
      await expect(service).toContainText(participantName(1));
      await expect(service).toContainText(group.name);
    });
  });
});
