import type { AccountNumber } from './accounts';
import { coreBrowserIds, legacyBrowserProjectIds, type BrowserId } from './browsers';

export { legacyBrowserProjectIds as browserNames };

export const browserProjectIds = Object.freeze([...coreBrowserIds, 'yandex', 'chromium'] as const);
export const setupProjectName = (browser: BrowserId) => `setup-${browser}` as const;

export function browserIdForProject(project: string): BrowserId {
  const browserId = browserProjectIds.find(id => id === project || setupProjectName(id) === project);
  if (!browserId) throw Error('Неизвестный проект Playwright для подготовки сессии.');
  return browserId;
}

export function isSetupProjectName(name: string): boolean {
  return name === 'setup' || browserProjectIds.some(id => name === setupProjectName(id));
}

export function isKnownProjectName(name: string): boolean {
  return isSetupProjectName(name) || browserProjectIds.some(id => name === id) ||
    legacyBrowserProjectIds.some(id => name === id);
}

export type ProductKind = 'smoke' | 'regress';
export type CatalogItem = { id: string; title: string; tags: readonly string[] };
export type SelectionOptions = { only?: ProductKind; grep?: RegExp; ids?: string[] };

export function normalizeOnly(values: readonly string[] = []): ProductKind | undefined {
  if (values.length > 1) throw new Error('--only можно указать только один раз.');
  const [only] = values;
  if (only === undefined || only === 'all') return undefined;
  if (only === 'smoke' || only === 'regress') return only;
  throw new Error('--only принимает smoke, regress или all.');
}

export function selectProductIds(catalog: readonly CatalogItem[], options: SelectionOptions): string[] {
  const seen = new Set<string>();
  const grep = options.grep && new RegExp(options.grep.source, options.grep.flags.replace(/[gy]/g, ''));
  const requested = options.ids && new Set(options.ids);
  if (requested && (options.only || options.grep)) throw Error('--ids используется отдельно от --only и -g.');
  if (requested && (!requested.size || [...requested].some(id => !/^(SM|RG)-\d{4}$/.test(id)))) {
    throw Error('--ids ожидает ID через запятую, например SM-0001,SM-0003.');
  }
  const selected: string[] = [];
  for (const { id, title, tags } of catalog) {
    if (seen.has(id)) throw new Error(`повтор ID ${id}`);
    seen.add(id);
    if (requested && !requested.has(id)) continue;
    if (options.only && !tags.includes(`@${options.only}`)) continue;
    if (grep && !grep.test([title, ...tags].join(' '))) continue;
    selected.push(id);
  }
  if (requested) {
    const unknown = [...requested].filter(id => id !== 'SM-0000' && !seen.has(id));
    if (unknown.length) throw Error(`Неизвестные ID: ${unknown.join(', ')}.`);
    if (!selected.length && requested.has('SM-0000')) return [];
  }
  if (!selected.length) throw new Error('По заданным условиям нет тестов.');
  return selected.sort((a, b) => b.slice(0, 2).localeCompare(a.slice(0, 2)) || a.localeCompare(b));
}

export function requiredAccountCount(item: CatalogItem): AccountNumber {
  const tags = item.tags.filter(tag => tag.startsWith('@accounts-'));
  if (tags.length !== 1 || !/^@accounts-[123]$/.test(tags[0])) throw new Error(`${item.id}: нужен один тег @accounts-N.`);
  return Number(tags[0].at(-1)) as AccountNumber;
}
