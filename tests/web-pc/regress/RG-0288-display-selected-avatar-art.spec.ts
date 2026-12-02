// Источник: Ввод ручных tests, строка fb3b136b-6b57-4a48-94fa-e4cef56846f2
// Редакция: cfe19c99b7de1e7f123248d20ffc20a93b0d7fe5620619f20d845d2de134fa10
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { avatarForm } from '../fixtures/creation-options/wizard-avatar';
import { openFileChooser } from '../fixtures/message-composer/file-chooser';
import { cameraCovered,originalAvatar,chooseShape,visibleShape } from '../fixtures/group-details/wizard-media';

test('RG-0288 Проверить выбранный рисунок в форме группы', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page,testInfo, async f => {
    const avatar = avatarForm(f.form); await originalAvatar(f.form);
    let chooser: Awaited<ReturnType<typeof openFileChooser>>;
    await test.step('1. Нажать значок камеры.', async () => { chooser = await openFileChooser(page,avatar.button); });
    await test.step('2. Выбрать подготовленное PNG-изображение.', async () => {
      await chooseShape(page,chooser,f.form,'circle');
      // Ожидание 1: После шага 2 вместо значка камеры показан выбранный рисунок.
      await expect(avatar.picture).toBeVisible(); await expect.poll(() => visibleShape(avatar.picture)).toBe('circle');
      await expect.poll(() => cameraCovered(f.form)).toBe(true);
    });
  });
});
