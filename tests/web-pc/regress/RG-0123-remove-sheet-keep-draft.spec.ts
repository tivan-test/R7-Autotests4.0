// Источник: Ввод ручных tests, строка c68f58ff-d52c-4cba-b82c-bda8c6aa0871
// Редакция: e74b586f5b4d8e271794ec25a1683d475dd7a46a3d215efed1207913abe9b6cc
import { expect, test } from '@playwright/test';
import { withCollaborativeFile } from '../fixtures/collaborative-documents/owned-office-file';
import { withSheetDraft } from '../fixtures/shared-files/sheet-draft';
import { observeMessageCount } from '../fixtures/personal-messages/observe-message-count';
import { attachmentTray } from '../fixtures/chat-dialogs/empty-draft';
import { observeDraftMessages } from '../fixtures/shared-files/draft-messages';
import { loadedHistory } from '../fixtures/shared-files/loaded-history';

test('RG-0123 Удалить вложенную таблицу, сохранив текст черновика', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  const socket=observeMessageCount(page);
  const textSends=observeDraftMessages(page);
  await withCollaborativeFile(page,testInfo,'sheet',undefined,async f => {
    await f.prepareDraft();
    await expect.poll(socket.live).toBe(true);
    const initialSent=socket.sent();
    await withSheetDraft(f.chat,testInfo,textSends,async ({arm,last}) => {
      await test.step('1. Нажать крестик на превью подготовленной таблицы.', async () => {
        arm();
        await f.preview.getByRole('button').click();
      });
      await test.step('2. Проверить поле ввода и конец переписки.', async () => {
        // Ожидание 1: После шага 2 карточка таблицы убрана, текст TEST_Черновик остался в поле ввода. В истории нет нового сообщения с этой таблицей.
        await expect(attachmentTray(f.chat)).toBeEmpty();
        await expect(f.chat.input).toBeVisible();
        await expect(f.chat.input).toHaveText('TEST_Черновик');
        await expect(f.chat.chat).toHaveAttribute('data-state','active');
        await expect.poll(async () => (await loadedHistory(f.chat)).at(-1)).toBe(last);
        expect(socket.sent()).toBe(initialSent);
        await expect(f.chat.history.getByText(f.filename,{exact:true})).toBeHidden();
      });
    });
  });
});
