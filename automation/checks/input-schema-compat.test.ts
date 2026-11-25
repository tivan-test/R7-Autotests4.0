import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CampaignJuxt } from '../campaign/juxt';
import { captureBaseline, compareCampaignInput, planWaves } from '../campaign/state';
import { readCurrentSnapshot, readSnapshotPair, SNAPSHOT_ROOT, writeSnapshotPair } from '../runner/backup';
import type { ReadTool } from '../runner/juxt';
import type { SnapshotPair } from '../runner/safe-export';
import { verifyWebPcSnapshot } from '../runner/web-pc-snapshot';

const archive = join(SNAPSHOT_ROOT, '2026-11-24T21-04-04-762Z-03f5eb58-ec46-45d8-84a4-8280f65cbdc0');
const original = await readSnapshotPair(archive);
const manualId = 't4c4ipe5tomwv03kcs';
const current = structuredClone(original);
current.input.schema.columns = current.input.schema.columns.filter(column => column.id !== manualId);
for (const row of current.input.rows) delete row.data[manualId];

function localClient(pair: SnapshotPair) {
  const client = new CampaignJuxt('fixture');
  client.call = async <T>(tool: ReadTool, args: Record<string, unknown>): Promise<T> => {
    const table = args.documentId === 3288 ? pair.input : pair.webPc;
    if (tool === 'datatable_get_schema') return table.schema as T;
    const columns = JSON.parse(String(args.columns)) as string[];
    if (columns.some(id => !table.schema.columns.some(column => column.id === id))) throw Error('Запрошено удалённое поле');
    const offset = Number(args.offset);
    return { rows: table.rows.slice(offset, offset + Number(args.limit)), total: table.rows.length } as T;
  };
  return client;
}

test('при активации архива считаются пустые ручные ID, для нового снимка счётчик отсутствует', async () => {
  const root = await mkdtemp(join(tmpdir(), 'r7-input-schema-'));
  try {
    expect((await verifyWebPcSnapshot(original)).counts.emptyManualIds).toBe(367);
    await writeSnapshotPair(root, current);
    const saved = await readCurrentSnapshot(root);
    expect(saved.input.schema).toEqual(current.input.schema);
    expect((await verifyWebPcSnapshot(saved)).counts.emptyManualIds).toBeNull();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('архивная очередь и редакции по UUID совпадают после удаления пустого ручного ID', async () => {
  const provenance = { mode: 'verified-snapshot' as const, directory: archive, codeSha: 'a'.repeat(40) };
  const baseline = await captureBaseline('fixture', original, provenance);
  const updated = await captureBaseline('fixture', current, provenance);
  expect(updated.sources).toEqual(baseline.sources);
  expect(planWaves(updated.sources)).toEqual(planWaves(baseline.sources));
  expect(compareCampaignInput(baseline, current.input)).toEqual({
    missingUuids: [], addedUuids: [], changedRevisions: [], changedStatuses: [],
  });
});

test('координатор читает UUID и колонки из обеих схем при архивной и новой ведомости', async () => {
  for (const live of [original, current]) {
    for (const baseline of [original, current]) {
      const client = localClient(live);
      await client.checkTables(baseline);
      expect(await client.readTable(baseline.input)).toEqual(live.input.rows);
    }
  }
});

test('неверный тип существующего ручного ID отклоняется даже с новой ведомостью', async () => {
  const wrong = structuredClone(original);
  wrong.input.schema.columns.find(column => column.id === manualId)!.type = 'boolean';
  await expect(verifyWebPcSnapshot(wrong)).rejects.toThrow(/ID/);
  await expect(localClient(wrong).checkTables(current)).rejects.toThrow(/ID/);
});

test('изменения обязательных колонок и связей по-прежнему блокируют координатор', async () => {
  for (const kind of ['registry', 'relation', 'author'] as const) {
    const wrong = structuredClone(current);
    if (kind === 'registry') wrong.webPc.schema.columns = wrong.webPc.schema.columns.filter(c => c.name !== 'ID');
    if (kind === 'relation') wrong.input.schema.columns.find(c => c.id === 'r7_coverage_smoke')!.referenceMultiple = false;
    if (kind === 'author') wrong.input.schema.columns = wrong.input.schema.columns.filter(c => c.name !== 'Автор');
    await expect(localClient(wrong).checkTables(original)).rejects.toThrow();
  }
});
