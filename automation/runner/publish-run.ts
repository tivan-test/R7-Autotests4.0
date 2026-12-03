import { verifiedSourceSha256 } from './attempt-source-evidence';
import { createHash } from 'node:crypto';
import { closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readFileSync, readdirSync, realpathSync, statSync,
  unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { sourceUuidFromSpec, validateCatalog } from '../catalog/entries';
import { readVerifiedPair, SNAPSHOT_ROOT } from './backup';
import { phaseCodeRevision } from './browser-evidence';
import { compatibleYandexTuple, parseYandexCompatibility, sameYandexTuple } from './browser-environment';
import type { BrowserId } from './browsers';
import { readDockerExecution } from './docker-execution';
import { redact, ROOT, RUN_RUNS } from './env';
import { redactor } from './export-redaction';
import { isRowId, JuxtAccessDenied, juxtToken } from './juxt';
import { type HistoricalBrowser, journalUrl, type RunJuxt, type HistoricalRunUpdate, registryBrowserColumn,
  registryIdField, registryStatusField, registryTimeField, registryValue, validArchivedRegistrySchema, validRegistrySchema, matchesRegistryValues,
  type RegistryRow, type RegistrySchema, type RegistryValues } from './juxt-run';
import { journalDocument, initialDiffReadback } from './journal-document';
import { writeAtomic, type Attempt, type RunResult } from './run-result';
import { runReportName } from './report-name';
import { acquireRunLock } from './run-lock';
import { browserNames, isSetupProjectName } from './selection';
import { engineColumns, engineSelectionLabel } from './engine-targets';
import { attemptFactLabel, browserCheckbox, isVersion2, isVersion2Attempt, isVersion2Pair, pairFactLabel, pairSummary, readSavedResult,
  type BrowserResultV2, type PairOutcome, type RunResultV2 } from './saved-run-result';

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

function numberedAttemptPng(file: string, attempt: Attempt, modern: boolean) {
  const attachment = /^(?:phases\/([^/]+)\/)?attachments\/\d+-(\d+)-\d+\.png$/.exec(file);
  if (!attachment) return false;
  const [, phase, number] = attachment;
  if (!modern) return phase === undefined;
  return isVersion2Attempt(attempt) && Number(number) === attempt.number &&
    (phase === undefined || phase === attempt.phase && (isSetupProjectName(phase) || /^products-\d{4,}$/.test(phase)));
}

export function journalBody(result: RunResult, images?: Map<string, string>, legacy = false, importedDiff = false, omitCleanup = false, repeatImages = false): string {
  const v2 = isVersion2(result) ? result : undefined;
  const entries = [...Object.entries((v2 ?? result).tests).flatMap(([id, projects]) =>
    Object.entries(projects).filter(([, test]) => v2 || !test.outsidePlan).map(([project, test]) => ({ id, project, test }))),
    ...(v2 ? v2.unmatchedTests.map(row => ({ ...row, id: row.id ?? 'ID неизвестен' })) : [])];
  const passed = entries.filter(({ test }) => test.status === 'passed').length;
  const failed = entries.filter(({ test }) => ['failed', 'timedOut'].includes(test.status)).length;
  const lines = [...(v2 ? pairSummary(v2).map(summary => `**${summary}**`)
    : [`**Всего проверок с подготовкой:** ${entries.length} · **Прошли:** ${passed} · **Упали:** ${failed} · **Остальные:** ${entries.length - passed - failed}`]),
    '', `Дата: ${nameOf(result.startedAt)} МСК · ${v2?.engineTargets ? '' : `Браузеры: ${result.browsers.join(', ')} · `}Итог: ${{ passed: 'пройден', failed: 'с ошибками', incomplete: 'неполный' }[result.outcome]}.`];
  if (v2?.engineTargets) lines.push('', engineSelectionLabel(v2.engineTargets));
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
    for (const browser of v2 ? [] : browserNames.filter(browser => !result.browsers.includes(browser)))
      lines.push(browser + ' — не запускался.');
  }
  if (v2) {
    lines.push(`Код выхода Playwright — ${v2.playwrightExitCode ?? 'недоступен'}. Сигнал — ${clean(v2.signal ?? 'нет')}.`);
    for (const [label, pairs] of [['План продукта', v2.expected], ['План подготовки', v2.expectedSetup]] as const) {
      lines.push('', `## ${label}`, '', ...(pairs.length
        ? pairs.map(pair => `- ${clean(pair.id)} · ${clean(pair.project)} · ${clean(pair.file)}`)
        : ['Пары отсутствуют.']));
    }
  }
  if (result.codeRevision) lines.push('', `${v2 ? 'Кандидат редакции' : 'Версия'}: [${result.codeRevision.slice(0, 7)}](https://github.com/tivan-test/R7-Autotests4.0/commit/${result.codeRevision}).`);
  lines.push('', '## Результаты', '');
  for (const { id, project, test } of entries) {
    if (v2 && isVersion2Pair(test)) lines.push(`- ${clean(id)} · ${clean(test.title)} · ${clean(project)} — ${clean(pairFactLabel(test))}`);
    else lines.push(`- ${clean(test.title)} · ${project} — ${labels[test.status]}${!legacy && test.role === 'product' && !result.executedProductIds.includes(id) ? ', не запускался' : ''}${test.flaky ? ' после повтора' : ''}.`);
  }
  for (const { id, project, test } of entries.filter(({ test }) => v2 || !test.passed || test.flaky)) {
    lines.push('', `### ${clean(test.title)} · ${v2 ? clean(project) : project}`);
    if (test.reason) lines.push('', clean(test.reason));
    let local = v2 ? 0 : test.shots.filter(file => !images?.has(file)).length;
    for (const attempt of test.attempts.filter(a => v2 || a.status !== 'passed')) {
      lines.push('', `**Попытка ${attempt.number}:** ${labels[attempt.status]}.`);
      if (v2 && isVersion2Attempt(attempt)) {
        lines.push('', clean(attemptFactLabel(attempt, !!v2.engineTargets)));
        const fact = attempt.evidence;
        if (fact && !v2.engineTargets) lines.push('', `SHA-256 сценария — ${verifiedSourceSha256(fact.source) ?? 'не подтверждён'}. Редакция — ${fact.revision.confirmed ?? 'не подтверждена'}.`);
      }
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
        const image = v2 && (test.outsidePlan || attempt.status === 'passed' || !test.shots.includes(file) ||
          !numberedAttemptPng(file, attempt, true)) ? undefined : images?.get(file);
        if (image) appendImage(image, `${clean(id)} · ${clean(project)} · попытка ${attempt.number}`);
        else if (v2 && test.shots.includes(file)) local++;
      }
    }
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

export function historicalCompletedRows(result: RunResult): HistoricalRunUpdate[] {
  if (isVersion2(result)) return [];
  const updates: HistoricalRunUpdate[] = [];
  for (const [id, projects] of Object.entries(result.tests)) {
    const browsers: HistoricalRunUpdate['browsers'] = {};
    let ended = -Infinity;
    let uuid: string | undefined;
    for (const [project, test] of Object.entries(projects)) {
      if (test.outsidePlan || !complete(test.status)) continue;
      const browser = project === 'setup' && id === result.setupId ? 'chromium' : project as HistoricalBrowser;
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
  const modern = isVersion2(result);
  for (const projects of Object.values(result.tests)) for (const test of Object.values(projects)) {
    if (test.outsidePlan || (test.passed && !test.flaky)) continue;
    for (const attempt of test.attempts.filter(a => a.status !== 'passed')) for (const file of attempt.artifacts) {
      if (test.shots.includes(file) && numberedAttemptPng(file, attempt, modern)) selected.add(file);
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
  return reportBodies(result, reportImages(dir, result), complete);
}

function reportBodies(result: RunResult, images: Map<string, string>, complete: boolean) {
  const plain=journalBody(result);
  const illustrated=journalBody(result,images);
  if (isVersion2(result)) return [...new Set(complete ? [illustrated] : [plain, illustrated])];
  // Read-only campaign audits must still recognize complete historical journals.
  const oldText = journalBody(result, undefined, true);
  const bodies = complete ? [illustrated, journalBody(result, images, false, false, false, true), ...(!images.size ? [oldText] : [])]
    : [plain, illustrated, oldText, ...imageCompatibilityBodies(result, images)];
  return [...new Set([...bodies, ...bodies.map(historicalJournal)])];
}

function historicalJournal(body: string) {
  return '**Исторический журнал. Применимость результатов к текущему реестру не подтверждена.**\n\n' + body;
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
function legacyImportedBodies(result: RunResult, allowMissingCleanup = false) {
  const sources = [journalBody(result, undefined, false, true)];
  if (allowMissingCleanup) sources.push(journalBody(result, undefined, false, true, true), journalBody(result, undefined, true, true, true));
  return [...sources, ...sources.map(historicalJournal)].flatMap(source => {
    const body = initialDiffReadback(source);
    return body ? [body] : [];
  });
}
export function findCompletedRunReport(client: Pick<RunJuxt, 'findReport'>, dir: string, result: RunResult) {
  const images = reportImages(dir, result);
  // The historical importer already decoded the text. Compare its output separately.
  const imported = !isVersion2(result) && !images.size && !cleanupCompatibilityBodies(result, images).length
    ? legacyImportedBodies(result) : undefined;
  return client.findReport(runReportName(result.startedAt, result.finishedAt), result.operationId,
    reportBodies(result, images, true), imported, nameOf(result.startedAt));
}
type PublicationReader = Pick<RunJuxt, 'findReport' | 'checkRegistry' | 'inspectResult'>;
type Publisher = Pick<RunJuxt, 'findReport' | 'createReport' | 'completeReportImages'> &
  Partial<Pick<RunJuxt, 'checkRegistry' | 'inspectResult' | 'record'>>;

export function artifactHashes(dir: string) {
  const digest=(name: string)=>createHash('sha256').update(readArtifact(dir,name)).digest('hex');
  return { resultSha256:digest('result.json'), reportSha256:digest('report.md') };
}
function readArtifact(dir: string, name: string) {
  const path = join(realpathSync(dir), name);
  const file = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (!fstatSync(file).isFile()) throw Error(`Ожидался исходный файл Runner ${name}.`);
    return readFileSync(file);
  } finally { closeSync(file); }
}
type Publication = Pick<RunResult,'operationId'|'docId'|'journal'|'published'> & ReturnType<typeof artifactHashes> & {
  schemaVersion?: 2;
  confirmedIds?: string[]; newer?: string[]; superseded?: string[]; deferred?: Record<string,string>; historicalJournal?: true;
  pairs?: PairReceipt[];
  columns?: RegistrySchema;
  writes?: RowIntent[];
};

type PairFact = {
  operationId: string; id: string; browser: BrowserId; file: string; role: 'setup' | 'product'; outcome: PairOutcome;
  uuid?: string; endedAt?: string; value?: boolean; sourceSha256?: string; revision?: string;
};
export type PublicationPairKey = { id: string; uuid: string; browser: BrowserId };
export type RelatedRegistryChange = { before: RegistryRow; after: RegistryRow };
type PairReceipt = PairFact & {
  columnId?: string; state: 'confirmed' | 'newer' | 'deferred' | 'conflict'; reason: string;
};
type RowIntent = {
  before: RegistryRow; after: RegistryValues; confirmed: boolean; confirmedUpdatedAt?: string;
};
type CurrentPublication = Publication & { schemaVersion: 2; pairs: PairReceipt[]; writes: RowIntent[] };

function pairFact(result: RunResultV2, id: string, pair: BrowserResultV2, browser: BrowserId) {
  const { outcome, evidenceApplicable, endedAt, reason } = pair.classification;
  const evidence = pair.attempts.at(-1)?.evidence;
  const value = browserCheckbox(outcome, evidenceApplicable);
  const sourceSha256 = verifiedSourceSha256(evidence?.source);
  const fact: PairFact = { operationId: result.operationId, id, browser, file: pair.file, role: pair.role, outcome,
    ...(pair.registryRowId && { uuid: pair.registryRowId }), ...(endedAt && { endedAt }),
    ...(value !== undefined && { value }),
    ...(sourceSha256 && { sourceSha256 }),
    ...(evidence?.revision.confirmed && { revision: evidence.revision.confirmed }) };
  return { fact, pair, reason: reason ?? (value === undefined ? `Исход ${outcome} не обновляет реестр.` : '') };
}

function plannedPairs(result: RunResultV2) {
  const plan = result.expectedProductIds.length ? result.expected : result.expectedSetup;
  return plan.flatMap(({ id, project }) => {
    const pair = result.tests[id][project];
    const browsers = result.engineTargets ? engineColumns(result.engineTargets, pair.requestedBrowser!) : [pair.requestedBrowser!];
    return browsers.map(browser => pairFact(result, id, pair, browser));
  });
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const pairStates = ['confirmed', 'newer', 'deferred', 'conflict'];
const shared = [registryTimeField, registryStatusField];
function validIntent(intent: RowIntent, columns: RegistrySchema, pairs: readonly PairReceipt[]) {
  if (!isObject(intent) || !isObject(intent.before) || !isObject(intent.before.values) || !isObject(intent.after) ||
      typeof intent.confirmed !== 'boolean' || !intent.confirmed && intent.confirmedUpdatedAt !== undefined ||
      !isRowId(intent.before.uuid) || typeof intent.before.id !== 'string' ||
      [intent.before.updatedAt, intent.confirmedUpdatedAt].some(value => value !== undefined &&
        (typeof value !== 'string' || !Number.isFinite(Date.parse(value))))) return false;
  const all = [...Object.values(columns), ...shared];
  if (Object.keys(intent.before.values).length !== all.length || !all.every(key => Object.hasOwn(intent.before.values, key)) ||
      Object.keys(intent.after).some(key => !all.includes(key)) ||
      Object.hasOwn(intent.after, registryTimeField) !== Object.hasOwn(intent.after, registryStatusField)) return false;
  const targets = pairs.filter(pair => pair.id === intent.before.id && pair.uuid === intent.before.uuid &&
    pair.columnId && Object.hasOwn(intent.after, pair.columnId) && pair.value !== undefined && intent.after[pair.columnId] === pair.value);
  if (!targets.length || Object.keys(intent.after).filter(key => !shared.includes(key)).length !== targets.length ||
      matchesRegistryValues(intent.before, intent.after)) return false;
  const newest = newestFacts(targets);
  if (Object.hasOwn(intent.after, registryTimeField) && (!newest || newest.values.size !== 1 ||
      typeof intent.before.values[registryTimeField] === 'string' &&
      Date.parse(intent.before.values[registryTimeField] as string) >= newest.time ||
      intent.after[registryTimeField] !== newest.when || intent.after[registryStatusField] !== (newest.values.has(true) ? 'Работает' : 'Упал'))) return false;
  try {
    return [intent.before.values, intent.after].every(values => Object.entries(values)
      .every(([key, value]) => registryValue(key, value) === value));
  } catch { return false; }
}

function receiptColumn(result: RunResultV2, columns: RegistrySchema | undefined, browser: BrowserId) {
  if (browser === 'webkit' && !result.engineTargets && columns?.chromium === undefined) return;
  return columns?.[browser];
}

function validCurrentReceipt(state: Publication, result: RunResultV2): state is CurrentPublication {
  if (!Array.isArray(state.pairs) || !Array.isArray(state.writes) ||
      Object.keys(state).some(key => !['schemaVersion','operationId','docId','journal','published','resultSha256',
        'reportSha256','pairs','columns','writes'].includes(key)) ||
      state.columns !== undefined && !validRegistrySchema(state.columns) &&
        (result.engineTargets || !validArchivedRegistrySchema(state.columns))) return false;
  const expected = plannedPairs(result);
  if (state.pairs.length !== expected.length || !state.pairs.every((item, index) => {
    if (!isObject(item)) return false;
    const { state: status, reason, columnId, ...fact } = item;
    return pairStates.includes(status) && typeof reason === 'string' && reason.length > 0 &&
      ((status !== 'newer' && status !== 'confirmed') || item.value !== undefined && item.uuid && item.endedAt &&
        item.sourceSha256 && item.revision && columnId) &&
      columnId === receiptColumn(result, state.columns, item.browser) && isDeepStrictEqual(fact, expected[index].fact);
  })) return false;
  const targets = new Set<string>();
  const pendingRows = new Set<string>();
  return state.writes.every(intent => {
    if (!state.columns || !validIntent(intent, state.columns, state.pairs!) || pendingRows.has(intent.before.uuid)) return false;
    if (!intent.confirmed) pendingRows.add(intent.before.uuid);
    for (const pair of state.pairs!.filter(pair => intentHasPair(intent, pair))) {
      const key = pair.id + ':' + pair.browser;
      if (targets.has(key)) return false;
      targets.add(key);
    }
    return true;
  }) &&
    state.pairs.every(pair => pair.state !== 'confirmed' || state.writes!.some(intent => intent.confirmed && intentHasPair(intent, pair)));
}
export function readPublication(dir: string, result: RunResult, expectedResultHash?: string): Publication {
  const hashes=artifactHashes(dir);
  if (expectedResultHash && hashes.resultSha256 !== expectedResultHash)
    throw Error('Исходные файлы Runner изменились во время проверки.');
  return readReceipt(dir, result, hashes);
}

function verifyEnginePlan(dir: string, result: RunResultV2): void {
  if (!result.engineTargets && !existsSync(join(dir, 'plan.json'))) return;
  let stored: Buffer;
  let plan: unknown;
  try {
    stored = readArtifact(dir, 'plan.json');
    plan = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(stored));
  } catch {
    if (!result.engineTargets) return; // Old results did not bind the auxiliary plan.
    throw Error('Не удалось прочитать plan.json с выбранными целями реестра.');
  }
  if (!result.engineTargets) {
    if (isObject(plan) && Object.hasOwn(plan, 'engineTargets'))
      throw Error('В результате отсутствуют цели реестра из plan.json Runner.');
    return;
  }
  if (createHash('sha256').update(stored).digest('hex') !== result.enginePlanSha256)
    throw Error('Изменились байты plan.json с выбранными целями реестра.');
  if (!isObject(plan) || plan.operationId !== result.operationId || plan.startedAt !== result.startedAt ||
      plan.codeRevision !== result.codeRevision || plan.setupId !== result.setupId ||
      !result.expectedSetup.every(pair => pair.file === plan.setupFile) ||
      !isDeepStrictEqual(plan.setupProjects, result.expectedSetup.map(pair => pair.project)) ||
      !isDeepStrictEqual(plan.browsers, result.browsers) || !isDeepStrictEqual(plan.expected, result.expected) ||
      !isDeepStrictEqual(plan.engineTargets, result.engineTargets)) {
    throw Error('Выбранные цели или пары результата расходятся с plan.json Runner.');
  }
}

function readReceipt(dir: string, result: RunResult, hashes: ReturnType<typeof artifactHashes>): Publication {
  const path=join(dir,'publication.json');
  const v2 = isVersion2(result);
  if (v2) verifyEnginePlan(dir, result);
  if (!existsSync(path)) return {operationId:result.operationId,docId:result.docId,journal:result.journal,published:result.published,...hashes,
    ...(v2 && { schemaVersion: 2 as const, writes: [], pairs: plannedPairs(result).map(({ fact, reason }) =>
      ({ ...fact, state: 'deferred' as const, reason: reason || 'Сверка ожидается.' })) })};
  let state: Publication;
  try { state=JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(readArtifact(dir,'publication.json'))); }
  catch { throw Error('Повреждён publication.json Runner.'); }
  if (!state || state.operationId!==result.operationId || state.resultSha256!==hashes.resultSha256 || state.reportSha256!==hashes.reportSha256 ||
      !Number.isSafeInteger(state.docId) || state.docId<=0 || state.journal!==journalUrl(state.docId) || typeof state.published!=='boolean' ||
      v2 !== (state.schemaVersion === 2) ||
      v2 && !validCurrentReceipt(state, result) ||
      state.historicalJournal !== undefined && state.historicalJournal !== true)
    throw Error('Нарушена привязка publication.json к исходным файлам Runner.');
  return state;
}

export function readPublishableArchive(dir: string) {
  const saved = readSavedResult(readArtifact(dir, 'result.json'), 'publication');
  if (!basename(dir).endsWith('_' + saved.result.operationId)) throw Error('UUID прогона не совпадает с каталогом.');
  const reportBytes = readArtifact(dir, 'report.md');
  const hashes = { resultSha256: createHash('sha256').update(saved.rawBytes).digest('hex'),
    reportSha256: createHash('sha256').update(reportBytes).digest('hex') };
  const publication = readReceipt(dir, saved.result, hashes);
  return { ...saved, reportBytes, publication };
}

export function readPublishableResult(dir: string) {
  return readPublishableArchive(dir).result;
}

export type ArchiveBinding = ReturnType<typeof artifactHashes> & {
  kind: ReturnType<typeof readPublishableArchive>['kind']; operationId: string;
};
type PublishOptions = { binding?: ArchiveBinding; runnerLockHeld?: true };

export function readYandexCompatibility() {
  try { return parseYandexCompatibility(JSON.parse(readFileSync(join(ROOT, 'automation/catalog/yandex-compatibility.json'), 'utf8'))); }
  catch { return []; }
}

type CurrentCatalogEntry = {
  id: string; registryRowId: string; file: string; role: string; sourceSha256: string; sourceUuid?: string;
};

function currentCatalog() {
  const identity = publicationRevision();
  if (!identity) return;
  try {
    const path = join(realpathSync(ROOT), 'automation/catalog/web-pc.json');
    if (realpathSync(path) !== path || !lstatSync(path).isFile()) return;
    const bytes = readFileSync(path);
    const catalog: NonNullable<Parameters<typeof validateCatalog>[0]> = JSON.parse(bytes.toString('utf8'));
    validateCatalog(catalog);
    const entries: CurrentCatalogEntry[] = [...catalog.tests, ...catalog.campaignTests];
    if (!isDeepStrictEqual(publicationRevision(), identity) || !bytes.equals(readFileSync(path))) return;
    return { entries, ...identity };
  } catch { /* No verified catalogue for the current checked-out revision. */ }
}

type CurrentCatalog = ReturnType<typeof currentCatalog>;
function currentProblem(result: RunResultV2, fact: PairFact, pair: BrowserResultV2, catalog: CurrentCatalog) {
  if (fact.browser === 'chromium') return 'Диагностический Chromium не обновляет браузерные отметки.';
  if (fact.browser === 'webkit' && !result.engineTargets) return 'Архивный результат WebKit не связан с колонкой Safari.';
  if (!catalog || fact.revision !== catalog.revision) return 'Редакция исполнения сейчас не подтверждена.';
  const { revision, entries, dockerManifestSha256 } = catalog;
  if (dockerManifestSha256 || result.engineTargets && result.environment?.runtime === 'docker') {
    if (!dockerManifestSha256 || !result.engineTargets || pair.attempts.some(({ evidence }) => {
      const source = evidence?.source;
      return source?.status !== 'verified' || !('basis' in source) || source.basis !== 'immutable-docker-image' ||
        source.manifestSha256 !== dockerManifestSha256;
    })) return 'Текущий образ Docker не совпадает с образом исполнения пары.';
  }
  const entry = entries.find(test => test.id === fact.id);
  if (!fact.uuid || result.registry.uncheckedIds.includes(fact.id) || !entry || entry.registryRowId !== fact.uuid ||
      entry.file !== 'tests/web-pc/' + fact.file || entry.role !== (fact.role === 'setup' ? 'setup' : fact.file.split('/')[0]))
    return 'План, каталог и снимок Runner не подтверждают ID, UUID или файл.';
  try {
    const file = join(realpathSync(ROOT), entry.file);
    if (realpathSync(file) !== file || !lstatSync(file).isFile()) return 'Канонический сценарий недоступен.';
    const bytes = readFileSync(file);
    const sha = createHash('sha256').update(bytes).digest('hex');
    if (sha !== entry.sourceSha256 || sha !== fact.sourceSha256 ||
        entry.sourceUuid !== undefined && sourceUuidFromSpec(bytes.toString('utf8'), entry.file) !== entry.sourceUuid)
      return 'Изменились байты или UUID источника сценария.';
    if (pair.attempts.some(({ evidence }) => !evidence || verifiedSourceSha256(evidence.source) !== sha || evidence.revision.confirmed !== revision))
      return 'Исходник или редакция отдельных попыток расходятся.';
  } catch { return 'Канонический сценарий недоступен.'; }
  if (pair.requestedBrowser === 'yandex') {
    const catalog = readYandexCompatibility();
    if (pair.attempts.some(({ evidence, yandexCompatibility }) => evidence!.processes.some(process => {
      if (process.status !== 'verified') return true;
      const actual = { ...evidence!.runtime, browserVersion: process.browserVersion };
      return !compatibleYandexTuple(actual, catalog) || !yandexCompatibility?.some(record => sameYandexTuple(actual, record));
    }))) return 'Текущий каталог Яндекса не подтверждает каждый допущенный процесс.';
  }
}

function publicationRevision(): { revision: string; dockerManifestSha256?: string } | undefined {
  if (process.env.R7_RUNNER_RUNTIME === 'docker') {
    const proof = readDockerExecution();
    return proof && { revision: proof.commit, dockerManifestSha256: proof.manifestSha256 };
  }
  const revision = phaseCodeRevision('native');
  return revision ? { revision } : undefined;
}

export function savedPairCurrentProblem(result: RunResultV2, id: string, project: string) {
  const input = result.tests[id]?.[project];
  if (!input || input.outsidePlan) return 'Пара отсутствует в плане Runner.';
  const browser = result.engineTargets ? engineColumns(result.engineTargets, input.requestedBrowser!)[0] : input.requestedBrowser;
  if (!browser) return 'Колонка реестра не связана с проектом Runner.';
  const { fact, pair, reason } = pairFact(result, id, input, browser);
  return fact.value === undefined ? reason : currentProblem(result, fact, pair, currentCatalog());
}

export async function readExecutionSnapshot(result: RunResultV2) {
  const { snapshot, exportedAt } = result.registry;
  if (!snapshot || !exportedAt || !/^[A-Za-z0-9][A-Za-z\d._-]*$/.test(snapshot) ||
      Date.parse(exportedAt) > Date.parse(result.startedAt)) return;
  try {
    const directory = join(realpathSync(SNAPSHOT_ROOT), snapshot);
    if (realpathSync(directory) !== directory) return;
    const pair = await readVerifiedPair(directory);
    if (pair.input.exportedAt === exportedAt && pair.webPc.exportedAt === exportedAt) return pair;
  } catch { /* Missing baseline prevents current writes, not journal delivery. */ }
}

function intentHasPair(intent: RowIntent, pair: PairReceipt) {
  return intent.before.id === pair.id && intent.before.uuid === pair.uuid && pair.columnId !== undefined &&
    Object.hasOwn(intent.after, pair.columnId) && intent.after[pair.columnId] === pair.value;
}

function confirmedWrite(publication: Publication, pair: PairReceipt) {
  return publication.writes?.find(intent => intent.confirmed && intentHasPair(intent,pair));
}

export function recordedPublicationPairs(publication: Publication) {
  return publication.published ? publication.pairs?.filter(pair => confirmedWrite(publication,pair)) ?? [] : [];
}

function patchReadback(intent: RowIntent) {
  return { ...intent.before.values, ...intent.after };
}

function newestFacts(facts: readonly PairFact[]) {
  let latest = -Infinity;
  const values = new Set<boolean>();
  for (const { endedAt, value } of facts) {
    if (!endedAt || value === undefined) continue;
    const observed = Date.parse(endedAt);
    if (observed > latest) { latest = observed; values.clear(); }
    if (observed === latest) values.add(value);
  }
  return Number.isFinite(latest) ? { when: new Date(latest).toISOString(), time: latest, values } : undefined;
}

type PriorReceipt = { dir: string; result: RunResultV2; publication: CurrentPublication; verified?: boolean };
function priorReceipts(dir: string, operationId: string, schema: RegistrySchema): PriorReceipt[] {
  const parent = dirname(realpathSync(dir));
  const entries = readdirSync(parent, { withFileTypes: true });
  const receipts: PriorReceipt[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !isRowId(entry.name.slice(-36)) || entry.name.endsWith('_' + operationId)) continue;
    const path = join(parent, entry.name);
    if (!existsSync(join(path, 'publication.json'))) continue;
    try {
      const { kind, result, publication } = readPublishableArchive(path);
      if (kind === 'v2' && publication.published && validCurrentReceipt(publication, result) &&
          (isDeepStrictEqual(publication.columns, schema) || validArchivedRegistrySchema(publication.columns)))
        receipts.push({ dir: path, result, publication });
    } catch { /* Unverified local evidence cannot authorize a present update. */ }
  }
  return receipts;
}

async function rowHistory(row: RegistryRow, schema: RegistrySchema, receipts: PriorReceipt[], client: Pick<RunJuxt, 'findReport'>) {
  const facts: PairReceipt[] = [];
  const unverified: PairReceipt[] = [];
  let sharedAnchor: RowIntent | undefined;
  for (const receipt of receipts) {
    const { dir, result, publication } = receipt;
    // The shared row fields keep their IDs across schemas. Browser history needs the same column ID.
    const candidates = recordedPublicationPairs(publication).filter(pair =>
      pair.uuid === row.uuid && pair.id === row.id && pair.columnId && pair.endedAt &&
      pair.columnId === receiptColumn(result, schema, pair.browser));
    const common = publication.writes.find(intent => ownsShared(row, intent));
    if (!candidates.length && !common) continue;
    if (receipt.verified === undefined) {
      try {
        receipt.verified = await findCompletedRunReport(client, dir, result) === publication.docId;
      } catch { receipt.verified = false; }
    }
    if (!receipt.verified) {
      unverified.push(...candidates);
      continue;
    }
    facts.push(...candidates);
    if (common) sharedAnchor = common;
  }
  return { facts, unverified, sharedAnchor };
}

function assignState(pair: PairReceipt, state: PairReceipt['state'], reason: string) {
  Object.assign(pair, { state, reason });
}

function sameFact(left: PairFact, right: PairFact) {
  return left.endedAt === right.endedAt && left.value === right.value && left.outcome === right.outcome &&
    left.file === right.file && left.role === right.role && left.sourceSha256 === right.sourceSha256 && left.revision === right.revision;
}

function rowDate(row: RegistryRow) {
  const value = row.values[registryTimeField];
  return typeof value === 'string' ? Date.parse(value) : -Infinity;
}

type RowHistory = Awaited<ReturnType<typeof rowHistory>>;

function compareBrowserHistory(pair: PairReceipt, row: RegistryRow, history: RowHistory, own?: RowIntent,
  snapshotBoundary = -Infinity) {
  const previous = history.facts.filter(fact => fact.browser === pair.browser)
    .sort((a, b) => Date.parse(b.endedAt!) - Date.parse(a.endedAt!));
  const latest = previous[0];
  const ended = Date.parse(pair.endedAt!);
  const priorTime = latest ? Date.parse(latest.endedAt!) : -Infinity;
  const knownTime = Math.max(snapshotBoundary, priorTime, own ? ended : -Infinity);
  const comparable = latest && priorTime >= snapshotBoundary && (!own || priorTime >= ended);
  let decision: Pick<PairReceipt, 'state' | 'reason'> | undefined;
  if (history.unverified.some(fact => fact.browser === pair.browser && Date.parse(fact.endedAt!) >= knownTime)) {
    decision = { state:'deferred', reason:'Не подтверждён журнал предыдущего результата этого браузера.' };
  } else if (comparable && (latest.value !== row.values[pair.columnId!] || priorTime > rowDate(row) && !history.sharedAnchor ||
      previous.slice(1).some(fact => fact.endedAt === latest.endedAt && !sameFact(fact, latest)))) {
    decision = { state:'conflict', reason:'Текущая галочка или дата расходятся с последним подтверждённым фактом браузера.' };
  } else if (priorTime > ended) {
    decision = { state:'newer', reason:'Подтверждена более новая попытка для этого браузера.' };
  } else if (latest?.endedAt === pair.endedAt) {
    decision = sameFact(latest, pair)
      ? { state:'deferred', reason:'Для того же времени подтверждена другая операция.' }
      : { state:'conflict', reason:'На это время уже подтверждён другой факт браузера.' };
  }
  return { latest, ended, decision };
}

function rowMatchesOwnPair(row: RegistryRow, pair: PairReceipt, own: RowIntent, sharedAnchor?: RowIntent) {
  const baseline = patchReadback(own);
  return row.values[pair.columnId!] === pair.value &&
    (sharedAnchor !== undefined || shared.every(key => row.values[key] === baseline[key]) &&
      (row.updatedAt === undefined || row.updatedAt === own.confirmedUpdatedAt));
}

function ownsShared(row: RegistryRow, intent: RowIntent) {
  return intent.confirmed && intent.before.id === row.id && intent.before.uuid === row.uuid &&
    shared.every(key => (intent.after[key] ?? intent.before.values[key]) === row.values[key]) &&
    (row.updatedAt === undefined || intent.confirmedUpdatedAt === row.updatedAt);
}

type Snapshot = NonNullable<Awaited<ReturnType<typeof readExecutionSnapshot>>>['webPc'] | undefined;
function snapshotMatches(snapshot: Snapshot, row: RegistryRow, field: string, browser?: BrowserId): boolean | undefined {
  if (!snapshot) return;
  const rows = snapshot.rows.filter(item => item.data[registryIdField] === row.id);
  const columns = snapshot.schema.columns.filter(item => item.id === field);
  if (!rows.length || !columns.length) return;
  if (rows.length !== 1 || rows[0].id !== row.uuid || columns.length !== 1 ||
      browser && (columns[0].type !== 'boolean' || columns[0].name !== registryBrowserColumn(browser))) return false;
  try { return registryValue(field, rows[0].data[field]) === row.values[field]; }
  catch { return false; }
}

async function applyCurrent(dir: string, client: Publisher, result: RunResultV2, publication: CurrentPublication,
  persist: () => void, guard?: (id: string) => Promise<void>) {
  const planned = plannedPairs(result);
  if (!publication.columns && !planned.some(({ fact }) => fact.value !== undefined)) return;
  const catalog = currentCatalog();
  const active = planned.filter(({ fact, pair }, index) => {
    if (fact.value === undefined) return false;
    const reason = currentProblem(result, fact, pair, catalog);
    if (reason) assignState(publication.pairs[index], 'deferred', reason);
    return !reason;
  });
  if (!active.length) return;
  const { checkRegistry, inspectResult, record } = client;
  let schema: RegistrySchema;
  try {
    if (!checkRegistry || !inspectResult || !record) throw Error('Текущая схема реестра недоступна.');
    const current = await checkRegistry.call(client);
    if (!validRegistrySchema(current)) throw Error('Текущая схема реестра недоступна.');
    if (publication.columns && !isDeepStrictEqual(current, publication.columns)) throw Error('Изменились ID браузерных колонок.');
    schema = publication.columns = current;
    for (const pair of publication.pairs) {
      const columnId = receiptColumn(result, schema, pair.browser);
      if (columnId) pair.columnId = columnId;
    }
  } catch (error) {
    for (const { fact } of active) assignState(publication.pairs.find(pair => pair.id === fact.id && pair.browser === fact.browser)!,
      'deferred', errorReason(error));
    return;
  }

  const snapshot = (await readExecutionSnapshot(result))?.webPc;
  const prior = priorReceipts(dir, result.operationId, schema);
  const byId = new Map<string, typeof active>();
  for (const item of active) {
    const group = byId.get(item.fact.id);
    if (group) group.push(item);
    else byId.set(item.fact.id, [item]);
  }
  for (const [id, group] of byId) {
    const pairs = publication.pairs.filter(pair => pair.id === id && group.some(item => item.fact.browser === pair.browser));
    const target = { id, uuid: pairs[0].uuid! };
    const owner = guard && (() => guard(id));
    try {
      await owner?.();
      const row = await inspectResult.call(client, target, schema);
      const time = rowDate(row);
      const captured = snapshot?.rows.find(item => item.data[registryIdField] === id && item.id === row.uuid);
      const sharedFromSnapshot = shared.map(key => snapshotMatches(snapshot, row, key));
      const fromSnapshot = sharedFromSnapshot.every(match => match === true) &&
        (captured?.updatedAt === undefined || captured.updatedAt === row.updatedAt);
      const snapshotTime = Date.parse(snapshot?.exportedAt ?? '');
      const checkedSnapshot = fromSnapshot && captured?.updatedAt === row.updatedAt && time <= snapshotTime &&
        (row.updatedAt === undefined || Date.parse(row.updatedAt) <= snapshotTime);
      const history = await rowHistory(row, schema, prior, client);
      const sameRow = publication.writes.filter(intent => intent.before.id === id && intent.before.uuid === target.uuid).reverse();
      const pending = sameRow.find(intent => !intent.confirmed);
      if (pending && matchesRegistryValues(row, patchReadback(pending)) &&
          !matchesRegistryValues(pending.before, pending.after)) {
        pending.confirmed = true;
        if (row.updatedAt !== undefined) pending.confirmedUpdatedAt = row.updatedAt;
      }

      let eligible: PairReceipt[] = [];
      for (const pair of pairs) {
        const own = sameRow.find(intent => intent.confirmed && intentHasPair(intent, pair));
        const fieldSnapshot = snapshotMatches(snapshot, row, pair.columnId!, pair.browser);
        const boundary = checkedSnapshot && fieldSnapshot === true && snapshotTime < Date.parse(pair.endedAt!)
          ? snapshotTime : undefined;
        const { latest, ended, decision } = compareBrowserHistory(pair, row, history, own, boundary);
        if (decision) {
          assignState(pair, decision.state, decision.reason);
        } else if (own) {
          if (rowMatchesOwnPair(row, pair, own, history.sharedAnchor ?? sameRow.find(intent => ownsShared(row, intent))))
            assignState(pair, 'confirmed', 'Сверено по записи операции.');
          else assignState(pair, 'conflict', 'Поля ранее подтверждённой операции изменились.');
        } else if (pending && !pending.confirmed) {
          assignState(pair, 'deferred', 'Ответ PATCH неоднозначен, ожидается подтверждение чтением.');
        } else if (time === ended || time > ended && !latest) {
          assignState(pair, 'deferred', 'Дата реестра не подтверждает порядок для этого браузера.');
        } else {
          const sameOperation = sameRow.some(intent => intent.confirmed && matchesRegistryValues(row, patchReadback(intent)) &&
            (row.updatedAt === undefined || intent.confirmedUpdatedAt === row.updatedAt));
          const fromField = latest ? true : fieldSnapshot;
          if (fromField === true && (history.sharedAnchor || sameOperation || fromSnapshot)) eligible.push(pair);
          else if (fromField === false || sharedFromSnapshot.some(match => match === false) ||
              captured?.updatedAt !== undefined && captured.updatedAt !== row.updatedAt)
            assignState(pair, 'conflict', 'Текущие поля или редакция строки расходятся с проверенной исходной точкой.');
          else assignState(pair, 'deferred', 'Нет проверенной исходной точки для затрагиваемых полей.');
        }
      }
      const currentFacts = publication.pairs.filter(pair => sameRow.some(intent => intent.confirmed && intentHasPair(intent, pair)));
      const observedFacts = [...history.facts, ...currentFacts].filter(fact => row.values[fact.columnId!] === fact.value);
      const uncertain = newestFacts(history.unverified);
      while (eligible.length) {
        const after: RegistryValues = Object.fromEntries(eligible.map(pair => [pair.columnId!, pair.value!]));
        const latest = newestFacts(eligible)!;
        const observed = newestFacts([...eligible, ...observedFacts]);
        if (latest.time > time && observed?.time === latest.time && observed.values.size === 1 &&
            (!uncertain || uncertain.time < latest.time)) {
          after[registryTimeField] = latest.when;
          after[registryStatusField] = latest.values.has(true) ? 'Работает' : 'Упал';
        }
        if (matchesRegistryValues(row, after)) {
          for (const pair of eligible) assignState(pair, 'deferred', 'Текущие значения не подтверждают запись этой операции.');
          break;
        }
        const intent: RowIntent = { before: row, after, confirmed: false };
        const rejected = new Set<BrowserId>();
        let sent = false;
        try {
          const readback = await record.call(client, { ...target, schema, before: row, after }, owner, () => {
            const latestCatalog = currentCatalog();
            for (const candidate of eligible) {
              const { fact, pair } = group.find(item => item.fact.browser === candidate.browser)!;
              const reason = currentProblem(result, fact, pair, latestCatalog);
              if (!reason) continue;
              assignState(candidate, 'deferred', reason);
              rejected.add(candidate.browser);
            }
            if (rejected.size) throw Error('Применимость части пар изменилась перед записью.');
            publication.writes.push(intent);
            try { persist(); }
            catch (error) { publication.writes.pop(); throw error; }
            sent = true;
          });
          if (!sent || !readback || readback.uuid !== target.uuid || readback.id !== id ||
              !matchesRegistryValues(readback, patchReadback(intent))) throw Error('Запись реестра не подтверждена.');
          intent.confirmed = true;
          if (readback.updatedAt !== undefined) intent.confirmedUpdatedAt = readback.updatedAt;
          for (const pair of eligible) assignState(pair, 'confirmed', 'Сверено по записи операции.');
        } catch (error) {
          if (!sent && rejected.size) {
            // The recheck stopped before both the durable intent and PATCH.
            eligible = eligible.filter(pair => !rejected.has(pair.browser));
            continue;
          }
          for (const pair of eligible) assignState(pair, sent ? 'deferred' : 'conflict', errorReason(error));
        }
        break;
      }
    } catch (error) {
      for (const pair of pairs) assignState(pair, 'deferred', errorReason(error));
    }
  }
  return async () => {
    let unchanged = false;
    try { unchanged = isDeepStrictEqual(await checkRegistry.call(client), schema); }
    catch { /* Treat unavailable final schema as an incomplete confirmation. */ }
    for (const receipt of prior) receipt.verified = undefined;
    for (const [id, group] of byId) {
      const settled = publication.pairs.filter(pair => pair.id === id && (pair.state === 'confirmed' || pair.state === 'newer'));
      if (!settled.length) continue;
      try {
        if (!unchanged) throw Error('Итоговая схема реестра не подтверждена.');
        await guard?.(id);
        const row = await inspectResult.call(client, { id, uuid: settled[0].uuid! }, schema);
        const history = await rowHistory(row, schema, prior, client);
        await guard?.(id);
        const latestCatalog = currentCatalog();
        const sharedAnchor = history.sharedAnchor ?? publication.writes.find(intent => ownsShared(row, intent));
        for (const item of settled) {
          const own = publication.writes.slice().reverse().find(intent => intent.confirmed && intentHasPair(intent, item));
          const input = group.find(({ fact }) => fact.browser === item.browser)!;
          const reason = currentProblem(result, input.fact, input.pair, latestCatalog);
          const { decision } = compareBrowserHistory(item, row, history, own);
          if (reason) assignState(item, 'deferred', reason);
          else if (decision) assignState(item, decision.state, decision.reason);
          else if (item.state === 'newer') assignState(item, 'deferred', 'Итоговое чтение не подтвердило более новый факт браузера.');
          else if (!own || !rowMatchesOwnPair(row, item, own, sharedAnchor))
            assignState(item, 'conflict', 'Итоговое чтение не подтвердило поля этой операции.');
        }
      } catch (error) {
        for (const item of settled) assignState(item, 'deferred', errorReason(error));
      }
    }
  };
}

function errorReason(error: unknown) {
  return redact(error instanceof Error ? error.message : String(error)).slice(0, 600) || 'Сверка ожидается.';
}

function verifyArchive(dir: string, expected?: ArchiveBinding) {
  const archive = readPublishableArchive(dir);
  const { kind, result, publication } = archive;
  if (expected && (expected.kind !== kind || expected.operationId !== result.operationId ||
      expected.resultSha256 !== publication.resultSha256 || expected.reportSha256 !== publication.reportSha256))
    throw Error('Сохранённое исполнение Runner изменилось перед публикацией.');
  return archive;
}

export async function inspectSavedPublication(dir: string, client: PublicationReader, options: {
  binding: ArchiveBinding & { kind: 'v2' };
  pairs: readonly PublicationPairKey[];
  guard?: (id: string, result: RunResultV2) => Promise<void>;
  relatedChange?: RelatedRegistryChange;
}) {
  const { binding, guard, relatedChange } = options;
  const archive = verifyArchive(dir, binding);
  if (archive.kind !== 'v2' || !archive.publication.published || !archive.publication.docId)
    throw Error('Отсутствует завершённая квитанция v2 Runner.');
  const { result } = archive;
  const publication = archive.publication as CurrentPublication;
  const { docId, journal: url, columns } = publication;
  const verifyReport = async () => {
    if (await findCompletedRunReport(client, dir, result) !== docId)
      throw Error('Не подтверждён полный журнал Runner ' + result.operationId);
  };
  await verifyReport();
  const inputs = plannedPairs(result);
  const pairs = options.pairs.map(({ id, uuid, browser }) => {
    const index = publication.pairs.findIndex(pair => pair.id === id && pair.uuid === uuid && pair.browser === browser);
    if (index === -1) throw Error('Квитанция не содержит запланированную пару ' + id + ' · ' + browser);
    return { receipt: publication.pairs[index], input: inputs[index], current: false, newer: false,
      reason: publication.pairs[index].reason, row: undefined as RegistryRow | undefined };
  });
  const targets = new Set(pairs.map(({ receipt }) => receipt.id));
  let prior: PriorReceipt[] | undefined;
  for (const id of targets) {
    const group = pairs.filter(({ receipt }) => receipt.id === id &&
      (receipt.state === 'newer' || confirmedWrite(publication,receipt)));
    if (!group.length) continue;
    try {
      if (!columns || !isDeepStrictEqual(await client.checkRegistry(), columns))
        throw Error('Изменились ID браузерных колонок.');
      const uuid = group[0].receipt.uuid!;
      await guard?.(id,result);
      const observed = await client.inspectResult({ id, uuid }, columns);
      // A campaign Git-link PATCH changes updatedAt without changing a Runner field.
      // Compare the unchanged projection against the registry revision checked before that PATCH.
      const before = relatedChange?.before;
      const row = before && before.id === observed.id && before.uuid === observed.uuid &&
        isDeepStrictEqual(before.values, observed.values) &&
        isDeepStrictEqual(relatedChange.after, observed) ? before : observed;
      prior ??= priorReceipts(dir, result.operationId, columns);
      const history = await rowHistory(row, columns, prior, client);
      const sharedAnchor = history.sharedAnchor ?? publication.writes.find(intent => ownsShared(row, intent));
      await verifyReport();
      const last = await client.inspectResult({ id, uuid }, columns);
      await guard?.(id,result);
      if (!isDeepStrictEqual(last, observed)) throw Error('Строка изменилась во время чтения реестра.');
      if (!isDeepStrictEqual(await client.checkRegistry(), columns)) throw Error('Изменились ID браузерных колонок.');
      for (const checked of group) {
        const catalog = currentCatalog();
        const { receipt, input } = checked;
        const own = confirmedWrite(publication,receipt);
        const { decision, latest } = compareBrowserHistory(receipt,row,history,own);
        if (decision?.state === 'newer' && sharedAnchor && latest) {
          // Keep the receipt that supplied the history fact, even if directories reuse an operation ID.
          const successor = prior.find(run => run.publication.pairs.includes(latest));
          const matching = successor && plannedPairs(successor.result).find(({ fact }) =>
            fact.id === id && fact.uuid === uuid && fact.browser === receipt.browser);
          if (successor && matching && !currentProblem(successor.result,matching.fact,matching.pair,catalog)) {
            const { operationId, resultSha256, reportSha256, docId } = successor.publication;
            if (await findCompletedRunReport(client,successor.dir,successor.result)!==docId)
              throw Error('Не подтверждён журнал более новой операции Runner '+operationId);
            try { await guard?.(id,successor.result); }
            catch (error) {
              checked.reason=errorReason(error);
              continue;
            }
            if (!isDeepStrictEqual(await client.inspectResult({ id, uuid },columns),observed) ||
                !isDeepStrictEqual(await client.checkRegistry(),columns))
              throw Error('Реестр изменился во время проверки более новой операции.');
            const fresh = verifyArchive(successor.dir,{ kind:'v2',operationId,resultSha256,reportSha256 });
            if (!isDeepStrictEqual(fresh.publication,successor.publication))
              throw Error('Квитанция более новой операции Runner изменилась во время проверки.');
            const problem = currentProblem(successor.result,matching.fact,matching.pair,currentCatalog());
            if (!problem) Object.assign(checked,{ newer:true, reason:decision.reason, row:observed });
            else checked.reason=problem;
            continue;
          }
        }
        const reason = currentProblem(result,input.fact,input.pair,catalog) ??
          (decision?.state === 'newer' ? 'Чтение не подтвердило поля более новой операции.' : decision?.reason) ??
          (receipt.state !== 'confirmed' || !own || !rowMatchesOwnPair(row,receipt,own,sharedAnchor)
            ? 'Чтение не подтвердило поля этой операции.' : '');
        Object.assign(checked, { current:!reason, reason, row:observed });
      }
    } catch (error) {
      for (const checked of group) Object.assign(checked,{
        current:false, newer:false, reason:errorReason(error), row:undefined,
      });
    }
  }
  const current = verifyArchive(dir, binding);
  if (!isDeepStrictEqual(current.publication, publication)) throw Error('Квитанция Runner изменилась во время проверки.');
  return { docId, url, pairs: pairs.map(({ input: _input, ...pair }) => pair) };
}

export async function publishSaved(dir: string, client: Publisher, guard?: (id: string) => Promise<void>, options: PublishOptions = {}) {
  const admitted = verifyArchive(dir, options.binding);
  if (admitted.kind === 'legacy' || options.runnerLockHeld) return publishArchive(dir, admitted, client, guard);
  const parent = dirname(realpathSync(dir));
  const release = acquireRunLock(basename(parent) === 'run' ? dirname(parent) : parent);
  try {
    const { operationId, resultSha256, reportSha256 } = admitted.publication;
    return await publishArchive(dir, verifyArchive(dir, { kind: 'v2', operationId, resultSha256, reportSha256 }), client, guard);
  } finally { release(); }
}

async function publishArchive(dir: string, archive: ReturnType<typeof readPublishableArchive>, client: Publisher,
  guard?: (id: string) => Promise<void>) {
  const { kind, result, publication } = archive;
  const historical = kind === 'legacy';
  const checkArchive = () => {
    const hashes=artifactHashes(dir);
    if (hashes.resultSha256!==publication.resultSha256 || hashes.reportSha256!==publication.reportSha256)
      throw Error('Исходные файлы Runner изменились во время публикации.');
    if (kind === 'v2') verifyEnginePlan(dir, result);
  };
  if (kind === 'v2' && validArchivedRegistrySchema(publication.columns)) {
    if (await findCompletedRunReport(client, dir, result) !== publication.docId)
      throw Error('Архивный журнал Runner не подтверждён при сверке.');
    checkArchive();
    return { url: publication.journal, historical: true, confirmed: 0,
      confirmedIds: [] as string[], newer: [] as string[], superseded: [] as string[],
      deferred: publication.published ? {} : { [result.operationId]: 'Квитанция относится к архивной схеме реестра.' } };
  }
  const savePublication=(docId: number, published: boolean)=>{
    checkArchive();
    Object.assign(publication,{docId,journal:journalUrl(docId),published});
    const path = join(dir,'publication.json');
    const content = JSON.stringify(publication,null,2)+'\n';
    if (!existsSync(path) || readArtifact(dir, 'publication.json').toString('utf8') !== content) writeAtomic(path, content);
  };
  const name = runReportName(result.startedAt, result.finishedAt);
  const bodies = expectedReportBodies(dir, result);
  const initialImported = historical ? legacyImportedBodies(result, !!cleanupCompatibilityBodies(result, new Map()).length) : [];
  let doc = await client.findReport(name, result.operationId,bodies,initialImported,nameOf(result.startedAt));
  if (publication.docId && doc !== publication.docId) throw Error('Сохранённый документ Juxt не подтверждён.');
  if (!doc) {
    checkArchive();
    // The create RPC has no idempotency key. After a lost response only a read can establish whether it committed.
    const claim = join(dir, 'juxt-create.pending');
    if (existsSync(claim)) throw Error(`Создание журнала не подтверждено. Сверьте операцию ${result.operationId} в папке 3300.`);
    writeFileSync(claim, result.operationId, { flag: 'wx', mode: 0o600 });
    let created: number;
    try {
      const plain = journalBody(result);
      created = await client.createReport(name, historical ? historicalJournal(plain) : plain);
    } catch (error) {
      if (error instanceof JuxtAccessDenied) unlinkSync(claim);
      throw error;
    }
    doc = await client.findReport(name, result.operationId,bodies,initialImported,nameOf(result.startedAt));
    if (doc !== created) throw Error('Созданный документ не подтверждён повторным чтением.');
    if (historical) publication.historicalJournal = true;
  }
  const hadReceipt = publication.docId > 0;
  if (!hadReceipt) {
    if (historical) publication.historicalJournal = true;
    savePublication(doc, false);
  }
  const images = reportImages(dir, result);
  const compatibility = historical ? imageCompatibilityBodies(result, images) : [];
  if (images.size || compatibility.length) {
    checkArchive();
    const plain = journalBody(result);
    const historical = publication.historicalJournal === true;
    const illustrated = journalBody(result, images);
    const target = historical ? historicalJournal(illustrated) : illustrated;
    const oldText = kind === 'legacy' ? journalBody(result, undefined, true) : undefined;
    await client.completeReportImages(doc, result.operationId, historical ? historicalJournal(plain) : plain,
      target, journalDocument(target), oldText, initialImported,
      oldText === undefined ? [] : [...compatibility, ...compatibility.map(historicalJournal), plain, historicalJournal(plain), historicalJournal(oldText)]);
  }
  if (await findCompletedRunReport(client, dir, result) !== doc)
    throw Error('Журнал Runner не подтверждён при сверке.');
  if (kind === 'v2') {
    const current = publication as CurrentPublication;
    const verify = await applyCurrent(dir, client, archive.result, current, () => savePublication(doc!, false), guard);
    if (await findCompletedRunReport(client, dir, result) !== doc)
      throw Error('Итоговый журнал Runner не подтверждён при сверке.');
    await verify?.();
    savePublication(doc, true);
    const confirmedIds = [...new Set(current.pairs.filter(pair => pair.state === 'confirmed').map(pair => pair.id))];
    const newer = current.pairs.filter(pair => pair.state === 'newer').map(pair => `${pair.id} · ${pair.browser}`);
    const deferred = Object.fromEntries(current.pairs.filter(pair => pair.state === 'deferred' || pair.state === 'conflict')
      .map(pair => [`${pair.id} · ${pair.browser}`, pair.reason]));
    return { url: publication.journal, historical: false, confirmed: current.pairs.filter(pair => pair.state === 'confirmed').length,
      confirmedIds, newer, superseded: [] as string[], deferred, pairs: current.pairs };
  }
  if (!hadReceipt || publication.historicalJournal && !publication.published) savePublication(doc, true);
  return { url: publication.journal, historical, confirmed: 0,
    confirmedIds: [] as string[], newer: [] as string[], superseded: [] as string[], deferred: {} as Record<string, string> };
}
