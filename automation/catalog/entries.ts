import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { isRowId } from '../runner/juxt';
import frozenIdentities from './frozen-identities.json';
import revoked from './revoked.json';
import manifest from './web-pc.json';

type Spec = typeof manifest.tests[number];
type CatalogSpec = Spec & { sourceUuid?: string };
type CampaignSpec = Spec & { sourceUuid: string };
export const campaignTests: readonly CampaignSpec[] = manifest.campaignTests;
export const webPcTests: readonly CatalogSpec[] = [...manifest.tests, ...campaignTests];
const allowedIdentities: Readonly<Record<string, string>> = frozenIdentities;
const revokedIds = new Set(revoked.map(entry => entry.id));
const revokedRegistryRows = new Set(revoked.map(entry => entry.registryRowId));

export function sourceUuidFromSpec(source: string, file: string): string {
  const headers = [...source.matchAll(/^\/\/ Источник:[^\r\n]*?строка ([\da-f-]+)[ \t]*\r?$/gmi)];
  if (headers.length !== 1 || !isRowId(headers[0][1])) throw Error(`${file}: некорректный UUID в // Источник.`);
  return headers[0][1].toLowerCase();
}

export function validateCatalog(catalog = manifest) {
  const ids = new Set<string>();
  const registry = new Set<string>();
  const sources = new Set<string>();
  const specs: readonly CatalogSpec[] = [...catalog.tests,...catalog.campaignTests];
  for (const spec of specs) {
    const { id, role, file, sourceSha256, registryRowId } = spec;
    if (revokedIds.has(id) || (isRowId(registryRowId) && revokedRegistryRows.has(registryRowId.toLowerCase()))) {
      throw Error(`Каталог: отозван ID или UUID реестра у ${id}.`);
    }
    const setup = id === 'SM-0000';
    if (!/^(SM|RG)-\d{4}$/.test(id) || ids.has(id) ||
        role !== (setup ? 'setup' : id.startsWith('SM-') ? 'smoke' : 'regress') ||
        !new RegExp(`^tests/web-pc/${role}/${id}-[^/]+\\.${setup ? 'setup' : 'spec'}\\.ts$`).test(file) ||
        !/^[a-f\d]{64}$/.test(sourceSha256) || !isRowId(registryRowId) || registry.has(registryRowId.toLowerCase())) {
      throw Error(`Некорректная или повторная запись каталога: ${id}.`);
    }
    ids.add(id);
    registry.add(registryRowId.toLowerCase());
    if (Object.hasOwn(spec,'sourceUuid')) {
      const { sourceUuid } = spec;
      if (!isRowId(sourceUuid) || sourceUuid !== sourceUuid.toLowerCase() || sources.has(sourceUuid))
        throw Error(`Каталог: некорректный или повторный UUID источника у ${id}.`);
      sources.add(sourceUuid);
    }
  }
  for (const spec of catalog.campaignTests) {
    if (catalog.issuedIds.includes(spec.id) || !Object.hasOwn(spec,'sourceUuid'))
      throw Error(`Каталог: ранее выданный ID или некорректный UUID источника у ${spec.id}.`);
  }
  // Freeze registration identities while retaining ordinary source updates.
  for (const group of ['tests', 'campaignTests'] as const) {
    for (const { id, role, file, registryRowId, sourceUuid } of catalog[group] as readonly CatalogSpec[]) {
      const identity = JSON.stringify([group, role, file, registryRowId, sourceUuid ?? null]);
      if (!Object.hasOwn(allowedIdentities, id) || allowedIdentities[id] !== createHash('sha256').update(identity).digest('hex')) {
        throw Error(`Состав активного каталога зафиксирован: неизвестный ID или изменённая привязка у ${id}.`);
      }
    }
  }
}

export function verifyProductFiles(directory: string): void {
  validateCatalog();
  const productPath = join(directory, 'tests/web-pc');
  const localFiles = new Set(
    existsSync(productPath)
      ? readdirSync(productPath, { recursive: true, withFileTypes: true })
          .filter(entry => /\.(spec|setup)\.[cm]?[jt]sx?$/i.test(entry.name) && !entry.isDirectory())
          .map(entry => relative(directory, join(entry.parentPath, entry.name)).split(sep).join('/'))
      : [],
  );
  const manifestFiles = new Set(webPcTests.map(({ file }) => file));
  const errors = [];
  for (const file of manifestFiles) {
    if (!localFiles.has(file)) errors.push(`Отсутствует: ${file}`);
  }
  for (const file of localFiles) {
    if (!manifestFiles.has(file)) errors.push(`Лишний файл: ${file}`);
  }
  const sourceUuids = new Set<string>();
  for (const { file, sourceSha256, role, sourceUuid } of webPcTests) {
    if (!localFiles.has(file)) continue;
    const contents = readFileSync(join(directory, file));
    const actual = createHash('sha256').update(contents).digest('hex');
    if (actual !== sourceSha256) errors.push(`Не совпадает SHA-256: ${file}`);
    if (role !== 'setup') {
      const uuid = sourceUuidFromSpec(contents.toString('utf8'), file);
      if (sourceUuids.has(uuid) || (sourceUuid !== undefined && sourceUuid !== uuid)) errors.push(`Не совпадает UUID источника: ${file}`);
      sourceUuids.add(uuid);
    }
  }
  if (errors.length) throw new Error(errors.sort().join('\n'));
}
