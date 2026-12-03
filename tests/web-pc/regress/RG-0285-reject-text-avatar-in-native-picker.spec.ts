// Источник: Ввод ручных tests, строка 34499af3-dd33-43ca-b709-df8ebd2645b4
// Редакция: 836d2c2a36aa4777919c732d02a13dded0d4193f04bdea6cff1c7b09c92b265b
import { expect, test } from '@playwright/test';
import { browserIdForProject } from '../../../automation/runner/selection';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { avatarForm } from '../fixtures/creation-options/wizard-avatar';
import { withNativeAvatar } from '../fixtures/group-details/native-avatar-picker';
import { originalAvatar } from '../fixtures/group-details/wizard-media';
import { withNativeCleanup } from '../fixtures/native-file-picker';

test('RG-0285 Проверить отказ в установке текстового файла как аватара', {
  tag: ['@regress', '@accounts-1'],
}, async ({page,baseURL},testInfo) => {
  await withNativeAvatar({ source: page, baseURL, browserId: browserIdForProject(testInfo.project.name), testInfo }, async (product,picker) => {
    await withGroupForm(product,testInfo, async form => {
      const avatar=avatarForm(form.form);
      await originalAvatar(form.form);
      const event=await picker.observeFile(avatar.file);
      await withNativeCleanup({ testInfo, cleanup: [
        ['Закрыть системный диалог перед выходом из мастера', picker.dismiss],
        ...event.cleanup,
      ] }, async () => {
        const available=await test.step('1. Нажать значок камеры и попробовать выбрать подготовленный файл обычным системным диалогом.',
          () => picker.inspect(avatar.button, avatar.file));
        await test.step('2. Если файл доступен для выбора, подтвердить выбор.',async () => {
          if (available) await picker.open();
        });
        await test.step('3. Если он отфильтрован, закрыть диалог.',async () => {
          if (!available) await picker.cancel();
        });
        await test.step('4. Вернуться к форме.',async () => {
          await expect.poll(event.events).toEqual([available ?
            {kind:'change',name:'z-probe.txt',trusted:true} : {kind:'cancel',name:'',trusted:true}]);
          await expect(form.name).toBeEditable();
        });
        await test.step('5. Посмотреть аватар.',async () => {
          // Ожидание 1: После шага 5 текстовый файл не установлен как аватар. Форма остаётся доступной, у группы исходное изображение.
          await originalAvatar(form.form);
          await expect(form.name).toBeEditable();
        });
      });
    });
  });
});
