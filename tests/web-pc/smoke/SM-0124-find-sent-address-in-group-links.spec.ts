// Источник: Ввод ручных tests, строка dc5df7d8-836a-40b9-930e-b77523a6cf05
// Редакция: ae587d3082e85da1ce5b982a1d2812dfeec398cc04cdcab44239de047b6b0bf3
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { infoPanel } from '../fixtures/conferences/group';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';

test('SM-0124 Найти ссылку из сообщения среди вложений группы', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    const address = new URL('/contacts', page.url()).href;
    const text = 'TEST_Ссылка_' + crypto.randomUUID() + ' ' + address;
    await sendGroupText(page, text);
    await expect(groupMessage(peer, text).row).toBeVisible();
    const panel = await infoPanel(peer, name);
    await test.step('1. П2 нажать «Ссылки» в информационной панели группы.', async () => {
      await panel.getByTestId('action-button-open-link').click();
      // Ожидание 1: После шага 1 открыт список ссылок группы, в нём виден URL из отправленного сообщения.
      const details = peer.getByTestId('info-panel-details');
      await expect(details.getByTestId('info-panel-details-title')).toHaveText('Ссылки');
      await expect(details.getByText(address, { exact: true })).toBeVisible();
    });
  });
});
