import { defineConfig } from '@playwright/test';
import mainConfig from '../../../../playwright.config';
import { coreBrowserIds } from '../../../runner/browsers';

const launchMarker = '--r7-media-worker-project-option';
const explicitChrome = process.env.R7_MEDIA_EXPLICIT_CHROME;

const projects = [...coreBrowserIds, 'chromium' as const].map(name => {
  const project = mainConfig.projects?.find(candidate => candidate.name === name);
  if (!project?.use) throw Error(`Missing Playwright project ${name}`);
  const { storageState: _storageState, ...use } = project.use;
  if (use.browserName === 'chromium') {
    use.launchOptions = {
      ...use.launchOptions,
      args: [...(use.launchOptions?.args ?? []), launchMarker],
    };
  }
  if (use.browserName === 'firefox') {
    use.launchOptions = {
      ...use.launchOptions,
      firefoxUserPrefs: { ...use.launchOptions?.firefoxUserPrefs, 'dom.storage.enabled': false },
    };
  }
  return { name, use };
});
const chrome = projects.find(project => project.name === 'chrome');
if (!chrome) throw Error('Missing Chrome Playwright project');

export default defineConfig({
  testDir: '.',
  testMatch: 'media-routing.pw.ts',
  workers: 1,
  retries: 0,
  timeout: 45_000,
  reporter: 'line',
  outputDir: process.env.R7_MEDIA_OUTPUT_DIR,
  use: { headless: mainConfig.use?.headless },
  projects: [
    ...projects,
    ...(explicitChrome ? [{
      name: 'chrome-explicit-path',
      use: {
        ...chrome.use,
        channel: undefined,
        launchOptions: { ...chrome.use.launchOptions, executablePath: explicitChrome },
      },
    }] : []),
  ],
});
