import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import { withPair } from '../calls-and-stickers/call';
import { withTestCleanup } from '../chat';
import { infoPanel, ownedGroup, openGroup } from '../conferences/group';

async function ownAvatar(panel: Locator) {
  const avatar = panel.getByTestId('chat-info-panel-room-info').getByTestId('avatar');
  await expect(avatar).toBeVisible();
  const screenshot = (await avatar.screenshot({ animations: 'disabled' })).toString('base64');
  return panel.page().evaluate(async encoded => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + encoded;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width; canvas.height = img.height;
    const drawing = canvas.getContext('2d')!;
    drawing.drawImage(img, 0, 0);
    const matches = (x: number, color: number[]) => {
      const rgba = drawing.getImageData(Math.floor(canvas.width*x), Math.floor(canvas.height/2), 1, 1).data;
      return color.every((channel, i) => Math.abs(rgba[i]-channel) <= 12);
    };
    return matches(0.32, [41,103,144]) && matches(0.68, [211,146,71]);
  }, screenshot);
}

async function setAvatar(page: Page, name: string) {
  await openGroup(page, name);
  const panel = await infoPanel(page, name);
  expect(await ownAvatar(panel), 'Исходный аватар новой группы').toBe(false);
  await panel.getByTestId('action-button-open-room-settings').click();
  // Техдолг: .popup--group-settings; проверен: уникален и работает; нужен testid настроек существующей группы.
  const form = page.locator('.popup--group-settings').filter({ visible: true });
  // Техдолг: #group-icon-input; проверен: уникален и работает; RoomSettingsAvatarBlock. Нужен testid файлового поля аватара.
  const input = form.locator('#group-icon-input');
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 240;
    const painter = canvas.getContext('2d')!;
    painter.fillStyle = '#296790';
    painter.fillRect(0,0,120,240);
    painter.fillStyle = '#d39247';
    painter.fillRect(120,0,120,240);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await input.setInputFiles({ name: 'TEST_group-avatar.png', mimeType: 'image/png', buffer: Buffer.from(encoded,'base64') });
  // Техдолг: #popup-layout-cropper; проверен: уникален и работает; RoomAvatarCropModal. Нужен testid окна обрезки.
  const crop = page.locator('#popup-layout-cropper').filter({ visible: true });
  // Техдолг: .js-cropper-submit-btn; проверен: уникален и работает; RoomAvatarCropModal. Нужен testid сохранения обрезки.
  await crop.locator('.js-cropper-submit-btn').click();
  await expect(crop).toBeHidden();
  await form.getByRole('button', { name: /^сохранить$/i }).click();
  await expect(form).toBeHidden();
  const saved = await infoPanel(page, name);
  await expect.poll(() => ownAvatar(saved)).toBe(true);
}

export async function withGroupPanel(browser: Browser, page: Page, testInfo: TestInfo, avatar: boolean,
  body: (second: Page, panel: Awaited<ReturnType<typeof infoPanel>>) => Promise<void>) {
  await withPair(browser, page, async second => {
    const group = ownedGroup(page, {});
    await withTestCleanup({ page, testInfo, cleanup: () => group.remove() }, async () => {
      await group.create();
      await group.confirmMembers(second);
      if (avatar) await setAvatar(page, group.name);
      await second.goto('/chats');
      await openGroup(second, group.name);
      const panel = await infoPanel(second, group.name);
      if (avatar) {
        await expect.poll(() => ownAvatar(panel)).toBe(true);
      }
      await body(second,panel);
    });
  });
}
