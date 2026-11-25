import { defineConfig, devices } from '@playwright/test';
import { baseUrl } from './automation/runner/env';
import { accountStatePath } from './automation/runner/accounts';

const storageState = accountStatePath(1);
const smokeFiles = /(?:^|\/)tests\/web-pc\/smoke\/SM-\d{4}-[^/]+\.spec\.ts$/;
const regressionFiles = /(?:^|\/)tests\/web-pc\/regress\/RG-\d{4}-[^/]+\.spec\.ts$/;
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
    { name: 'setup', testMatch: /(?:^|\/)tests\/web-pc\/setup\/SM-0000-[^/]+\.setup\.ts$/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'chromium',
      testMatch: [smokeFiles, regressionFiles],
      grep: /@smoke|@regress/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], storageState },
    },
    {
      name: 'firefox',
      testMatch: smokeFiles,
      grep: /@smoke/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Firefox'], storageState },
    },
    {
      name: 'webkit',
      testMatch: smokeFiles,
      grep: /@smoke/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Safari'], storageState },
    },
    {
      name: 'msedge',
      testMatch: smokeFiles,
      grep: /@smoke/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Edge'], channel: 'msedge', storageState },
    },
  ],
});
