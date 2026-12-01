import { expect, spyOn, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coordinate, type Request } from '../campaign/coordinator';
import { bindCatalog } from '../campaign/evidence';
import { authors, CampaignJuxt, fields } from '../campaign/juxt';
import { validateCatalog } from '../catalog/entries';
import revoked from '../catalog/revoked.json';
import manifest from '../catalog/web-pc.json';
import { DOC, PROJECT } from '../runner/juxt';
import type { Snapshot } from '../runner/safe-export';

const paused = /Автоматизация кампании временно приостановлена/;
const retiredIds = [
  'SM-0039', 'SM-0042', 'SM-0043', 'SM-0090', 'RG-0118', 'RG-0122', 'RG-0126', 'RG-0131',
  'RG-0133', 'RG-0149', 'RG-0182', 'RG-0241', 'RG-0242', 'RG-0292', 'RG-0294',
  'SM-0074',
];
const retiredRegistryUuid = '49779905-3662-4c9d-8e3d-fe7430ca116e';
const unknown = {
  id: 'RG-9876', role: 'regress', file: 'tests/web-pc/regress/RG-9876-new.spec.ts',
  sourceSha256: 'a'.repeat(64), registryRowId: '00000000-0000-4000-8000-000000000001',
  sourceUuid: '00000000-0000-4000-8000-000000000002',
};

test('active catalog retains setup and 340 products without the 16 retired IDs', () => {
  const entries = [...manifest.tests, ...manifest.campaignTests];
  expect(entries).toHaveLength(341);
  expect(entries.filter(entry => entry.role === 'setup').map(entry => entry.id)).toEqual(['SM-0000']);
  expect(revoked.map(entry => entry.id).sort()).toEqual([...retiredIds].sort());
  for (const retired of revoked) {
    expect(entries.some(entry => entry.id === retired.id || entry.registryRowId === retired.registryRowId)).toBe(false);
    expect(existsSync(join(import.meta.dir, '../..', retired.file))).toBe(false);
  }
});

test('catalog rejects a structurally valid new entry and preserves hash updates of existing tests', () => {
  const catalog = structuredClone(manifest);
  catalog.campaignTests[0].sourceSha256 = 'f'.repeat(64);
  expect(() => validateCatalog(catalog)).not.toThrow();
  catalog.campaignTests.push(unknown);
  expect(() => validateCatalog(catalog)).toThrow(/зафиксирован/);
});

test('catalog rejects a changed registry binding under an existing ID', () => {
  const catalog = structuredClone(manifest);
  catalog.campaignTests[0].registryRowId = unknown.registryRowId;
  expect(() => validateCatalog(catalog)).toThrow(/зафиксирован/);
});

test('catalog rejects a revoked ID or registry UUID under a new ID', () => {
  for (const entry of [
    { ...unknown, id: 'SM-0039', role: 'smoke', file: 'tests/web-pc/smoke/SM-0039-returned.spec.ts' },
    { ...unknown, registryRowId: retiredRegistryUuid.toUpperCase() },
    { ...unknown, id: 'SM-0074', role: 'smoke', file: 'tests/web-pc/smoke/SM-0074-returned.spec.ts' },
    { ...unknown, registryRowId: '7b00eff0-2088-4c88-a5b9-f9e6ad6bf6ef' },
  ]) {
    const catalog = structuredClone(manifest);
    catalog.campaignTests = [entry];
    expect(() => validateCatalog(catalog)).toThrow(/отозван/);
  }
});

test('coordinator rejects every campaign action before state, capture, or external access', async () => {
  const root = mkdtempSync(join(tmpdir(), 'r7-frozen-campaign-'));
  const directory = join(root, 'campaign');
  const capture = () => Promise.reject(Error('unexpected capture'));
  const loadClient = () => { throw Error('unexpected client access'); };
  const actions: Request['action'][] = [
    'init', 'open', 'claim', 'register', 'attach-run', 'close', 'sync-pending', 'resume', 'verify',
  ];
  try {
    for (const action of actions) {
      await expect(coordinate({ root, directory, campaignId: 'test', capture, loadClient }, {
        action, wave: 1, source: unknown.sourceUuid, retryAccess: true,
      })).rejects.toThrow(paused);
      expect(existsSync(directory)).toBe(false);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('direct registration cannot contact Juxt even with a complete registry payload', async () => {
  const table: Snapshot = {
    project: PROJECT, documentId: DOC.webPc, exportedAt: '2026-12-01T10:51:56.661Z',
    schema: { columns: authors.map((name, index) => ({ id: 'author' + index, name, type: 'text' })) },
    rows: [],
  };
  const data = Object.fromEntries([[fields.id, unknown.id], ...table.schema.columns.map(column => [column.id, column.name])]);
  const transport = spyOn(globalThis, 'fetch').mockRejectedValue(Error('unexpected network request'));
  try {
    await expect(new CampaignJuxt('test-token').createRegistry(table, data)).rejects.toThrow(paused);
    expect(transport).not.toHaveBeenCalled();
  } finally {
    transport.mockRestore();
  }
});

test('direct catalog registration leaves catalog bytes untouched', () => {
  const root = mkdtempSync(join(tmpdir(), 'r7-frozen-binding-'));
  const path = join(root, 'automation/catalog/web-pc.json');
  const original = JSON.stringify(manifest);
  try {
    mkdirSync(join(root, 'automation/catalog'), { recursive: true });
    writeFileSync(path, original);
    expect(() => bindCatalog(root, unknown)).toThrow(paused);
    expect(readFileSync(path, 'utf8')).toBe(original);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
