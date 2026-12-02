import { test as base } from '@playwright/test';

const fakeDevice = '--use-fake-device-for-media-stream';

export const test = base.extend({
  // Inherit the project option through the previous worker fixture registration.
  launchOptions: [async ({ launchOptions, browserName }, use) => {
    if (browserName === 'chromium') {
      const args = launchOptions.args ?? [];
      await use({ ...launchOptions, args: args.includes(fakeDevice) ? args : [...args, fakeDevice] });
    } else if (browserName === 'firefox') {
      await use({
        ...launchOptions,
        firefoxUserPrefs: {
          ...launchOptions.firefoxUserPrefs,
          'media.navigator.streams.fake': true,
          'media.navigator.permission.disabled': true,
        },
      });
    } else {
      await use(launchOptions);
    }
  }, { scope: 'worker' }],
});
