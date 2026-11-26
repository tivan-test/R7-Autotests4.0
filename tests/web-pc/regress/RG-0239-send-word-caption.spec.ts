// Источник: Ввод ручных tests, строка 20270cf7-9112-47cd-97b1-d19386d9c692
// Редакция: 9550280c20d134b4d3b9d57db50174a357a7f54d1c5161dbde98e8abbc4c08bb
import { expect, test } from '@playwright/test';
import { attachmentTray, readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { withCollaborativeFile } from '../fixtures/chat-events/revisions/e79c3f102ba6a204/word-file';

test('RG-0239 Отправка документа из черновика', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withCollaborativeFile(page, testInfo, 'doc', undefined, async f => {
    await f.prepareDraft();
    await test.step('1. Добавить в поле сообщения подпись TEST_Отправка.', () => f.fillCaption('TEST_Отправка'));
    const row = await test.step('2. Нажать кнопку отправки сообщения в этом чате.', async () => {
      const own = await f.send();
      // Ожидание 1: После шага 2 превью вложения исчезло из поля ввода.
      await expect(attachmentTray(f.chat)).toBeEmpty();
      return own;
    });
    await test.step('3. Посмотреть последнее исходящее сообщение.', async () => {
      // Ожидание 2: После шага 3 в истории П1 появилась одна исходящая карточка текстового документа с подготовленным названием и подписью TEST_Отправка.
      await readHistory(f.chat);
      expect(await f.outgoingCardIds()).toEqual([await row.getAttribute('id')]);
      await expect(row.getByText(f.filename, { exact: true })).toBeVisible();
      const caption = row.getByTestId('message-text');
      await expect(caption).toBeVisible();
      await expect.poll(() => caption.evaluate(element => {
        const body = element.cloneNode(true) as HTMLElement;
        for (const child of body.querySelectorAll('[class*="metadataFragment__"], [class*="dataContainer__"]')) child.remove();
        for (const br of body.querySelectorAll('br')) br.replaceWith('\n');
        return body.textContent;
      })).toBe('TEST_Отправка');
      await expect(row).toHaveClass(/\boutgoing__/);
    });
  });
});
