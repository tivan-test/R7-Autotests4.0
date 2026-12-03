import { expect, test } from 'bun:test';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const mediaWorkerLaunches = {
  chromium: `/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux${process.arch === 'arm64' ? '-arm64' : '64'}/chrome-headless-shell`,
  chrome: '/opt/google/chrome/chrome',
  edge: '/opt/microsoft/msedge/msedge',
  firefox: '/ms-playwright/firefox-1555/firefox/firefox',
  webkit: '/ms-playwright/webkit-2370/pw_run.sh',
  'chrome-explicit-path': '/opt/google/chrome/chrome',
} as const;

const mediaTest = test.skipIf(process.env.R7_TEST_MEDIA_WORKER !== '1');

for (const [profile, executable] of Object.entries(mediaWorkerLaunches)) {
  mediaTest(`MEDIA-ROUTING ${profile}: the Playwright worker preserves the selected executable and launch options`, async () => {
    if (process.platform !== 'linux' || (await readdir('/dev')).some(device => /^(snd|video\d+)$/.test(device))) {
      throw Error('Run the media worker contract in the isolated Linux Playwright runtime without capture devices.');
    }
    const outputDir = await mkdtemp(join(tmpdir(), 'r7-media-worker-'));
    try {
      const result = await Bun.$`${process.execPath} --no-env-file ./node_modules/@playwright/test/cli.js test --config ./automation/checks/fixtures/media-routing/playwright.config.ts --project ${profile}`
        .env({
          PATH: process.env.PATH ?? '',
          HOME: process.env.HOME ?? '',
          PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/ms-playwright',
          CI: '1',
          FORCE_COLOR: '0',
          DEBUG: 'pw:browser',
          R7_NO_DOTENV: '1',
          R7_MEDIA_EXPLICIT_CHROME: '/opt/google/chrome/chrome',
          R7_MEDIA_OUTPUT_DIR: outputDir,
        }).quiet().nothrow();
      const output = result.text() + result.stderr.toString();
      const launches = [...output.matchAll(/<launching> (\S+)[^\n]*/g)];
      const processExits = output.match(/<process did exit: exitCode=0, signal=null>/g) ?? [];
      console.log(output.split('\n').filter(line => /R7_MEDIA_|<launching>|<process did exit:|\b\d+ passed\b/.test(line)).join('\n'));
      expect(result.exitCode, output).toBe(0);
      expect(launches.length).toBeGreaterThan(0);
      expect(processExits).toHaveLength(launches.length);
      for (const launch of launches) {
        expect(launch[1], `${profile} actual worker executable`).toBe(executable);
        if (profile === 'chromium' || profile === 'chrome' || profile === 'edge' || profile === 'chrome-explicit-path') {
          expect(launch[0]).toContain('--r7-media-worker-project-option');
          expect(launch[0]).toContain('--use-fake-device-for-media-stream');
        } else {
          expect(launch[0]).not.toContain('--use-fake-device-for-media-stream');
        }
        if (profile === 'chromium') expect(launch[0]).toContain('--auto-accept-camera-and-microphone-capture');
        else expect(launch[0]).not.toContain('--auto-accept-camera-and-microphone-capture');
      }
      expect(output).toContain('R7_MEDIA_TRACKS ');
      expect(output).toContain('R7_MEDIA_LATE_TRACKS ');
    } finally {
      await rm(outputDir, { force: true, recursive: true });
    }
  }, 120_000);
}
