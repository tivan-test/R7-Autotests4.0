import { defineConfig, devices } from '@playwright/test';
import { browserProfile, coreBrowserIds } from '../../runner/browsers';

const baseURL = process.env.R7_DOM_NAVIGATION_ORIGIN;
if (!baseURL || !/^http:\/\/127\.0\.0\.1:[1-9]\d*$/.test(baseURL) ||
  new URL(baseURL).origin !== baseURL) {
  throw Error('DOM navigation contracts require an explicit loopback origin');
}
const outputDir = process.env.R7_DOM_NAVIGATION_OUTPUT;
if (!outputDir) throw Error('DOM navigation contracts require a temporary output directory');

const desktop = { chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' };

export default defineConfig({
  testDir: '../../../tests/web-pc/smoke',
  testMatch: /^.*SM-000[1-9]-[^/]+\.spec\.ts$/,
  outputDir,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 20_000,
  expect: { timeout: 1_800 },
  reporter: 'json',
  use: {
    baseURL,
    locale: 'ru-RU',
    headless: true,
    actionTimeout: 3_500,
  },
  projects: coreBrowserIds.map(id => {
    const { engine, channel } = browserProfile(id, {});
    const { userAgent: _userAgent, ...device } = devices[id === 'edge' ? 'Desktop Edge' : desktop[engine]];
    return { name: id, use: { ...device, browserName: engine, channel } };
  }),
});
