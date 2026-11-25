import { expect, type Locator, type Page } from '@playwright/test';

export function avatarForm(form: Locator) {
  // Техдолг: .group-settings__avatar; проверен: уникален и работает; метка выбора аватара формы ModalCreateGroup.
  const button = form.locator('.group-settings__avatar');
  // Техдолг: #group-icon-input; проверен: уникален и работает; загружаемый файл RoomSettingsAvatarBlock.
  const file = form.locator('#group-icon-input');
  // Техдолг: .js-group-image; проверен: уникален и работает; загруженное изображение RoomSettingsAvatarBlock.
  const picture = form.locator('.js-group-image');
  return { button, file, picture };
}

export async function putAvatar(page: Page, form: Locator) {
  const encoded = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 240; c.height = 240;
    const g = c.getContext('2d')!;
    g.fillStyle = '#296790'; g.fillRect(0,0,120,240);
    g.fillStyle = '#d39247'; g.fillRect(120,0,120,240);
    return c.toDataURL().split(',')[1];
  });
  await avatarForm(form).file.setInputFiles({ name: 'TEST_аватар.png', mimeType: 'image/png', buffer: Buffer.from(encoded,'base64') });
  // Техдолг: #popup-layout-cropper; проверен: уникален и работает; окно RoomAvatarCropModal.
  const crop = page.locator('#popup-layout-cropper').filter({ visible: true });
  // Техдолг: .js-cropper-submit-btn; проверен: уникален и работает; кнопка применения RoomAvatarCropModal.
  await crop.locator('.js-cropper-submit-btn').click();
  await expect(crop).toBeHidden();
  await expect(avatarForm(form).picture).toBeVisible();
}

export async function matchesAvatar(avatar: Locator) {
  const png = (await avatar.screenshot({ animations: 'disabled' })).toString('base64');
  return avatar.page().evaluate(async encoded => {
    const img = new Image(); img.src = 'data:image/png;base64,' + encoded; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!; g.drawImage(img,0,0);
    return [[0.32,41,103,144],[0.68,211,146,71]].every(([x,...color]) => {
      const rgba = g.getImageData(Math.floor(c.width*x),Math.floor(c.height/2),1,1).data;
      return color.every((channel,i) => Math.abs(rgba[i]-channel) <= 12);
    });
  }, png);
}
