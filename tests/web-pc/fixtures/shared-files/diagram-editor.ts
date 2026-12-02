import { expect, type Page } from '@playwright/test';

export async function diagramEditor(page: Page, filename: string) {
  await expect.poll(async () => (await page.title()).includes(filename) || (await Promise.all(page.frames().map(f => f.getByText(filename, { exact: true }).filter({ visible:true }).count()))).some(Boolean)).toBe(true);
  async function locate() {
    for (const frame of page.frames()) {
      // Техдолг: .geDiagramContainer; проверен: уникален и работает; видимая область mxGraph в редакторе схем.
      const canvas = frame.locator('.geDiagramContainer').filter({ visible:true });
      if (await canvas.isVisible()) return { frame, canvas };
    }
  }
  await expect.poll(async () => !!await locate(), { message:'Редактор схем открыл видимое полотно' }).toBe(true);
  const found = await locate();
  if (!found) throw Error('Редактор схем закрыл рабочую область.');
  return found;
}

export async function rectangleVisible(page: Page, filename: string, text: string) {
  const { canvas } = await diagramEditor(page, filename);
  return canvas.evaluate((el, title) => {
    const textNodes = [...el.querySelectorAll('svg text,svg foreignObject')].filter(n => n.textContent?.trim() === title && n.getBoundingClientRect().width > 0);
    return textNodes.some(n => {
      const t = n.getBoundingClientRect();
      return [...el.querySelectorAll('svg rect')].some(rect => {
        const r = rect.getBoundingClientRect();
        return r.width>15 && r.height>10 && r.width<el.clientWidth*.8 && r.left<=t.left+3 && r.right>=t.right-3 && r.top<=t.top+3 && r.bottom>=t.bottom-3;
      });
    });
  }, text);
}

export async function selectedSlideText(page: Page, frameOrigin: string) {
  await page.context().grantPermissions(['clipboard-read','clipboard-write'], { origin:frameOrigin });
  const frame = page.frames().find(f => { try { return new URL(f.url()).origin === frameOrigin && f.url().includes('presentationeditor'); } catch { return false; } });
  if (!frame) throw Error('Нет окна презентации для чтения выделенного заголовка.');
  const sentinel='TEST_Контроль_'+crypto.randomUUID();
  await frame.evaluate(v => navigator.clipboard.writeText(v), sentinel);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+c');
  await expect.poll(() => frame.evaluate(() => navigator.clipboard.readText()).then(v => v !== sentinel)).toBe(true);
  return (await frame.evaluate(() => navigator.clipboard.readText())).trim();
}
