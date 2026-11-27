// Источник: Ввод ручных tests, строка 82ff2775-dd22-4a34-ac1e-d370eb70a16d
// Редакция: cf2798271bfc75b2a3d553edcd41fc1016e99caa68d63f0d3782a811604faecb
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';

test('SM-0123 Открыть раздел по ссылке из сообщения', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer) => {
    const address = new URL('/contacts', page.url()).href;
    const marker = 'TEST_Ссылка_' + crypto.randomUUID();
    const text = marker + ' ' + address;
    await sendGroupText(page, text);
    const link = groupMessage(peer, marker).content.getByRole('link', { name: address, exact: true });
    await expect(link).toHaveAttribute('href', address);
    await test.step('1. П2 нажать ссылку в сообщении.', async () => {
      const separate = await link.getAttribute('target') === '_blank';
      const opened = separate ? peer.waitForEvent('popup') : Promise.resolve(peer);
      await link.click();
      const destination = await opened;
      try {
        // Ожидание 1: После шага 1 открыт раздел «Контакты» по отправленному адресу.
        await expect(destination).toHaveURL(address);
        // Техдолг: .contacts-list--address-book; проверен: уникален и работает; SM-0003, нужен testid списка контактов.
        const contacts = destination.locator('.contacts-list--address-book');
        await expect(contacts).toHaveCount(1);
        await expect(contacts).toBeVisible();
        await expect(contacts.getByRole('listitem').filter({ visible: true })).not.toHaveCount(0);
      } finally { if (separate) await destination.close(); }
    });
  });
});
