import { test as base } from '@playwright/test';

const fakeDevice = '--use-fake-device-for-media-stream';

export const test = base.extend({
  // Inherit the project option through the previous worker fixture registration.
  launchOptions: [async ({ launchOptions, browserName }, use, workerInfo) => {
    if (browserName === 'chromium') {
      const args = launchOptions.args ?? [];
      const options = workerInfo.project.use;
      const bundledShell = !launchOptions.executablePath && !(options.channel ?? launchOptions.channel)
        && (options.headless ?? launchOptions.headless ?? true);
      // Headless Shell has no media permission UI delegate, even after grantPermissions.
      const required = [fakeDevice, ...(bundledShell ? ['--auto-accept-camera-and-microphone-capture'] : [])];
      await use({ ...launchOptions, args: [...args, ...required.filter(flag => !args.includes(flag))] });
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
