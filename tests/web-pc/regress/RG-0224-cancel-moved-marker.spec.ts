// Источник: Ввод ручных tests, строка 86c6719a-36f1-4f88-ab9b-c567978fb6d0
// Редакция: dc56dac342abf4dcc1e495694ef6dfb15f13bc8bf9bfe51ee523579435b208f2
import { expect, test } from '@playwright/test';
import { withMap } from '../fixtures/saved-attachments/revisions/d6ce8449858ad949/map';
import { openPeerChatAtLatest } from '../fixtures/chat-dialogs/latest-history';

test('RG-0224 Отменить выбор изменённой точки без отправки карточки', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page, baseURL }, testInfo) => {
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  await withMap(page, testInfo, async m => {
    await m.dragTo('varvarka');
    await test.step('1. Нажать «Отменить».', () => m.cancel.click());
    await test.step('2. Сравнить конец переписки с исходным.', async () => {
      // Ожидание 1: После шага 2 окно закрыто. Последнее сообщение прежнее, карточка с выбранным адресом не отправлена.
      await expect(m.modal).toBeHidden();
      await m.sameHistory();
    });
  }, () => openPeerChatAtLatest(page, new URL(baseURL).origin));
});
