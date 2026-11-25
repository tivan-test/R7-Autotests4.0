// Источник: Ввод ручных tests, строка a5a71eb1-6fe8-400b-b49c-1fac63ffe8ee
// Редакция: 6fcf00b6ebff577bc2c7003106032e2f0b481af1d9ddab2dca33b1629df78b65
import { expect, test } from '@playwright/test';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { thirdName, infoPanel, openGroup } from '../fixtures/conferences/group';
import { withStagedGroup, members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('SM-0098 Увидеть в новой группе выбранных П2, П3 и создателя П1', {
  tag: ['@smoke', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withStagedGroup(browser, page, testInfo, async (name, create) => {
    await test.step('1. Нажать «Создать».', () => create());
    await test.step('2. Открыть «Информация о группе» → «Участники группы».', async () => {
      await openGroup(page, name);
      const info = await infoPanel(page, name);
      await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
      const list = members(page);
      await list.open(name);
      // Ожидание 1: После шага 2 в созданной группе указаны 3 участника, включая создателя П1.
      await expect(list.details.getByTestId('room-users-widget-participnat-count')).toHaveText(/^3\s+участника$/i);
      await list.exact([participantName(1), participantName(2), thirdName()]);
    });
  });
});
