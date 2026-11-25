import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSnapshotPair, SNAPSHOT_ROOT } from '../runner/backup';
import { captureBaseline, compareCampaignInput, initializeCampaign, planWaves } from '../campaign/state';

const directory = join(SNAPSHOT_ROOT, '2026-11-24T21-04-04-762Z-03f5eb58-ec46-45d8-84a4-8280f65cbdc0');
const pair = await readSnapshotPair(directory);
const provenance = { mode: 'verified-snapshot' as const, directory, codeSha: 'a'.repeat(40) };
const baseline = await captureBaseline('web-pc-01', pair, provenance);
const column = (name: string) => pair.input.schema.columns.find(col => col.name === name)!.id;
const cohort = baseline.sources.filter(row => row.inCohort);

for (const [count, sizes] of [[0, []], [1, [1]], [10, [10]], [11, [10, 1]], [357, [...Array(35).fill(10), 7]]] as const) {
  test(`распределяет ${count} согласованных UUID без повторов`, () => {
    const sources = Array.from({ length: count }, (_, i) => ({ ...cohort[0], sourceOrder: i,
      sourceUuid: `80000000-0000-4000-8000-${String(i).padStart(12, '0')}` }));
    const waves = planWaves(sources);
    expect(waves.map(wave => wave.sourceUuids.length)).toEqual([...sizes]);
    expect(waves.flatMap(wave => wave.sourceUuids)).toEqual(sources.map(row => row.sourceUuid));
  });
}

test('выбирает в первую волну простые веб-Smoke и различает мобильную проверку и переключатель в вебе', () => {
  const build = (i: number, kind: string, section: string, accounts: string, device: string | null) => ({
    ...cohort[0], sourceOrder: i, sourceUuid: `70000000-0000-4000-8000-${String(i).padStart(12, '0')}`, kind, section, accounts, device,
  });
  const rows = [build(0, 'smoke', 'А', '2', null), build(1, 'regress', 'Б', '1', null),
    build(2, 'smoke', 'А', '1', 'Android'), build(3, 'smoke', 'Б', '1', null), build(4, 'smoke', 'Б', '1', null)];
  expect(planWaves([...rows].reverse())[0].sourceUuids).toEqual([3, 4, 0, 1, 2].map(i => rows[i].sourceUuid));
  const byUuid = new Map(cohort.map(row => [row.sourceUuid, row]));
  expect(byUuid.get('1247ca33-b2e1-4bbf-a1af-22e224fec941')?.device).toBe('Android');
  expect(byUuid.get('15862504-a64c-4873-adbc-b3fbcede6c10')?.device).toBe('мобильный клиент');
  expect(byUuid.get('b96ddfee-910c-4d91-bb51-53c256ff7071')?.device).toBeNull();
});

test('выявляет изменения авторских полей и статуса, пропавшие и добавленные UUID отдельно', () => {
  const table = structuredClone(pair.input);
  const first = table.rows.find(r => r.id === cohort[0].sourceUuid)!;
  first.data[column('Автотест')] = 'Новое';
  first.data[column('Обратная связь от агента')] = 'заметка';
  const second = table.rows.find(r => r.id === cohort[1].sourceUuid)!;
  second.data[column('Автор')] = 'Другой автор';
  const third = table.rows.find(r => r.id === cohort[2].sourceUuid)!;
  third.id = '88888888-4444-4444-8888-888888888888';
  const diff = compareCampaignInput(baseline, table);
  expect(diff.changedRevisions.map(c => c.sourceUuid)).toEqual([second.id]);
  expect(diff.changedStatuses).toEqual([{ sourceUuid: first.id, before: '', after: 'Новое' }]);
  expect(diff.missingUuids).toEqual([cohort[2].sourceUuid]);
  expect(diff.addedUuids).toEqual([third.id]);
});

test('ведомость сохраняет ранее захваченный UUID и исключает посторонние пустые строки', async () => {
  const selected = cohort[0].sourceUuid;
  const next = structuredClone(pair);
  next.input.rows.find(row => row.id === selected)!.data[column('Автотест')] = 'В работе';
  const captured = await captureBaseline('campaign', next, provenance, [selected]);
  expect(captured.sources.filter(r => r.inCohort).map(r => r.sourceUuid)).toEqual([selected]);
  expect(captured.historicalReady).toHaveLength(10);
  expect(captured.activeTests.map(t => t.id)).toContain('SM-0000');
  expect(captured.activeTests).toHaveLength(11);
  await expect(captureBaseline('campaign', next, provenance, [selected, selected])).rejects.toThrow();
});

test('отказывает в старте при разновременной паре или повторяющемся UUID', async () => {
  const next = structuredClone(pair);
  next.input.exportedAt = '2020-01-01T00:00:00.000Z';
  await expect(captureBaseline('campaign', next, provenance)).rejects.toThrow();
  next.input.exportedAt = next.webPc.exportedAt;
  next.input.rows.push(next.input.rows[0]);
  await expect(captureBaseline('campaign', next, provenance)).rejects.toThrow();
});

test('после сбоя и повторного старта читает первоначальный состав волн и защищает содержимое очереди', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'campaign-'));
  try {
    const init = () => initializeCampaign(dir, 'web-pc-01', async () => baseline);
    const [first, other] = await Promise.all([init(), init()]);
    expect(first.queue).toEqual(other.queue);
    const ledger = await readFile(join(dir, 'journal.jsonl'), 'utf8');
    await unlink(join(dir, 'queue.json'));
    const resumed = await initializeCampaign(dir, 'web-pc-01', async () => { throw Error('повторный импорт'); });
    expect(resumed.queue).toEqual(first.queue);
    expect(await readFile(join(dir, 'journal.jsonl'), 'utf8')).toBe(ledger);
    await writeFile(join(dir, 'queue.json'), '{}');
    await expect(init()).rejects.toThrow();
    await unlink(join(dir, 'baseline.json'));
    await expect(init()).rejects.toThrow();
    await expect(readFile(join(dir, 'baseline.json'))).rejects.toThrow();
  } finally { await rm(dir, { recursive: true, force: true }); }
});

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('открывает замороженный порядок из прежней версии и восстанавливает его после потери queue.json', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'campaign-prior-'));
  try {
    const waves = planWaves(baseline.sources);
    waves[0].sourceUuids.reverse();
    const queue = { version: 1, campaignId: baseline.campaignId, baselineSha256: hash(baseline), waves };
    const event = { event: 'baseline-created', campaignId: baseline.campaignId, exportedAt: baseline.exportedAt,
      mode: baseline.provenance.mode, baselineSha256: hash(baseline), queueSha256: hash(queue) };
    await writeFile(join(dir, 'baseline.json'), JSON.stringify(baseline));
    await writeFile(join(dir, 'queue.json'), JSON.stringify(queue));
    await writeFile(join(dir, 'journal.jsonl'), JSON.stringify(event) + '\n');
    const resume = () => initializeCampaign(dir, baseline.campaignId, async () => { throw Error('повторный импорт'); });
    expect((await resume()).queue).toEqual(queue);
    await unlink(join(dir, 'queue.json'));
    expect((await resume()).queue).toEqual(queue);
    const reordered = structuredClone(queue);
    reordered.waves[0].sourceUuids.reverse();
    await writeFile(join(dir, 'queue.json'), JSON.stringify(reordered));
    await expect(resume()).rejects.toThrow();
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('отклоняет неверный UUID, повтор, потерянную строку и некорректную волну даже с согласованным хешем', async () => {
  const waves = planWaves(baseline.sources);
  const changes = [
    (w: typeof waves) => { w[0].sourceUuids[0] = 'unknown'; },
    (w: typeof waves) => { w[0].sourceUuids[0] = w[0].sourceUuids[1]; },
    (w: typeof waves) => { w[0].sourceUuids.pop(); },
    (w: typeof waves) => { w[0].sourceUuids.push(w[1].sourceUuids.pop()!); },
    (w: typeof waves) => { w[w.length - 1].sourceUuids.push(w[0].sourceUuids.pop()!); },
    (w: typeof waves) => { w[0].waveId = 2; },
  ];
  for (const change of changes) {
    const dir = await mkdtemp(join(tmpdir(), 'campaign-invalid-'));
    try {
      const queue = { version: 1, campaignId: baseline.campaignId, baselineSha256: hash(baseline), waves: structuredClone(waves) };
      change(queue.waves);
      const event = { event: 'baseline-created', campaignId: baseline.campaignId, exportedAt: baseline.exportedAt,
        mode: baseline.provenance.mode, baselineSha256: queue.baselineSha256, queueSha256: hash(queue) };
      await writeFile(join(dir, 'baseline.json'), JSON.stringify(baseline));
      await writeFile(join(dir, 'queue.json'), JSON.stringify(queue));
      await writeFile(join(dir, 'journal.jsonl'), JSON.stringify(event) + '\n');
      await expect(initializeCampaign(dir, baseline.campaignId, async () => baseline)).rejects.toThrow();
    } finally { await rm(dir, { recursive: true, force: true }); }
  }
});

test('показывает мобильную подготовку и очистку отдельно от веб-проверки, включая сохранённую ведомость', async () => {
  const sourceUuid = 'b96ddfee-910c-4d91-bb51-53c256ff7071';
  for (const androidPreparation of [false, true]) {
    const dir = await mkdtemp(join(tmpdir(), 'campaign-resources-'));
    try {
      const initial = structuredClone(baseline);
      if (androidPreparation) {
        const manual = initial.tables.input.rows.find(row => row.id === sourceUuid)!;
        manual.data[column('Предусловие')] = 'На устройстве Android войти в аккаунт П2.';
      }
      await writeFile(join(dir, 'baseline.json'), JSON.stringify(initial));
      const opened = await initializeCampaign(dir, initial.campaignId, async () => { throw Error('повторный импорт'); });
      expect(opened.resources[sourceUuid]).toEqual({ execution: null, preparation: androidPreparation ? 'Android' : 'мобильный клиент',
        cleanup: 'мобильный клиент' });
      expect(opened.queue.waves.find(w => w.sourceUuids.includes(sourceUuid))?.waveId).toBe(11);
      expect(await readFile(join(dir, 'baseline.json'), 'utf8')).toBe(JSON.stringify(initial));
    } finally { await rm(dir, { recursive: true, force: true }); }
  }
});

test('не принимает 357 UUID в 37 волнах после разбиения первой десятки на 5 и 5', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'campaign-split-'));
  try {
    const groups = planWaves(baseline.sources).map(w => w.sourceUuids);
    groups.splice(1, 0, groups[0].splice(5));
    const waves = groups.map((sourceUuids, index) => ({ waveId: index + 1, sourceUuids }));
    const queue = { version: 1, campaignId: baseline.campaignId, baselineSha256: hash(baseline), waves };
    await writeFile(join(dir, 'baseline.json'), JSON.stringify(baseline));
    await writeFile(join(dir, 'queue.json'), JSON.stringify(queue));
    await expect(initializeCampaign(dir, baseline.campaignId, async () => baseline)).rejects.toThrow();
    for (const file of ['journal.jsonl', 'queue.original.json']) {
      await expect(readFile(join(dir, file))).rejects.toHaveProperty('code', 'ENOENT');
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});
