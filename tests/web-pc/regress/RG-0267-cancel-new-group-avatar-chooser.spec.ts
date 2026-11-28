// Источник: Ввод ручных tests, строка 285983e5-cf61-4780-b463-d319ec4cb1f5
// Редакция: d72f66a959b7ddbb29263833a3064048fd79a9bb5b90e762ace2a82e907b2bc4
import { expect, test } from '@playwright/test';
import { withGroupForm } from '../fixtures/creation-options/group-creation';
import { avatarForm } from '../fixtures/creation-options/wizard-avatar';
import { withNativeFilePicker } from '../fixtures/native-file-picker';

// eslint-disable-next-line playwright/no-skipped-test -- Поле выбора файла наблюдается через Chromium CDP.
test.skip(({ browserName }) => browserName !== 'chromium', 'Проверка системного выбора в Runner требует браузер Chromium');

test('RG-0267 Закрыть диалог без выбора и проверить исходный аватар', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page, baseURL, channel }, testInfo) => {
  await withNativeFilePicker({ source: page, baseURL, channel, testInfo }, async (product, picker) => {
    await withGroupForm(product, testInfo, async f => {
      const avatar = avatarForm(f.form);
      const cameraShape = () => avatar.button.evaluate(node => {
        const visible = Array.from(node.querySelectorAll('svg')).filter(svg =>
          !svg.closest('a, button') && svg.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
          svg.getBoundingClientRect().width > 0 && svg.getBoundingClientRect().height > 0);
        return visible.length === 1 ? visible[0].innerHTML : '';
      });
      await expect.poll(cameraShape).not.toBe('');
      const initialCamera = await cameraShape();
      await picker.verifyAndCancel(avatar.button, title => {
        expect(title).toMatch(/^Open Files?$/);
      }, cancel => test.step('1. Закрыть системное окно выбора файла кнопкой отмены.', async () => {
        await cancel();
        // Ожидание 1: После шага 1 снова видна форма создания группы, вместо аватара остаётся значок камеры.
        await expect(f.form.getByText('Создание группы', { exact: true })).toBeVisible();
        await expect(avatar.picture).toBeHidden();
        await expect.poll(cameraShape).toBe(initialCamera);
        expect(await avatar.file.evaluate(el => (el as HTMLInputElement).files?.length)).toBe(0);
      }));
    });
  });
});
