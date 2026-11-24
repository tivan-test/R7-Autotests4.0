import { test as setup } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { accountStatePath, loginAccount } from '../../../automation/runner/accounts';

// Чистое состояние: сохранённая сессия не скрывает проверку шести шагов корпоративного входа.
setup.use({ storageState: { cookies: [], origins: [] } });
setup('SM-0000 Вход в аккаунт', { tag: ['@smoke', '@accounts-1'] }, async ({ page, context }) => {
  await loginAccount(page, 1, (title, body) => setup.step(title, body));
  const path = accountStatePath(1);
  mkdirSync(dirname(path), { recursive: true });
  await context.storageState({ path });
});
