import { chromium, expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const variant = 'variant-A';
const identity = { path: import.meta.path, dir: import.meta.dir, url: import.meta.url };
export { variant, identity };

const initial = 'variant-' + 'A';
const changed = 'variant-' + 'B';
const unicode = 'Кот 🐾';
const caseId = process.env.R7_SYNTHETIC_SOURCE_SETUP === '1' ? 'SM-0000' : 'SM-0001';

async function reload(file: string) {
  const route = process.env.R7_SYNTHETIC_SOURCE_RELOAD;
  const change = process.env.R7_SYNTHETIC_SOURCE_RELOAD_CHANGE;
  if (!route) return;
  const localRequire = createRequire(import.meta.url);
  process.env.R7_SYNTHETIC_SOURCE_RELOADING = '1';
  const first = Buffer.from("export const variant = '");
  const last = Buffer.from("'; export const identity = { path: import.meta.path, dir: import.meta.dir, url: import.meta.url };\r\n");
  if (change === 'missing') {
    unlinkSync(file);
  } else {
    const data = change === 'invalid' ? Buffer.from([0x80]) : Buffer.from('variant-B');
    writeFileSync(file, Buffer.concat([Buffer.from('\uFEFF'), first, data, last]));
  }
  delete localRequire.cache[file];
  const url = pathToFileURL(file).href;
  try {
    const loaded = route === 'require' ? localRequire(file) : await import(url + (route === 'query' ? '?actually-reloaded' : ''));
    return { variant: loaded.variant, identity: loaded.identity };
  } catch (error) {
    const { code, name, message } = error as NodeJS.ErrnoException;
    return { code, name, message };
  }
}

if (process.env.R7_SYNTHETIC_SOURCE_RELOADING !== '1') test(caseId + ' loaded bytes', { tag: '@smoke' }, async ({ request }, info) => {
  // The request fixture creates a Playwright request context without requesting any URL.
  expect(request).toBeDefined();
  expect(import.meta.path).toBe(info.file);
  expect(import.meta.dir).toBe(dirname(info.file));
  if (process.env.R7_SYNTHETIC_SOURCE_ALIAS === '1') {
    await import(pathToFileURL(info.file).href + '?synthetic-alias');
  }
  const browserName = process.env.R7_SYNTHETIC_SOURCE_BROWSER;
  if (browserName) {
    const browser = await chromium.launch(browserName === 'chrome' ? { channel: 'chrome' } : {});
    try {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.setContent('<h1>Source and process</h1>');
      await expect(page.getByRole('heading')).toHaveText('Source and process');
      await Bun.sleep(300); // Keep the synthetic browser alive for the asynchronous OS probe.
    } finally {
      await browser.close();
    }
  }
  expect(Array.from(unicode, char => char.codePointAt(0))).toEqual([0x41a, 0x43e, 0x442, 0x20, 0x1f43e]);
  if (process.env.R7_SYNTHETIC_SOURCE_CHANGE === '1' && info.retry === 0) {
    const contents = readFileSync(info.file, 'utf8');
    writeFileSync(info.file, contents.replace("const variant = '" + initial + "';", "const variant = '" + changed + "';"));
  }
  const reloaded = await reload(info.file);
  const diskSha256 = existsSync(info.file) ? createHash('sha256').update(readFileSync(info.file)).digest('hex') : null;
  info.annotations.push({ type: 'synthetic-source-behavior', description: JSON.stringify({ variant, diskSha256, pid: process.pid, reloaded }) });
  const change = process.env.R7_SYNTHETIC_SOURCE_RELOAD_CHANGE;
  if (change === 'valid') expect(reloaded).toEqual({ variant: 'variant-B', identity });
  if (change === 'invalid') expect(reloaded).toEqual({ variant: String.fromCharCode(128), identity });
  if (change === 'missing') expect(reloaded).toHaveProperty('message');
  if (process.env.R7_SYNTHETIC_SOURCE_CHANGE === '1') {
    expect(variant).toBe(info.retry === 0 ? initial : changed);
    expect(info.retry, 'allocate the next worker after the disk replacement').toBe(1);
  }
});
