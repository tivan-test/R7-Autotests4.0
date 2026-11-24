import { inspect } from 'node:util';
import type { Page, TestInfo } from '@playwright/test';
import { redact } from './env';

export const BEFORE_CLEANUP_SCREENSHOT = 'r7-before-cleanup';
export const CLEANUP_FAILURE = 'r7-cleanup-failure';

type CleanupOptions = {
  page: Pick<Page, 'screenshot'>;
  testInfo: Pick<TestInfo, 'outputPath' | 'attach'>;
  cleanup: () => void | Promise<void>;
};

export async function withTestCleanup<T>({ page, testInfo, cleanup }: CleanupOptions, body: () => T | Promise<T>): Promise<T> {
  let bodyFailed = false;
  try {
    return await body();
  } catch (error) {
    bodyFailed = true;
    try {
      const path = testInfo.outputPath('r7-before-cleanup.png');
      await page.screenshot({ path, timeout: 3_000 });
      await testInfo.attach(BEFORE_CLEANUP_SCREENSHOT, { path, contentType: 'image/png' });
    } catch {
      console.warn('Диагностика: не удалось сохранить PNG до очистки.');
    }
    throw error;
  } finally {
    try {
      await cleanup();
    } catch (error) {
      let message = 'не удалось прочитать сообщение';
      try {
        const raw = error instanceof Error && error.message
          ? error.message
          : inspect(error, { depth: 1, customInspect: false, maxStringLength: 400 });
        message = redact(raw).slice(0, 2_000);
        await testInfo.attach(CLEANUP_FAILURE, {
          body: JSON.stringify({ message, only: !bodyFailed }),
          contentType: 'application/json',
        });
      } catch {
        console.warn(`Ошибка очистки (детали не прикреплены к результату Playwright): ${message}`);
      }
      if (!bodyFailed) throw error;
    }
  }
}
