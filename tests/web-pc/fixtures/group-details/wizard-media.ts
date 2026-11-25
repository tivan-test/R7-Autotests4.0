import { expect, type FileChooser, type Locator, type Page } from '@playwright/test';
import { avatarForm } from '../creation-options/wizard-avatar';

export async function shapeFile(page: Page, shape: 'circle' | 'square') {
  const png = await page.evaluate(shape => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 200;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0,0,200,200); g.fillStyle = '#17649c';
    if (shape === 'circle') { g.beginPath(); g.arc(100,100,60,0,2*Math.PI); g.fill(); }
    else g.fillRect(40,40,120,120);
    return canvas.toDataURL().split(',')[1];
  },shape);
  return { name: 'TEST_'+shape+'.png', mimeType: 'image/png', buffer: Buffer.from(png,'base64') };
}
export async function chooseShape(page: Page, picker: FileChooser, form: Locator, shape: 'circle' | 'square') {
  await picker.setFiles(await shapeFile(page,shape));
  // Техдолг: #popup-layout-cropper; проверен: уникален и работает; отдельное окно RoomAvatarCropModal.
  const crop = page.locator('#popup-layout-cropper').filter({ visible:true });
  // Техдолг: .js-cropper-submit-btn; проверен: уникален и работает; кнопка применения кадрирования RoomAvatarCropModal.
  await crop.locator('.js-cropper-submit-btn').click();
  await expect(crop).toBeHidden();
  await expect(avatarForm(form).picture).toBeVisible();
}
export async function visibleShape(picture: Locator) {
  const encoded = (await picture.screenshot({animations:'disabled'})).toString('base64');
  return picture.page().evaluate(async base64 => {
    const im = new Image(); im.src = 'data:image/png;base64,'+base64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d')!; g.drawImage(im,0,0);
    const blue = (x: number,y: number) => {
      const [r,v,b] = g.getImageData(Math.floor(x*c.width),Math.floor(y*c.height),1,1).data;
      return Math.abs(r-23)<22 && Math.abs(v-100)<22 && Math.abs(b-156)<22;
    };
    if (!blue(.5,.5)) return 'unrecognized';
    let left = 0;
    while (left < c.width/2 && !blue(left/c.width,.5)) left++;
    const offset = (.5-left/c.width)*.83;
    return blue(.5-offset,.5-offset) ? 'square' : 'circle';
  },encoded);
}
export async function originalAvatar(form: Locator) {
  const ui = avatarForm(form);
  await expect(ui.button).toBeVisible();
  await expect(ui.picture).toBeHidden();
  // Техдолг: :scope > svg; проверен: уникален и работает; исходный значок user-avatar из GroupMainSettingsTemplate.
  await expect.poll(() => ui.button.evaluate(button => {
    const icon=button.querySelector(':scope > svg');
    return !!icon?.checkVisibility({visibilityProperty:true,opacityProperty:true}) && icon.getBoundingClientRect().width>0;
  })).toBe(true);
}
export async function cameraCovered(form: Locator) {
  const avatar = avatarForm(form);
  return avatar.button.evaluate(button => {
    const icon = button.querySelector(':scope > svg');
    const image = button.querySelector('.js-group-image');
    if (!image) return false;
    if (!icon) return true;
    if (!icon.checkVisibility({visibilityProperty:true,opacityProperty:true})) return true;
    const box = icon.getBoundingClientRect(), cover = image.getBoundingClientRect();
    const x=box.x+box.width/2, y=box.y+box.height/2;
    const stack = document.elementsFromPoint(x,y);
    return cover.left<=box.left && cover.top<=box.top && cover.right>=box.right && cover.bottom>=box.bottom &&
      stack.indexOf(image)>=0 && (stack.indexOf(icon)<0 || stack.indexOf(image)<stack.indexOf(icon));
  });
}
