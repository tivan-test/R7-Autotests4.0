import { isAbsolute } from 'node:path';

export const coreBrowserIds = Object.freeze(['chrome', 'edge', 'firefox', 'webkit'] as const);

export type BrowserId = typeof coreBrowserIds[number] | 'yandex' | 'chromium';

export type YandexCompatibility = {
  status: 'compatible' | 'incompatible' | 'blocked';
  os: string;
  osVersion: string;
  arch: string;
  browserVersion: string;
  playwrightVersion: string;
  evidence: string[];
};

// Supplied to Playwright children only after Runner verifies and admits Yandex.
export const verifiedYandexExecutableKey = 'R7_YANDEX_VERIFIED_EXECUTABLE';

export function requireYandexExecutable(executable: string | undefined): string {
  if (!executable || !isAbsolute(executable)) {
    throw Error('Отсутствует привязка к проверенному исполняемому файлу Яндекс Браузера.');
  }
  return executable;
}

export type BrowserProfile = {
  id: BrowserId;
  engine: 'chromium' | 'firefox' | 'webkit';
  channel?: 'chrome' | 'msedge';
  executablePath?: string;
  core: boolean;
  experimental: boolean;
};

// Existing Playwright discovery and saved results still use these project names during the migration.
export const legacyBrowserProjectIds = ['chromium', 'firefox', 'webkit', 'msedge'] as const;

const browserOptions: Record<BrowserId, Pick<BrowserProfile, 'engine' | 'channel'>> = {
  chrome: { engine: 'chromium', channel: 'chrome' },
  edge: { engine: 'chromium', channel: 'msedge' },
  firefox: { engine: 'firefox' },
  webkit: { engine: 'webkit' },
  yandex: { engine: 'chromium' },
  chromium: { engine: 'chromium' },
};

function isBrowserId(value: string): value is BrowserId {
  return Object.hasOwn(browserOptions, value);
}

export function normalizeBrowsers(value: string | undefined): BrowserId[] {
  if (value === undefined) return ['chrome'];
  const selection = value.trim();
  if (selection === 'all') return [...coreBrowserIds];

  const selected = new Set<BrowserId>();
  for (const token of selection.split(',')) {
    const name = token.trim();
    if (!name) throw new Error('--browsers ожидает непустой список без пустых элементов.');
    if (name === 'all') throw new Error('Значение all в --browsers используется отдельно.');
    if (name === 'safari') {
      throw new Error('Safari недоступен в --browsers. Сборка Playwright WebKit и настоящий Safari — разные продукты.');
    }
    const id = name === 'msedge' ? 'edge' : name;
    if (!isBrowserId(id)) throw new Error(`Неизвестный браузер «${name}» в --browsers.`);
    selected.add(id);
  }
  return [...selected];
}

export function browserProfile(id: BrowserId, env: Readonly<Record<string, string | undefined>>): BrowserProfile {
  const profile: BrowserProfile = {
    id,
    ...browserOptions[id],
    core: coreBrowserIds.some(coreId => coreId === id),
    experimental: id === 'yandex',
  };
  if (id === 'yandex') {
    const executablePath = env.R7_YANDEX_EXECUTABLE;
    // An explicit missing path allows discovery and stops launch from using bundled Chromium.
    profile.executablePath = executablePath?.trim() ? executablePath : '/__r7_yandex_not_configured__/browser';
  }
  return profile;
}
