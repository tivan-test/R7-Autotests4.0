import { expect, type Page, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../chat';

export function profileSettings(page: Page) {
  // Техдолг: .settings-popup; проверен: уникален и работает; диалог окна настроек из RG-0008.
  const dialog = page.locator('.settings-popup').filter({ visible: true });
  const tab = (name: string) => dialog.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
  const cancel = dialog.getByRole('button', { name: 'Отменить', exact: true });
  const save = dialog.getByRole('button', { name: 'Сохранить', exact: true });
  async function open() {
    await page.getByTestId('header-profile-avatar').click();
    // Техдолг: .user-profile; проверен: уникален и работает; меню профиля из SM-0015.
    await page.locator('.user-profile').getByText('Настройки', { exact: true }).click();
    await expect(dialog).toBeVisible();
  }
  return { dialog, tab, cancel, save, open };
}

export async function withSettings(page: Page, testInfo: TestInfo,
  body: (settings: ReturnType<typeof profileSettings>) => Promise<void>) {
  const settings = profileSettings(page);
  await page.goto('/contacts');
  await settings.open();
  await withTestCleanup({ page, testInfo, cleanup: async () => {
    if (await settings.dialog.isVisible()) await settings.cancel.click();
    await expect(settings.dialog).toBeHidden();
  } }, () => body(settings));
}

export async function withAppearance(page: Page, testInfo: TestInfo,
  body: (f: ReturnType<typeof appearance>) => Promise<void>) {
  await withSettings(page, testInfo, async s => {
    await s.tab('Интерфейс').click();
    await expect(s.tab('Интерфейс')).toHaveClass(/--active/);
    const f = appearance(s);
    await expect(f.preview).toBeVisible();
    await body(f);
  });
}

function appearance(s: ReturnType<typeof profileSettings>) {
  const { dialog, tab } = s;
  // Техдолг: .settings-list__chat; проверен: уникален и работает; образец переписки из InterfacePart.
  const preview = dialog.locator('.settings-list__chat');
  // Техдолг: .themes-list__item--active; проверен: уникален и работает; выделенная тема InterfacePart.
  const theme = dialog.locator('.themes-list__item--active');
  // Техдолг: .background-list; проверен: уникален и работает; список встроенных фонов.
  const backgrounds = dialog.locator('.background-list');
  // Техдолг: .background-list__item--active; проверен: уникален и работает; выбранный фон BackgroundItem.
  const active = backgrounds.locator('.background-list__item--active');
  return { dialog, tab, theme, preview, active, backgrounds,
    async backgroundPair() {
      await backgrounds.scrollIntoViewIfNeeded();
      await expect(active).toBeVisible();
      const index = await active.getAttribute('data-index');
      if (!index || !/^\d+$/.test(index)) throw Error('Не найден индекс исходного фона.');
      const original = backgrounds.locator(`[data-index="${index}"]`);
      const option = index === '0' ? backgrounds.locator('[data-index="1"]') : backgrounds.locator('[data-index="0"]');
      await expect(option).not.toHaveClass(/background-list__item--none/);
      // Техдолг: .background-list__img; проверен: уникален и работает; миниатюра встроенного фона.
      const thumbnail = option.locator('.background-list__img');
      await expect(thumbnail).toBeVisible();
      const alternateImage = await thumbnail.evaluate(el => getComputedStyle(el).backgroundImage);
      const originalImage = await preview.evaluate(el => getComputedStyle(el).backgroundImage);
      expect(alternateImage).not.toBe('none');
      expect(alternateImage).not.toBe(originalImage);
      return { original, option, originalImage, alternateImage };
    },
  };
}

export function profileData(s: ReturnType<typeof profileSettings>) {
  // Техдолг: .settings-list__item--profile; проверен: уникален и работает; ProfileFieldsBlock.
  const block = s.dialog.locator('.settings-list__item--profile');
  // Техдолг: #view-user; проверен: уникален и работает; ProfileFieldsBlock, значения сохранённых полей.
  const view = block.locator('#view-user');
  // Техдолг: .settings-list__row; проверен: уникален и работает; строки имени и описания ProfileFieldsBlock.
  const rows = view.locator('.settings-list__row');
  const profileValue = (label: string) => {
    const row = rows.filter({ has: s.dialog.page().getByText(label, { exact: true }) });
    // Техдолг: .settings-list__value; проверен: уникален и работает; значение поля в строке ProfileFieldsBlock.
    return row.locator('.settings-list__value');
  };
  // Техдолг: .settings-list__edit-button; проверен: уникален и работает; карандаш редактирования ProfileFieldsBlock.
  const edit = block.locator('.settings-list__edit-button');
  // Техдолг: #user-description; проверен: уникален и работает; поле описания ProfileFieldsBlock.
  const field = block.locator('#user-description');
  return { edit, field, name: profileValue('Имя:'), about: profileValue('О себе:') };
}
