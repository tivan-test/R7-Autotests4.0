// Источник: Ввод ручных tests, строка 7ebaf460-b5ec-4d66-b311-638f66906736
// Редакция: f51d8e053f57acc8cf9a7cd5ecb525ba20178c7045d83992b942b882e69f24bb
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { avatarForm } from '../fixtures/creation-options/wizard-avatar';

import { cancelBrowserChooser } from '../fixtures/chat-dialogs/native-cancel';
import { originalAvatar } from '../fixtures/group-details/wizard-media';

// eslint-disable-next-line playwright/no-skipped-test -- Нативная отмена системного выбора доступна в Chromium через CDP.
test.skip(({browserName}) => browserName !== 'chromium', 'Штатная отмена системного выбора требует Chromium CDP');

test('RG-0287 Открыть диалог выбора аватара', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withGroupForm(page,testInfo, async f => {
    const a = avatarForm(f.form); await originalAvatar(f.form);
    await test.step('1. Нажать круглый значок камеры над названием группы.', async () => {
      await cancelBrowserChooser(page,a.button);
      // Ожидание 1: После шага 1 открывается окно выбора файла на компьютере.
      await expect(a.file).toHaveJSProperty('value','');
    });
  });
});
