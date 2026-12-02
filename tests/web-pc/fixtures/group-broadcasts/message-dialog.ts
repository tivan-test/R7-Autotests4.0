import type { Page } from '@playwright/test';

export function deletion(page: Page) {
  return page.getByTestId('modal').filter({ has: page.getByText('Вы уверены, что хотите удалить это сообщение?', { exact: true }) });
}
