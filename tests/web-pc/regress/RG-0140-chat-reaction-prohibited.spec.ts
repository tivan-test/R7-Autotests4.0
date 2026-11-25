// Источник: Ввод ручных tests, строка 5bc4cce3-50a5-4843-8f83-379105813f67
// Редакция: 0ed5f8c328fa268afe544f4b157020d228d9c802b678cf17eed65ec1120da9cc
import { expect, test } from '@playwright/test';
import { withClosedGroup, controlMessage } from '../fixtures/group-reactions/revisions/9a9c1f39cf3656bd/closed-group';

test.use({ channel: 'chromium', launchOptions: { args: ['--use-fake-device-for-media-stream'] } });

test('RG-0140 Проверить запрет новой реакции в чате при разрешённых реакциях в звонке', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withClosedGroup(browser, page, testInfo, { chatReactions: false, requireMedia: true }, async group => {
    const { theirs } = await controlMessage(page, group);
    await test.step('1. На П2 открыть действия у контрольного сообщения.', () => theirs.open());
    await test.step('2. Проверить доступность новой реакции.', async () => {
      // Ожидание 1: После шага 2 новую реакцию на сообщение поставить нельзя.
      await expect(theirs.menu).toBeVisible();
      await expect(theirs.menu.getByText('Ответить', { exact: true })).toBeVisible();
      await expect.poll(() => theirs.menu.evaluate(menu => {
        const block = menu.previousElementSibling;
        return [...block?.querySelectorAll('ul') ?? []].filter(list =>
          [...list.classList].some(token => token.startsWith('reactions__')) && list.checkVisibility()).length;
      })).toBe(0);
      await expect(theirs.menu.getByText(/добавить реакцию|поставить реакцию/i)).toBeHidden();
    });
  });
});
