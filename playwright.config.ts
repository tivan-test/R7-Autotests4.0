import { defineConfig, devices } from '@playwright/test';
import { accountStatePath } from './automation/runner/accounts';
import { installAttemptEvidence } from './automation/runner/attempt-browser-evidence';
import { browserProfile, verifiedYandexExecutableKey } from './automation/runner/browsers';
import { baseUrl } from './automation/runner/env';
import { browserProjectIds, setupProjectName } from './automation/runner/selection';

const smokeFiles = /(?:^|\/)tests\/web-pc\/smoke\/SM-\d{4}-[^/]+\.spec\.ts$/;
const regressionFiles = /(?:^|\/)tests\/web-pc\/regress\/RG-\d{4}-[^/]+\.spec\.ts$/;
const setupFile = /(?:^|\/)tests\/web-pc\/setup\/SM-0000-[^/]+\.setup\.ts$/;
const desktopDevices = {
  chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari',
};

installAttemptEvidence();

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
  projects: browserProjectIds.flatMap(id => {
    const profile = browserProfile(id, { R7_YANDEX_EXECUTABLE: process.env[verifiedYandexExecutableKey] });
    const setup = setupProjectName(id);
    const { userAgent: _userAgent, ...desktop } = devices[id === 'edge' ? 'Desktop Edge' : desktopDevices[profile.engine]];
    const use = {
      ...desktop,
      browserName: profile.engine,
      channel: profile.channel,
      ...(profile.executablePath && { launchOptions: { executablePath: profile.executablePath } }),
    };
    return [
      { name: setup, default: false, testMatch: setupFile, use },
      {
        name: id, default: id === 'chrome', testMatch: [smokeFiles, regressionFiles], grep: /@smoke|@regress/,
        dependencies: [setup], use: { ...use, storageState: accountStatePath(1, id) },
      },
    ];
  }),
});
