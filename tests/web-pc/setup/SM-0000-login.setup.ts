import { test as setup } from '@playwright/test';
import { loginAccount, savePreparedState } from '../../../automation/runner/accounts';
import { browserIdForProject } from '../../../automation/runner/selection';

// Чистое состояние: сохранённая сессия не скрывает проверку шести шагов корпоративного входа.
setup.use({ storageState: { cookies: [], origins: [] } });
setup('SM-0000 Вход в аккаунт', { tag: ['@smoke', '@accounts-1'] }, async ({ page, context }, testInfo) => {
  const browserId = browserIdForProject(testInfo.project.name);
  await loginAccount(page, 1, (title, body) => setup.step(title, body));
  await savePreparedState(context, 1, browserId);
});
