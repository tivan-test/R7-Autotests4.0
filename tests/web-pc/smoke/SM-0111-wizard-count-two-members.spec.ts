// Источник: Ввод ручных tests, строка 2a1d2b51-7763-4301-a5fe-06246c7cbacb
// Редакция: 67ab8b630c5bbcc188d6b94593d63cdba6149cd39a0d4d8c92373796349115d9
import { expect, test } from '@playwright/test';
import { withThree } from '../fixtures/group-permissions/group-access';
import { thirdName, setOption } from '../fixtures/conferences/group';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { channelWizard } from '../fixtures/chat-dialogs/channel-wizard';
import { withTestCleanup } from '../fixtures/chat';

test('SM-0111 Увидеть счётчик двух выбранных участников в мастере группы', {
  tag: ['@smoke', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withThree(browser, page, async () => {
    const wiz = channelWizard(page);
    await withTestCleanup({ page, testInfo, cleanup: () => wiz.closeDraft() }, async () => {
      await wiz.openGroup();
      await wiz.name.fill('TEST_' + crypto.randomUUID());
      await wiz.next.click();
      await setOption(wiz.form, 'Внешняя ссылка', false);
      await setOption(wiz.form, 'Добавочный номер', false);
      await wiz.next.click();
      await wiz.next.click();
      await expect(wiz.title).toHaveText('Добавление участников');
      const count = wiz.form.getByTestId('add-participants-members-count-value');
      const chips = wiz.form.getByTestId('chip-item');
      await expect(chips).toHaveCount(0);
      async function choose(name: string) {
        await wiz.form.getByTestId('add-participants-search-input').fill(name);
        const row = wiz.form.getByTestId('contact-list-item').filter({ has: page.getByTestId('participant-title').getByText(name, { exact: true }) });
        await row.click();
        await expect(row).toHaveAttribute('data-state', 'checked');
      }
      await test.step('1. Найти «Второй Авто Тестович» и отметить его строку.', () => choose(participantName(2)));
      await test.step('2. Найти «Третий Авто Тестович» и отметить его строку.', async () => {
        await choose(thirdName());
        // Ожидание 1: После шага 2 счётчик выбранных равен 2.
        await expect(count).toBeVisible();
        await expect(count).toHaveText('2');
        await expect(chips).toHaveCount(2);
        const visibleChips = chips.filter({ visible: true });
        await expect(visibleChips).toHaveCount(2);
        await expect(visibleChips.getByText(participantName(2), { exact: true })).toBeVisible();
        await expect(visibleChips.getByText(thirdName(), { exact: true })).toBeVisible();
      });
    });
  });
});
