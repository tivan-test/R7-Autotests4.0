// Источник: Ввод ручных tests, строка 7ebaf460-b5ec-4d66-b311-638f66906736
// Редакция: f51d8e053f57acc8cf9a7cd5ecb525ba20178c7045d83992b942b882e69f24bb
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { avatarForm } from '../fixtures/creation-options/wizard-avatar';
import { originalAvatar } from '../fixtures/group-details/wizard-media';
import { withNativeFilePicker } from '../fixtures/native-file-picker';

// eslint-disable-next-line playwright/no-skipped-test -- Поле выбора файла наблюдается через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Проверка системного выбора в Runner требует браузер Chromium');

test('RG-0287 Открыть диалог выбора аватара', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page, baseURL, channel }, testInfo) => {
  await withNativeFilePicker({ source: page, baseURL, channel }, async (product, picker) => {
    await withGroupForm(product, testInfo, async form => {
      const avatar = avatarForm(form.form);
      await originalAvatar(form.form);
      await test.step('1. Нажать круглый значок камеры над названием группы.', async () => {
        await picker.verifyAndCancel(avatar.button, title => {
          // Ожидание 1: После шага 1 открывается окно выбора файла на компьютере.
          expect(title).toMatch(/^Open Files?$/);
        });
        await expect(avatar.file).toHaveJSProperty('value', '');
      });
    });
  });
});
