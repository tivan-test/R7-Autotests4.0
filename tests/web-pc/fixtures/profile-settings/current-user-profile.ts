import { expect, type Locator } from '@playwright/test';
import { readVisibleTexts } from '../rendered-text';

export async function expectCurrentUserProfile(userInfo: Locator, name: string) {
  const matches = userInfo.getByText(name, { exact: true }).filter({ visible: true });
  await expect.poll(async () => {
    const texts = await matches.evaluateAll(readVisibleTexts);
    return texts.some(text => text.trim().replace(/\s+/g, ' ') === name.replace(/\s+/g, ' '));
  }, { message: 'В панели видно имя текущего пользователя' }).toBe(true);
}
