import { participant, withAccountBrowser } from './accounts';
import type { BrowserId } from './browsers';
import { PreparationError } from './preparation';
import { cleanupExpiration, lookupFromBoth, prepareExpiryReceipt, stageExpiration, standTime, withReceiptLock } from '../../tests/web-pc/fixtures/group-links/expiry-state';

export async function prepareExpiration(browserId: BrowserId, signal: AbortSignal, yandexExecutable?: string) {
  let step = 'Блокировка квитанции';
  try {
    return await withReceiptLock(async () => {
      signal.throwIfAborted();
      step = 'Открытие сессии владельца';
      return withAccountBrowser(browserId, signal, async browser => {
        const context = await participant(browser, 1, { browserId, serviceWorkers: 'block' });
        try {
          const page = await context.newPage();
          step = 'Проверка квитанции';
          return await prepareExpiryReceipt({
            lookup: name => { step = 'Сверка идентификатора группы'; return lookupFromBoth(browser, browserId, page, name); },
            stage: () => stageExpiration(browser, browserId, page, name => { step = name; }),
            cleanup: () => { step = 'Очистка своей группы'; return cleanupExpiration(browser, browserId, page); },
            serverTime: () => { step = 'Проверка времени стенда'; return standTime(page); },
          });
        } finally { await context.close(); }
      }, yandexExecutable);
    }, browserId);
  } catch (error) {
    signal.throwIfAborted();
    // Browser/locator errors can include the private invitation or names.
    const message = error instanceof Error && (
      error.message.startsWith('Отправка запроса создания возможна') ||
      error.message.startsWith('Приватная квитанция не соответствует') ||
      error.message.startsWith('Квитанция уже используется') || error.message.startsWith('Квитанции нужен отдельный') ||
      error.message.startsWith('В ответе стенда отсутствует') || error.message.startsWith('Стенд не подтвердил') ||
      error.message.startsWith('Не подтверждено завершение очистки прежней операции') ||
      error.message.startsWith('Не подтверждена собственная группа перед удалением') ||
      error.message.startsWith('Не подтверждён исходный идентификатор своей группы') ||
      error.message.startsWith('В квитанции отсутствует исходный идентификатор группы') ||
      error.message.startsWith('Срок ссылки истёк до подтверждения контрольного сообщения') ||
      error.message.startsWith('Не подтверждена привязка контрольного сообщения') ||
      error.message.startsWith('В квитанции отсутствует подтверждение контрольного сообщения')
    ) ? error.message : 'Не удалось подтвердить ресурс группы. Состояние сохранено для повторной подготовки.';
    throw new PreparationError(step,message);
  }
}
