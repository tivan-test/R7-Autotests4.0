import { expect, type Page } from '@playwright/test';
import { infoPanel, openGroup } from '../conferences/group';

export async function reloadCreatedGroup(page: Page, name: string, marker: string) {
  await page.reload();
  // Техдолг: .heading__name; проверен: уникален и работает; название чата BaseHeaderElements.
  const title = page.getByTestId('chat-main').locator('.heading__name').filter({ visible: true });
  const neutral = page.getByTestId('chat-main').getByText('Выберите чат для начала общения!', { exact: true });
  await expect(title.or(neutral)).toBeVisible();
  // The client may mask a room route as /chats. Recover only from its neutral screen.
  if (await neutral.isVisible()) await openGroup(page, name);
  await expect(title).toHaveText(name);
  const panel = await infoPanel(page, name);
  await expect(panel.getByText(marker, { exact: true })).toBeVisible();
  await expect(panel.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
  return panel;
}

export async function createdGroupInfo(page: Page, name: string) {
  const details = page.getByTestId('info-panel-details');
  if (await details.isVisible()) await details.getByTestId('info-panel-details-close-btn').click({ timeout: 10_000 });
  await expect(details).toBeHidden();
  return infoPanel(page, name);
}
