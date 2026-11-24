import type { AccountNumber } from './accounts';

export const browserNames = ['chromium', 'firefox', 'webkit', 'msedge'] as const;

export type ProductKind = 'smoke' | 'regress';
export type CatalogItem = { id: string; title: string; tags: readonly string[] };
export type SelectionOptions = { only?: ProductKind; grep?: RegExp; ids?: string[] };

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
