// Источник: Ввод ручных tests, строка def5e866-5d12-4004-9d9f-f218ec04c327
// Редакция: 74748875e923ddc6f529eb9dc9e63fa6f9acafaec56ffabe57850c9fba4f682e
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { avatarForm } from '../fixtures/creation-options/wizard-avatar';
import { openFileChooser } from '../fixtures/message-composer/file-chooser';
import { chooseShape,visibleShape } from '../fixtures/group-details/wizard-media';

test('RG-0284 Проверить замену аватара в черновике группы', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page,testInfo, async f => {
    const avatar = avatarForm(f.form);
    await chooseShape(page,await openFileChooser(page,avatar.button),f.form,'circle');
    await expect.poll(() => visibleShape(avatar.picture)).toBe('circle');
    let chooser: Awaited<ReturnType<typeof openFileChooser>>;
    await test.step('1. Нажать на превью аватара.', async () => { chooser = await openFileChooser(page,avatar.picture); });
    await test.step('2. Выбрать картинку с квадратом.', () => chooseShape(page,chooser,f.form,'square'));
    await test.step('3. Перейти кнопкой «Далее» к настройкам.', () => f.next.click());
    await test.step('4. Нажать «Назад».', async () => {
      await f.back.click();
      // Ожидание 1: После шага 4 в превью осталась вторая картинка с квадратом.
      await expect(avatar.picture).toBeVisible(); await expect.poll(() => visibleShape(avatar.picture)).toBe('square');
    });
  });
});
