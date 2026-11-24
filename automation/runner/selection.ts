import type { AccountNumber } from './accounts';

export const browserNames = ['chromium', 'firefox', 'webkit', 'msedge'] as const;

export type ProductKind = 'smoke' | 'regress';
export type CatalogItem = { id: string; title: string; tags: readonly string[] };
export type SelectionOptions = { only?: ProductKind; grep?: RegExp };

export function selectProductIds(catalog: readonly CatalogItem[], options: SelectionOptions): string[] {
  const seen = new Set<string>();
  const grep = options.grep && new RegExp(options.grep.source, options.grep.flags.replace(/[gy]/g, ''));
  const selected: string[] = [];
  for (const { id, title, tags } of catalog) {
    if (seen.has(id)) throw new Error(`повтор ID ${id}`);
    seen.add(id);
    if (options.only && !tags.includes(`@${options.only}`)) continue;
    if (grep && !grep.test([title, ...tags].join(' '))) continue;
    selected.push(id);
  }
  if (!selected.length) throw new Error('По заданным условиям нет тестов.');
  return selected.sort((a, b) => b.slice(0, 2).localeCompare(a.slice(0, 2)) || a.localeCompare(b));
}

export function requiredAccountCount(item: CatalogItem): AccountNumber {
  const tags = item.tags.filter(tag => tag.startsWith('@accounts-'));
  if (tags.length !== 1 || !/^@accounts-[123]$/.test(tags[0])) throw new Error(`${item.id}: нужен один тег @accounts-N.`);
  return Number(tags[0].at(-1)) as AccountNumber;
}
