// Источник: Ввод ручных tests, строка c68f58ff-d52c-4cba-b82c-bda8c6aa0871
// Редакция: e74b586f5b4d8e271794ec25a1683d475dd7a46a3d215efed1207913abe9b6cc
import { expect, test } from '@playwright/test';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/collaborative-file';
import { withTestCleanup } from '../fixtures/chat';
import { readHistory, messageIds } from '../fixtures/chat-dialogs/empty-draft';

test('RG-0123 Удалить вложенную таблицу, сохранив текст черновика', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withCollaborativeFile(page,testInfo,'sheet',undefined,async f => {
    await f.prepareDraft();
    const baseline=await readHistory(f.chat);
    await withTestCleanup({ page,testInfo,cleanup:async () => {
      if ((await f.chat.input.innerText()).trim()==='TEST_Черновик') await f.chat.input.fill('');
      await expect(f.chat.input).toHaveText('');
    } },async () => {
      await f.chat.input.fill('TEST_Черновик');
      await test.step('1. Нажать крестик на превью подготовленной таблицы.', () => f.preview.getByRole('button').click());
      await test.step('2. Проверить поле ввода и конец переписки.', async () => {
        // Ожидание 1: После шага 2 карточка таблицы убрана, текст TEST_Черновик остался в поле ввода. В истории нет нового сообщения с этой таблицей.
        await expect(f.preview).toHaveCount(0);
        await expect(f.chat.input).toHaveText('TEST_Черновик');
        await expect.poll(() => messageIds(f.chat)).toEqual(baseline);
        await expect(f.chat.history.getByText(f.filename,{exact:true})).toBeHidden();
      });
    });
  });
});
