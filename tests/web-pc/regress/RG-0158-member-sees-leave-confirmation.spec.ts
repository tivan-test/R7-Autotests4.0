// Источник: Ввод ручных tests, строка c8bc6558-e29c-407a-93cd-90f9a98e1052
// Редакция: 8775789ef26c6410127986e43e356dcec9a54847b4dee0048d4e9fd6aeb2c6b0
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { infoPanel } from '../fixtures/conferences/group';
import { withTestCleanup } from '../fixtures/chat';

test('RG-0158 Открыть подтверждение выхода из группы', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const info = await infoPanel(peer, name);
    const modal = peer.getByTestId('modal').filter({ visible: true });
    await expect(modal).toBeHidden();
    await withTestCleanup({ page: peer, testInfo, cleanup: async () => {
      if (await modal.isVisible()) await modal.getByRole('button', { name: /^отменить$/i }).click();
      await expect(modal).toBeHidden();
    } }, async () => {
      await test.step('1. Нажать «Покинуть группу».', async () => {
        await info.getByTestId('action-button-leave-room').click();
        // Ожидание 1: После шага 1 появился вопрос «Вы действительно хотите покинуть группу?».
        await expect(modal.getByText('Вы действительно хотите покинуть группу?', { exact: true })).toBeVisible();
      });
    });
  });
});
