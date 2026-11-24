import { expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JuxtAccessDenied } from '../runner/juxt';
import { RunJuxt } from '../runner/juxt-run';
import { publishSaved } from '../runner/publish-run';
import { type RunResult } from '../runner/run-result';
import manifest from '../catalog/web-pc.json';

const operationId = '11694211-87a2-4ecb-8709-75e55d51e303';
const start = '2026-11-25T10:11:12.000Z';
const status = 'qa94f4huiq8mw9toztj', at = 'bs7lyrjmz0mmw9tpbvj', chrome = 'h9fp9cgh4vemwic8ta0', idField = 'fy4l1j3kzmmw9tn5l8';
type Args = Record<string, unknown>;
class Fixture extends RunJuxt {
  docs: { id: number; name: string; type: string; parentId: number; markdown: string }[] = [];
  table = manifest.tests.map(t => ({ id: t.registryRowId, data: { [idField]: t.id } as Args }));
  writes: string[] = [];
  failAt = '';
  loseCreateReply = false;
  denyCreation = false;
  constructor() { super('fixture'); }
  protected async requestTool<T>(tool: string, args: Args): Promise<T> {
    if (tool === 'doc_tree') {
      expect(args.rootDocumentId).toBe(3300);
      return { nodes: this.docs } as T;
    }
    if (tool === 'doc_upsert') {
      expect(args.parentId).toBe(3300);
      if (this.denyCreation) throw new JuxtAccessDenied('no access');
      this.docs.push({ id: 11, name: String(args.name), parentId: 3300, type: 'document', markdown: String(args.body) });
      if (this.loseCreateReply) throw Error('lost response');
      return { documentId: 11 } as T;
    }
    if (tool === 'doc_get_content') return this.docs.find(d => d.id === args.documentId) as T;
    expect(args.documentId).toBe(3282);
    if (tool === 'datatable_get_schema') {
      const columns = [[idField, 'ID', 'text'], [status, 'Фактический прогон', 'select'], [at, 'Последняя проверка', 'datetime'],
        [chrome, 'Chrome', 'boolean'], ['l80kuax8h4nmwic99l4', 'Firefox', 'boolean'], ['zbh9mbaoyskmwic9xhn', 'Safari', 'boolean'],
        ['or803vmrspmwic9023', 'Edge', 'boolean']].map(([id, name, type]) => ({ id, name, type }));
      return { columns } as T;
    }
    if (tool === 'datatable_get_rows') return { rows: this.table } as T;
    expect(tool).toBe('datatable_update_row');
    const row = this.table.find(r => r.id === args.rowId)!;
    if (row.data[idField] === this.failAt) throw Error('write unavailable');
    expect(this.docs).toHaveLength(1);
    expect(Object.keys(args.data as Args).sort()).toEqual([at, chrome, status].sort());
    Object.assign(row.data, args.data);
    this.writes.push(String(row.data[idField]));
    return { ok: true } as T;
  }
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'r7-publication-'));
  const dir = join(root, 'run_' + operationId);
  mkdirSync(dir);
  const result: RunResult = {
    operationId, finished: true, codeRevision: null, docId: 0, journal: '', published: false, startedAt: start,
    finishedAt: start, stand: null, setupId: 'SM-0000', browsers: ['chromium'], expectedProductIds: [], expected: [],
    executedProductIds: [], exitCode: 1, playwrightExitCode: 1, signal: null, outcome: 'failed', diagnostics: [],
    registry: { uncheckedIds: [] }, tests: {}, unmatchedTests: [],
  };
  for (const [i, item] of manifest.tests.slice(0, 4).entries()) {
    const state = (['passed', 'passed', 'failed', 'blocked'] as const)[i];
    const project = i ? 'chromium' : 'setup';
    const file = item.file.replace('tests/web-pc/', '');
    if (i) {
      result.expectedProductIds.push(item.id); result.expected.push({ id: item.id, project, file });
      if (state !== 'blocked') result.executedProductIds.push(item.id);
    }
    result.tests[item.id] = { [project]: { role: i ? 'product' : 'setup', file, title: item.id + ' Fixture', status: state,
      passed: state === 'passed', flaky: false, retryCount: 0, ms: 125, step: '', error: '', shots: [], registryRowId: item.registryRowId,
      attempts: state === 'blocked' ? [] : [{ number: 1, startTime: start, ms: 125, status: state, step: '1. Проверить кнопку',
        error: state === 'failed' ? 'Expected: visible\nReceived: hidden' : '', cleanupErrors: [], artifacts: [] }] } };
  }
  writeFileSync(join(dir, 'result.json'), JSON.stringify(result));
  const read = () => JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'));
  return { dir, client: new Fixture(), read, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test('report precedes registry writes; resume confirms rather than repeating a successful operation', async () => {
  const f = fixture();
  try {
    f.client.failAt = 'SM-0002';
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('write unavailable');
    expect(f.read()).toMatchObject({ docId: 11, published: false });
    expect(f.client.writes).toEqual(['SM-0000', 'SM-0001']);
    f.client.failAt = '';
    await publishSaved(f.dir, f.client);
    await publishSaved(f.dir, f.client);
    expect(f.read().published).toBe(true);
    expect(f.client.docs).toHaveLength(1);
    expect(f.client.docs[0].markdown).toContain('Received: hidden');
    expect(f.client.writes).toEqual(['SM-0000', 'SM-0001', 'SM-0002']);
    expect(f.client.table[2].data).toMatchObject({ [status]: 'Упал', [chrome]: false, [at]: '2026-11-25T10:11:12.125Z' });
    expect(f.client.table[3].data[at]).toBeUndefined();
    expect(f.client.table[4].data[at]).toBeUndefined();
  } finally { f.cleanup(); }
});

test('lost create response is reconciled, and older attempts preserve newer registry results', async () => {
  const f = fixture();
  try {
    f.client.loseCreateReply = true;
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('lost response');
    f.client.table[1].data[at] = '2026-11-26T10:00:00Z';
    const restored = await publishSaved(f.dir, f.client);
    expect(restored.newer).toEqual(['SM-0001']);
    expect(f.client.docs).toHaveLength(1);
    expect(f.client.writes).toEqual(['SM-0000', 'SM-0002']);
  } finally { f.cleanup(); }
});

test('a changed UUID cannot receive the result of a different test', async () => {
  const f = fixture();
  try {
    f.client.table[0].id = operationId;
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('UUID');
    expect(f.client.writes).toEqual([]);
    expect(f.read().published).toBe(false);
  } finally { f.cleanup(); }
});

test('a refused creation can be retried after permissions are restored', async () => {
  const f = fixture();
  try {
    f.client.denyCreation = true;
    await expect(publishSaved(f.dir, f.client)).rejects.toThrow('no access');
    expect(f.client.docs).toHaveLength(0);
    f.client.denyCreation = false;
    await publishSaved(f.dir, f.client);
    expect(f.client.docs).toHaveLength(1);
    expect(f.read().published).toBe(true);
  } finally { f.cleanup(); }
});
