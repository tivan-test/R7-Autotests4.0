import { expect } from '@playwright/test';
import type { PeerChat } from '../chat';

export function attachmentTray(chat: PeerChat) {
  // Техдолг: .chatAttachments__tJLCO; проверен: уникален и работает; нужен testid контейнера превью у редактора.
  return chat.page.getByTestId('chat-main').locator('.chatAttachments__tJLCO');
}

export async function expectEmptyDraft(chat: PeerChat) {
  await expect(chat.input).toBeVisible();
  await expect(chat.input).toHaveText('');
  const tray = attachmentTray(chat);
  await expect(tray).toHaveCount(1);
  await expect(tray).toBeEmpty();
}

// Массив ID позволяет заметить и новое вложение без текста, и повтор уже имеющегося сообщения.
export async function messageIds(chat: PeerChat) {
  return chat.history.getByTestId('message-bubble-wrapper').evaluateAll(rows => rows.map(row => row.id));
}

export function historyTail(ids: readonly string[], baselineLength: number) {
  if (new Set(ids).size !== ids.length || ids.some(id => !id.trim())) return null;
  // Virtual history can prepend older rows, while the entire known latest sequence must remain intact.
  return baselineLength ? ids.slice(-baselineLength) : ids;
}

export async function readHistory(chat: PeerChat) {
  await expect(chat.history).toBeVisible();
  await expect(chat.history).not.toHaveClass(/\bloading__/);
  const down = chat.page.getByTestId('chat-main').getByTestId('chat-scroll-down-button').filter({ visible: true });
  if (await down.isVisible()) await down.click();
  await expect(down).toBeHidden();
  const preview = chat.chat.getByTestId('message-preview-text');
  // Превью в списке чатов показывает, есть ли последняя запись до загрузки виртуальной истории.
  if (await preview.count() && (await preview.innerText()).trim()) {
    await expect.poll(() => messageIds(chat).then(ids => ids.length)).toBeGreaterThan(0);
  }
  const ids = await messageIds(chat);
  expect(ids.every(id => id.length > 0)).toBe(true);
  return ids;
}
