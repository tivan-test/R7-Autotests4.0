// Источник: Ввод ручных tests, строка 6da6470e-7359-4340-b09e-a3e7efd54511
// Редакция: e12b6c8276038a793dbf87c060033e212c8f612b22f82a032b085845f8d546b3
import { expect, test } from '@playwright/test';
import { withTestGroup, messageSearch } from '../fixtures/group-notifications/group-management';
import { sendGroupText } from '../fixtures/group-notifications/revisions/8f876a6d38188441/rendered-group-search';
import { groupMessage } from '../fixtures/group-messages/rendered-group-message';

test('SM-0122 Перейти к выбранному сообщению из поиска по группе', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async () => {
    const first = 'TEST_Первое_' + crypto.randomUUID();
    // Keep the two-message precondition, but make the later message tall enough
    // that highlighting an already visible first message cannot pass as a jump.
    const second = 'TEST_Второе_' + crypto.randomUUID() + '\n' +
      Array.from({ length: 40 }, (_, i) => `Строка второго сообщения ${i + 1}`).join('\n');
    await sendGroupText(page, first);
    await sendGroupText(page, second);
    const search = messageSearch(page);
    await search.open.click();
    await search.search(first);
    const hit = search.rows.filter({ has: page.getByText(first, { exact: true }) });
    await expect(hit).toHaveCount(1);
    const target = groupMessage(page, first).row;
    await expect(target, 'До перехода найденное сообщение вне видимой истории').not.toBeInViewport();
    await test.step('1. Нажать найденное сообщение.', async () => {
      await hit.click();
      // Ожидание 1: После шага 1 история открывается на выбранном сообщении, оно временно выделяется.
      await expect(target).toHaveClass(/highlighted__/);
      await expect(target).toBeInViewport();
      const id = await target.evaluate(row => CSS.escape(row.id));
      expect(id).not.toBe('');
      // Техдолг: #VALUE; проверен: уникален и работает; MessageTemplateWrapper в истории группы.
      const selected = target.and(page.locator(`#${id}`)).filter({ visible: true });
      await expect(selected).toHaveClass(/^(?!.*highlighted__).*$/s, { timeout: 10000 });
      await expect(selected).toBeInViewport();
    });
  });
});
