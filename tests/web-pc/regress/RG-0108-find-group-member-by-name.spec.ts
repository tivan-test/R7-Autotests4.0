// Источник: Ввод ручных tests, строка afab03ef-de26-414c-915c-69ce1466c85a
// Редакция: 7b1c43833b3838b5d71a93af8861549ab0533a926baa4593f4e71b89951cdf89
import { expect, test } from '@playwright/test';
import { withTestGroup } from '../fixtures/group-notifications/group-management';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { members } from '../fixtures/group-search/revisions/9c8d8b539f18f332/members';

test('RG-0108 Поиск участника группы по имени', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  await withTestGroup(browser, page, testInfo, async (peer, name) => {
    expect(participantName(1)).toBe('Первый Авто Тестович');
    const list = members(peer);
    await test.step('1. Открыть «Участники группы».', () => list.open(name));
    await test.step('2. Ввести в поле поиска полное имя «Первый Авто Тестович».', async () => {
      await list.input.fill('Первый Авто Тестович');
      // Ожидание 1: После шага 2 в списке остался только «Первый Авто Тестович».
      await list.exact(['Первый Авто Тестович']);
      await expect(list.rows.getByText('Первый Авто Тестович', { exact: true })).toBeVisible();
    });
  });
});
