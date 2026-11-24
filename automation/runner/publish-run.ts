import { existsSync, readFileSync, readdirSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { redact, RUN_RUNS } from './env';
import { redactor } from './export-redaction';
import { isRowId, JuxtAccessDenied, juxtToken } from './juxt';
import { type Browser, journalUrl, type RunJuxt, type RunUpdate } from './juxt-run';
import { journalDocument } from './journal-document';
import { saveRunResult, type RunResult } from './run-result';
import { browserNames } from './selection';

export function savedRunDirectory(operationId: string): string {
  if (!isRowId(operationId)) throw Error('--resume-publication ожидает UUID операции.');
  const matches = readdirSync(RUN_RUNS, { withFileTypes: true }).filter(e => e.isDirectory() && e.name.endsWith('_' + operationId));
  if (matches.length !== 1) throw Error(`Не найден единственный локальный прогон ${operationId}.`);
  return join(RUN_RUNS, matches[0].name);
}

const complete = (status: string) => ['passed', 'failed', 'timedOut'].includes(status);
const labels = { passed: 'прошёл', failed: 'упал', timedOut: 'истекло время', interrupted: 'прерван',
  missing: 'нет результата', skipped: 'пропущен', blocked: 'заблокирован' };
const clean = (value: string) => redactor([juxtToken()])(redact(value)).replace(/[&<>\x60*_\[\]!]/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char] ?? '\\' + char);
const nameOf = (date: string) => new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow', dateStyle: 'short', timeStyle: 'short',
}).format(new Date(date)).replace(',', '');

export function journalBody(result: RunResult, images?: Map<string, string>): string {
  const entries = Object.entries(result.tests).flatMap(([id, projects]) =>
    Object.entries(projects).filter(([, test]) => !test.outsidePlan).map(([project, test]) => ({ id, project, test })));
  const passed = entries.filter(({ test }) => test.status === 'passed').length;
  const failed = entries.filter(({ test }) => ['failed', 'timedOut'].includes(test.status)).length;
  const lines = [`**Всего проверок с подготовкой:** ${entries.length} · **Прошли:** ${passed} · **Упали:** ${failed} · **Остальные:** ${entries.length - passed - failed}`,
    '', `Дата: ${nameOf(result.startedAt)} МСК · Браузеры: ${result.browsers.join(', ')} · Итог: ${{ passed: 'пройден', failed: 'с ошибками', incomplete: 'неполный' }[result.outcome]}.`];
  if (result.codeRevision) lines.push('', `Версия: [${result.codeRevision.slice(0, 7)}](https://github.com/tivan-test/R7-Autotests4.0/commit/${result.codeRevision}).`);
  lines.push('', '## Результаты', '');
  for (const { project, test } of entries) lines.push(`- ${clean(test.title)} · ${project} — ${labels[test.status]}${test.flaky ? ' после повтора' : ''}.`);
  for (const { id, project, test } of entries.filter(({ test }) => !test.passed || test.flaky)) {
    lines.push('', `### ${clean(test.title)} · ${project}`);
    if (test.reason) lines.push('', clean(test.reason));
    for (const attempt of test.attempts.filter(a => a.status !== 'passed')) {
      lines.push('', `**Попытка ${attempt.number}:** ${labels[attempt.status]}.`);
      if (attempt.step) lines.push('', `Шаг: ${clean(attempt.step)}`);
      if (attempt.expectation || test.expectation) lines.push('', `Ожидание: ${clean(attempt.expectation || test.expectation!)}`);
      if (attempt.error) lines.push('', clean(attempt.error.split(/\n\s*(?:Call log:|at )/)[0]).slice(0, 1200));
      for (const file of attempt.artifacts) {
        const image = images?.get(file);
        if (image) lines.push('', `![${clean(id)} · ${clean(project)} · попытка ${attempt.number}](${image})`);
      }
    }
    const local = test.shots.filter(file => !images?.has(file)).length;
    if (local) lines.push('', `Скриншоты в локальном HTML-отчёте: ${local}.`);
  }
  for (const diagnostic of result.diagnostics) lines.push('', 'Диагностика: ' + clean(diagnostic.split('\n')[0]).slice(0, 500));
  lines.push('', 'Operation ID: ' + result.operationId);
  return lines.join('\n');
}

function completedRows(result: RunResult): RunUpdate[] {
  const updates: RunUpdate[] = [];
  for (const [id, projects] of Object.entries(result.tests)) {
    const browsers: RunUpdate['browsers'] = {};
    let ended = -Infinity;
    let uuid: string | undefined;
    for (const [project, test] of Object.entries(projects)) {
      if (test.outsidePlan || !complete(test.status)) continue;
      const browser = project === 'setup' && id === result.setupId ? 'chromium' : project as Browser;
      const planned = project === 'setup' ? id === result.setupId : result.expected.some(p => p.id === id && p.project === project && p.file === test.file);
      const last = test.attempts.at(-1);
      if (!planned || !browserNames.includes(browser) || !last || last.status !== test.status || !isRowId(test.registryRowId) ||
          (uuid && test.registryRowId !== uuid)) throw Error(`Нельзя подтвердить попытку или UUID теста ${id}.`);
      uuid = test.registryRowId;
      browsers[browser] = test.status === 'passed';
      ended = Math.max(ended, Date.parse(last.startTime) + last.ms);
    }
    if (uuid) updates.push({ id, uuid, browsers, at: new Date(ended).toISOString() });
  }
  return updates;
}

// Use only the numbered copies made by saveAttachment. Juxt's image editor
// accepts individual images up to 10 MiB.
function reportImages(dir: string, result: RunResult): Map<string, string> {
  const images = new Map<string, string>();
  const root = realpathSync(dir);
  for (const projects of Object.values(result.tests)) for (const test of Object.values(projects)) {
    if (test.outsidePlan || (test.passed && !test.flaky)) continue;
    for (const attempt of test.attempts.filter(a => a.status !== 'passed')) for (const file of attempt.artifacts) {
      if (!/^attachments\/\d+-\d+-\d+\.png$/.test(file) || !test.shots.includes(file) || images.has(file)) continue;
      const path = join(root, file);
      try {
        if (realpathSync(path) !== path) continue;
        const info = statSync(path);
        if (!info.isFile() || info.size > 10 * 1024 * 1024) continue;
        const png = readFileSync(path);
        if (!png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) continue;
        images.set(file, 'data:image/png;base64,' + png.toString('base64'));
      } catch { /* Missing artifacts remain listed in the local report. */ }
    }
  }
  return images;
}

type Publisher = Pick<RunJuxt, 'checkRegistry' | 'findReport' | 'createReport' | 'completeReportImages' | 'record'>;

export async function publishSaved(dir: string, client: Publisher): Promise<{ url: string; confirmed: number; newer: string[] }> {
  const result: RunResult = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'));
  if (!isRowId(result.operationId) || !basename(dir).endsWith('_' + result.operationId)) throw Error('UUID прогона не совпадает с каталогом.');
  const name = nameOf(result.startedAt);
  let doc = await client.findReport(name, result.operationId);
  if (result.docId && doc !== result.docId) throw Error('Сохранённый документ Juxt не подтверждён.');
  if (!doc) {
    // The create RPC has no idempotency key. After a lost response only a read can establish whether it committed.
    const claim = join(dir, 'juxt-create.pending');
    if (existsSync(claim)) throw Error(`Создание журнала не подтверждено. Сверьте операцию ${result.operationId} в папке 3300.`);
    writeFileSync(claim, result.operationId, { flag: 'wx', mode: 0o600 });
    let created: number;
    try {
      created = await client.createReport(name, journalBody(result));
    } catch (error) {
      if (error instanceof JuxtAccessDenied) unlinkSync(claim);
      throw error;
    }
    doc = await client.findReport(name, result.operationId);
    if (doc !== created) throw Error('Созданный документ не подтверждён повторным чтением.');
  }
  result.docId = doc;
  result.journal = journalUrl(doc);
  result.published = false;
  saveRunResult(dir, result);
  const updates = completedRows(result);
  if (updates.length) await client.checkRegistry();
  const newer: string[] = [];
  for (const update of updates) {
    if (await client.record(update) === 'newer') newer.push(update.id);
  }
  const images = reportImages(dir, result);
  if (images.size) {
    const illustrated = journalBody(result, images);
    await client.completeReportImages(doc, result.operationId, journalBody(result), illustrated, journalDocument(illustrated));
  }
  result.published = true;
  saveRunResult(dir, result);
  return { url: result.journal, confirmed: updates.length - newer.length, newer };
}
