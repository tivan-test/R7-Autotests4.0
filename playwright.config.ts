import { defineConfig, devices } from '@playwright/test';
import { baseUrl } from './automation/runner/env';
import { accountStatePath } from './automation/runner/accounts';

const storageState = accountStatePath(1);
export default defineConfig({
  testDir: './tests/web-pc',
  workers: 1,
  fullyParallel: false,
  forbidOnly: true,
  retries: 1,
  timeout: 120_000,
  reporter: 'list',
  use: {
    baseURL: baseUrl(),
    locale: 'ru-RU',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'off',
    video: 'off',
  },
  projects: [
    // The dependency always gets its own match. Product selection cannot filter it out.
    { name: 'setup', testMatch: /setup\/SM-0000-.*\.setup\.ts/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'chromium',
      testMatch: /(smoke|regress)\/.*\.spec\.ts/,
      grep: /@smoke|@regress/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], storageState },
    },
    {
      name: 'firefox',
      testMatch: /smoke\/.*\.spec\.ts/,
      grep: /@smoke/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Firefox'], storageState },
    },
    {
      name: 'webkit',
      testMatch: /smoke\/.*\.spec\.ts/,
      grep: /@smoke/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Safari'], storageState },
    },
    {
      name: 'msedge',
      testMatch: /smoke\/.*\.spec\.ts/,
      grep: /@smoke/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Edge'], channel: 'msedge', storageState },
    },
  ],
});
