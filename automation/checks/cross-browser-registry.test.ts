import { expect, test } from 'bun:test';
import { browserProfile, coreBrowserIds, normalizeBrowsers } from '../runner/browsers';

test('canonical browser selection has no silent aliases', () => {
  expect(coreBrowserIds).toEqual(['chrome', 'edge', 'firefox', 'webkit']);
  expect(normalizeBrowsers(undefined)).toEqual(['chrome']);
  expect(normalizeBrowsers('all')).toEqual(['chrome', 'edge', 'firefox', 'webkit']);
  expect(normalizeBrowsers('msedge,edge,firefox')).toEqual(['edge', 'firefox']);
  expect(normalizeBrowsers(' webkit, chrome , webkit,yandex ')).toEqual(['webkit', 'chrome', 'yandex']);
  expect(normalizeBrowsers('chromium')).toEqual(['chromium']);
  expect(() => normalizeBrowsers('safari')).toThrow('Сборка Playwright WebKit и настоящий Safari — разные продукты');
  expect(() => normalizeBrowsers('chrome,')).toThrow();
  expect(() => normalizeBrowsers('all,yandex')).toThrow();
  expect(() => normalizeBrowsers(' ')).toThrow();
  expect(() => normalizeBrowsers('constructor')).toThrow();
});

test('browser profiles use their own engine and branded launch options', () => {
  expect(browserProfile('chrome', {})).toEqual({
    id: 'chrome', engine: 'chromium', channel: 'chrome', core: true, experimental: false,
  });
  expect(browserProfile('edge', {})).toEqual({
    id: 'edge', engine: 'chromium', channel: 'msedge', core: true, experimental: false,
  });
  expect(browserProfile('firefox', {})).toEqual({
    id: 'firefox', engine: 'firefox', core: true, experimental: false,
  });
  expect(browserProfile('webkit', {})).toEqual({
    id: 'webkit', engine: 'webkit', core: true, experimental: false,
  });
  expect(browserProfile('chromium', {})).toEqual({
    id: 'chromium', engine: 'chromium', core: false, experimental: false,
  });
});

test('Yandex uses an explicit executable without falling back to bundled Chromium', () => {
  const missingExecutable = '/__r7_yandex_not_configured__/browser';
  expect(browserProfile('yandex', {})).toEqual({
    id: 'yandex', engine: 'chromium', executablePath: missingExecutable, core: false, experimental: true,
  });
  expect(browserProfile('yandex', { R7_YANDEX_EXECUTABLE: '' }).executablePath).toBe(missingExecutable);
  expect(browserProfile('yandex', { R7_YANDEX_EXECUTABLE: '/opt/Yandex Browser/yandex' }).executablePath)
    .toBe('/opt/Yandex Browser/yandex');
});
