import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { redact, RUN_RUNS } from './env';
import { redactor } from './export-redaction';
import { isRowId, JuxtAccessDenied, juxtToken } from './juxt';
import { type Browser, CurrentRowDeferred, journalUrl, type RunJuxt, type RunUpdate } from './juxt-run';
import { journalDocument, initialDiffReadback } from './journal-document';
import { writeAtomic, type RunResult } from './run-result';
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
const clean = (value: string) => redactor([juxtToken()])(redact(value)).replace(/[\\&<>\x60*_\[\]!]/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char] ?? '\\' + char);
const nameOf = (date: string) => new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow', dateStyle: 'short', timeStyle: 'short',
}).format(new Date(date)).replace(',', '');

export function journalBody(result: RunResult, images?: Map<string, string>, legacy = false, importedDiff = false, omitCleanup = false, repeatImages = false): string {
  const entries = Object.entries(result.tests).flatMap(([id, projects]) =>
    Object.entries(projects).filter(([, test]) => !test.outsidePlan).map(([project, test]) => ({ id, project, test })));
  const passed = entries.filter(({ test }) => test.status === 'passed').length;
  const failed = entries.filter(({ test }) => ['failed', 'timedOut'].includes(test.status)).length;
  const lines = [`**Всего проверок с подготовкой:** ${entries.length} · **Прошли:** ${passed} · **Упали:** ${failed} · **Остальные:** ${entries.length - passed - failed}`,
    '', `Дата: ${nameOf(result.startedAt)} МСК · Браузеры: ${result.browsers.join(', ')} · Итог: ${{ passed: 'пройден', failed: 'с ошибками', incomplete: 'неполный' }[result.outcome]}.`];
  // Keep every attachment in result.json; collapse only byte-identical report images.
  // A reference remains in each original attempt so repeated evidence is not lost.
  const shown = new Map<string, { number: number; label: string }>();
  const appendImage = (image: string, label: string) => {
    if (repeatImages) { lines.push('', `![${label}](${image})`); return; }
    const previous = shown.get(image);
    if (previous) {
      lines.push('', `Повтор снимка №${previous.number} (${previous.label}): байты PNG совпадают.`);
      return;
    }
    const number = shown.size + 1;
    shown.set(image, { number, label });
    lines.push('', `Снимок №${number}: ${label}.`, '', `![${label}](${image})`);
  };
  if (!legacy) {
    lines.push('', 'Запрошенные ID: ' + (result.expectedProductIds.join(', ') || 'нет') + '.',
      'Исполненные ID: ' + (result.executedProductIds.join(', ') || 'нет') + '.',
      'Подготовка: ' + clean(result.setupId) + ' учитывается отдельно.',
      'Начало: ' + clean(result.startedAt) + '. Окончание: ' + clean(result.finishedAt) + '.',
      'Контур: ' + clean(result.stand ?? 'не определён') + '.');
    for (const browser of browserNames.filter(browser => !result.browsers.includes(browser)))
      lines.push(browser + ' — не запускался.');
  }
  if (result.codeRevision) lines.push('', `Версия: [${result.codeRevision.slice(0, 7)}](https://github.com/tivan-test/R7-Autotests4.0/commit/${result.codeRevision}).`);
  lines.push('', '## Результаты', '');
  for (const { id, project, test } of entries) lines.push(`- ${clean(test.title)} · ${project} — ${labels[test.status]}${!legacy && test.role === 'product' && !result.executedProductIds.includes(id) ? ', не запускался' : ''}${test.flaky ? ' после повтора' : ''}.`);
  for (const { id, project, test } of entries.filter(({ test }) => !test.passed || test.flaky)) {
    lines.push('', `### ${clean(test.title)} · ${project}`);
    if (test.reason) lines.push('', clean(test.reason));
    for (const attempt of test.attempts.filter(a => a.status !== 'passed')) {
      lines.push('', `**Попытка ${attempt.number}:** ${labels[attempt.status]}.`);
      if (attempt.step) lines.push('', `Шаг: ${clean(attempt.step)}`);
      if (attempt.expectation || test.expectation) lines.push('', `Ожидание: ${clean(attempt.expectation || test.expectation!)}`);
      if (attempt.error) {
        let message=clean(attempt.error.split(/\n\s*(?:Call log:|at )/)[0]).slice(0,1200);
        if (!importedDiff && /^- Expected {1,}- \d+\n\+ Received {1,}\+ \d+$/m.test(message))
          message=message.replace(/^([+-])(?=\s|$)/gm,'\\$1');
        lines.push('',message);
      }
      if (!omitCleanup) for (const error of attempt.cleanupErrors ?? []) lines.push('', 'Ошибка очистки: ' + clean(error));
      for (const file of attempt.artifacts) {
        const image = images?.get(file);
        if (image) appendImage(image, `${clean(id)} · ${clean(project)} · попытка ${attempt.number}`);
      }
    }
    const local = test.shots.filter(file => !images?.has(file)).length;
    if (local) lines.push('', `Скриншоты в локальном HTML-отчёте: ${local}.`);
  }
  for (const prep of result.preparation ?? []) {
    lines.push('', `### Подготовка ${clean(prep.role)}`, '', `Шаг: ${clean(prep.step)}`, '', clean(prep.message));
    if (prep.readyAfter) lines.push('', 'Готовность ресурса не ранее: ' + clean(prep.readyAfter));
    const image = prep.screenshot && images?.get(prep.screenshot);
    if (image) appendImage(image, `Подготовка ${clean(prep.role)}`);
    else if (prep.screenshot) lines.push('', 'Скриншот подготовки сохранён в локальном отчёте.');
  }
  for (const diagnostic of result.diagnostics) lines.push('', 'Диагностика: ' + clean(diagnostic.split('\n')[0]).slice(0, 500));
  lines.push('', 'Operation ID: ' + result.operationId);
  return lines.join('\n');
}

export function completedRows(result: RunResult): RunUpdate[] {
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
  const selected = new Set<string>();
  for (const projects of Object.values(result.tests)) for (const test of Object.values(projects)) {
    if (test.outsidePlan || (test.passed && !test.flaky)) continue;
    for (const attempt of test.attempts.filter(a => a.status !== 'passed')) for (const file of attempt.artifacts) {
      if (!/^attachments\/\d+-\d+-\d+\.png$/.test(file) || !test.shots.includes(file) || images.has(file)) continue;
      selected.add(file);
    }
  }
  for (const prep of result.preparation ?? []) {
    if (prep.screenshot && /^attachments\/preparation-\d+\.png$/.test(prep.screenshot)) selected.add(prep.screenshot);
  }
  for (const file of selected) {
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
  return images;
}

export function expectedReportBodies(dir: string, result: RunResult, complete = false) {
  const images=reportImages(dir,result);
  const plain=journalBody(result);
  const illustrated=journalBody(result,images);
  // Read-only campaign audits must still recognize complete historical journals.
  return complete ? [...new Set([illustrated, journalBody(result, images, false, false, false, true)])]
    : [...new Set([plain,illustrated,...imageCompatibilityBodies(result,images)])];
}

function imageCompatibilityBodies(result: RunResult, images: Map<string, string>): string[] {
  // Upgrade only an exact replay of our old report; never accept arbitrary edits.
  return [...(images.size ? [journalBody(result, images, false, false, false, true)] : []), ...cleanupCompatibilityBodies(result, images)];
}

function cleanupCompatibilityBodies(result: RunResult, images: Map<string, string>): string[] {
  if (!Object.values(result.tests).some(projects => Object.values(projects).some(test =>
    test.attempts.some(attempt => attempt.cleanupErrors?.length)))) return [];
  return [journalBody(result, undefined, false, false, true), journalBody(result, images, false, false, true),
    journalBody(result, images, false, false, true, true),
    journalBody(result, undefined, true, false, true)];
}
type Publisher = Pick<RunJuxt, 'checkRegistry' | 'findReport' | 'createReport' | 'completeReportImages' | 'record'>;

export function artifactHashes(dir: string) {
  const digest=(name: string)=>createHash('sha256').update(readFileSync(join(dir,name))).digest('hex');
  return { resultSha256:digest('result.json'), reportSha256:digest('report.md') };
}
type Publication = Pick<RunResult,'operationId'|'docId'|'journal'|'published'> & ReturnType<typeof artifactHashes> & {
  confirmedIds?: string[]; newer?: string[]; superseded?: string[]; deferred?: Record<string,string>;
};
export function readPublication(dir: string, result: RunResult): Publication {
  const path=join(dir,'publication.json');
  const hashes=artifactHashes(dir);
  if (!existsSync(path)) return {operationId:result.operationId,docId:result.docId,journal:result.journal,published:result.published,...hashes};
  const state: Publication=JSON.parse(readFileSync(path,'utf8'));
  if (state.operationId!==result.operationId || state.resultSha256!==hashes.resultSha256 || state.reportSha256!==hashes.reportSha256 ||
      !Number.isSafeInteger(state.docId) || state.docId<=0 || state.journal!==journalUrl(state.docId) || typeof state.published!=='boolean')
    throw Error('Нарушена привязка publication.json к исходным файлам Runner.');
  return state;
}

export function readPublishableResult(dir: string): RunResult {
  const result: RunResult = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'));
  if (!isRowId(result.operationId) || !basename(dir).endsWith('_' + result.operationId)) throw Error('UUID прогона не совпадает с каталогом.');
  if (result.experimental === true) throw Error('Экспериментальный прогон Яндекс Браузера нельзя опубликовать в Juxt.');
  return result;
}

export async function publishSaved(dir: string, client: Publisher, guard?: (id: string) => Promise<void>) {
  const result = readPublishableResult(dir);
  const publication=readPublication(dir,result);
  const savePublication=(docId: number, published: boolean)=>{

    const hashes=artifactHashes(dir);
    if (hashes.resultSha256!==publication.resultSha256 || hashes.reportSha256!==publication.reportSha256)
      throw Error('Исходные файлы Runner изменились во время публикации.');
    Object.assign(publication,{docId,journal:journalUrl(docId),published});
    writeAtomic(join(dir,'publication.json'),JSON.stringify(publication,null,2)+'\n');
  };
  const name = nameOf(result.startedAt);
  const bodies=guard ? expectedReportBodies(dir,result) : undefined;
  const importedSources = [journalBody(result,undefined,false,true)];
  if (cleanupCompatibilityBodies(result,new Map()).length) {
    importedSources.push(journalBody(result,undefined,false,true,true), journalBody(result,undefined,true,true,true));
  }
  const initialImported = importedSources.flatMap(source => {
    const imported = initialDiffReadback(source);
    return imported ? [imported] : [];
  });
  let doc = await client.findReport(name, result.operationId,bodies,initialImported);
  if (publication.docId && doc !== publication.docId) throw Error('Сохранённый документ Juxt не подтверждён.');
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
    doc = await client.findReport(name, result.operationId,bodies,initialImported);
    if (doc !== created) throw Error('Созданный документ не подтверждён повторным чтением.');
  }
  if (!publication.published) savePublication(doc,false);
  const updates = completedRows(result);
  if (updates.length) await client.checkRegistry();
  const newer: string[] = [];
  const confirmedIds:string[]=[], superseded:string[]=[];
  const deferred:Record<string,string>={};
  for (const update of updates) {
    try {
      await guard?.(update.id);
      const outcome=await client.record(update,guard ? ()=>guard(update.id) : undefined);
      (outcome==='newer' ? newer : confirmedIds).push(update.id);
    } catch(error) {
      if (!guard || !(error instanceof CurrentRowDeferred)) throw error;
      if (error.superseded) superseded.push(update.id);
      else deferred[update.id]=error.message;
    }
  }
  const images = reportImages(dir, result);
  const compatibility = imageCompatibilityBodies(result, images);
  if (images.size || compatibility.length) {
    const illustrated = journalBody(result, images);
    await client.completeReportImages(doc, result.operationId, journalBody(result), illustrated, journalDocument(illustrated), journalBody(result, undefined, true),initialImported,compatibility);
  }
  if (guard) {
    if (await client.findReport(name,result.operationId,[journalBody(result,images)])!==doc) throw Error('Журнал Runner не подтверждён при сверке.');
  }
  Object.assign(publication,{confirmedIds,newer,superseded,deferred});
  savePublication(doc,Object.keys(deferred).length===0);
  return {url:publication.journal,confirmed:confirmedIds.length,confirmedIds,newer,superseded,deferred};
}
