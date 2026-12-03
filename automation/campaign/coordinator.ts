import { execFileSync } from 'node:child_process';
import { Database } from 'bun:sqlite';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readCurrentSnapshot } from '../runner/backup';
import { redact } from '../runner/env';
import { redactor } from '../runner/export-redaction';
import { DOC, isRowId, JuxtAccessDenied, type Row } from '../runner/juxt';
import type { BrowserId } from '../runner/browsers';
import { CurrentRowDeferred, journalUrl, type RegistryRow } from '../runner/juxt-run';
import { findCompletedRunReport, historicalCompletedRows, inspectSavedPublication, publishSaved, readExecutionSnapshot,
  readPublication, recordedPublicationPairs, savedPairCurrentProblem, type ArchiveBinding, type PublicationPairKey, type RelatedRegistryChange } from '../runner/publish-run';
import { writeAtomic, type RunResult } from '../runner/run-result';
import { referenceLinks } from '../runner/safe-export';
import { observedAttemptKey, type BrowserResultV2, type RunResultV2 } from '../runner/saved-run-result';
import { setupProjectName } from '../runner/selection';
import { assertCampaignEnabled } from './creation-pause';
import { prepareAgentReportName, savedAgentReportName, type AgentReportNaming } from './report-name';
import { authors, CampaignJuxt, field, fields } from './juxt';
import { bindCatalog, fullSha, hash, inspectFile, json, publishedFile, pushSavedSha, readCampaignSavedResult, readEvidence, remoteRef, type RunEvidence } from './evidence';
import { reserveTestId } from './reservations';
import { captureBaseline, compareCampaignInput, initializeCampaign, type Baseline } from './state';

export type Request = { action: 'init'|'open'|'claim'|'register'|'attach-run'|'close'|'sync-pending'|'resume'|'verify';
  wave?: number; source?: string; revision?: string; kind?: 'smoke'|'regress'; blockedReason?: string; file?: string; draft?: string;
  result?: string; pushSha?: string; review?: string; proof?: string; retryAccess?: boolean };
type Context = { root: string; directory: string; campaignId: string; offline?: boolean; client?: CampaignJuxt;
  loadClient?: () => CampaignJuxt | undefined;
  gitFile?: (sha: string, file: string, digest: string, proof?: string) => Promise<string>;
  refreshBinding?: (testId: string, registryUuid: string) => Promise<string>; capture?: () => Promise<Baseline> };
type Op = { id: string; sent?: boolean; confirmed?: boolean; targetStatus?: string; targetBlock?: string; targetLinks?: ReturnType<typeof referenceLinks> };
type Item = { sourceUuid: string; initialRevision?: string; sourceRevision: string;
  priorRuns?: string[]; registeredFields?: Row['data']; registrationData?:Row['data']; catalogDigest?: string; history?: object[]; claimFrom?: string; compensation?: Op; open: Op; claim?: Op; registration?: Op; terminal?: Op;
  blockedReason?: string; draft?: string; kind?: 'smoke'|'regress'; testId?: string; file?: string; fileSha256?: string;
  registryUuid?: string; runnerSnapshot?: string; gitUrl?: string; gitOperation?: string; gitChange?: { before: RegistryRow; after?: RegistryRow; url: string; sha: string }; operationId?: string; runDocId?: number; agentDocId?: number;
  testedSha?: string; status?: string; reason?: string; recheckRevision?: string; previousBlock?: string; block?: string };
type ReviewRow = {sourceUuid: string; sourceRevision: string; fileSha256?: string; disposition: 'automated'|'product-failure'|'blocked'};
type Review = { campaignId: string; waveId: number; model: string; testedSha: string | null; specification: string; quality: string; rows: ReviewRow[] };
type Push = Op & {sha:string; ref:typeof remoteRef; reviewDigest?:string; remoteTip?:string; reason?:string};
type Wave = AgentReportNaming & { waveId: number; pushes?:Push[]; rows: Item[]; runs: RunEvidence[]; closeRequested?: boolean; currentClose?: true; review?: string; reviewDigest?: string;
  solVerdict?: Review; remoteRef: string; testedSha?: string; proof?: string; proofs?: Record<string,string>; proofReviews?: Record<string,string>; agent?: Op; agentBody?: string; agentDocId?: number; reason?: string };
type Ledger = { version: 1; campaignId: string; baselineSha256: string; waves: Wave[];
  gitAccess?: {at:string; cause:string; denied:boolean}; access?: { service: 'Juxt'; at: string; cause: string; denied: boolean } };
const operation = (): Op => ({ id: randomUUID() });
const scrub = (error: unknown) => redactor([process.env.JUXT_TOKEN_CODEX ?? '', process.env.JUXT_TOKEN ?? ''])(redact(error instanceof Error ? error.message : String(error))).slice(0, 600);
const wait = (message: string): never => { throw Error(message); };

function marker(item: Item, op: Op, message: string) {
  return '[Кампания ' + item.sourceUuid + ']\n' + message.replace(/[\r\n]+/g, ' ') +
    '\nop=' + op.id + '; rev=' + item.sourceRevision.slice(0,16) + '\n[/Кампания]';
}
const feedbackMarker = /(^|\n)op=[\da-f-]+; rev=|\[Кампания /;

// Juxt expands the coordinator's journal URLs when reading back a rich-text cell.
function sameOwnedBlock(actual: string, expected: string) {
  if (actual === expected) return true;
  const operation = expected.indexOf('\nop=');
  const agent = expected.lastIndexOf(' Автоматизация ', operation);
  if (agent === -1 || operation === -1) return false;
  const agentUrl = expected.slice(agent + ' Автоматизация '.length, operation);
  const run = expected.lastIndexOf(' Прогон ', agent);
  const urls = run === -1 ? [agentUrl] : [...expected.slice(run + ' Прогон '.length, agent).split(' · '), agentUrl];
  if (!urls.every(url => {
    const id = Number(/&docId=([1-9]\d*)$/.exec(url)?.[1]);
    return Number.isSafeInteger(id) && url === journalUrl(id);
  })) return false;
  const start = run === -1 ? agent : run;
  const footer = expected.slice(operation);
  if (!actual.startsWith(expected.slice(0,start)) || !actual.endsWith(footer)) return false;
  let links = actual.slice(start,actual.length - footer.length);
  for (const url of urls) {
    const markdown = '[' + url.replace('&','&amp;') + '](' + url + ')';
    links = links.split(markdown).join(url);
  }
  return links === expected.slice(start,operation);
}

function feedbackBlock(text: string, item: Item, expected?: string) {
  const header = '[Кампания ' + item.sourceUuid + ']\n';
  if (!expected?.startsWith(header)) return;
  const start = text.indexOf(header);
  if (start === -1) return;
  const closing = '\n[/Кампания]';
  const close = text.indexOf(closing,start+header.length);
  if (close === -1) return;
  const end = close + closing.length;
  if (feedbackMarker.test(text.slice(0,start)) || feedbackMarker.test(text.slice(end))) return;
  if (sameOwnedBlock(text.slice(start,end),expected)) return { start, end };
}

function sameFeedback(actual: unknown, expected: unknown, item: Item, block?: string) {
  if (actual === expected) return true;
  if (typeof actual !== 'string' || typeof expected !== 'string') return false;
  for (const candidate of [block,item.block,item.previousBlock]) {
    const a = feedbackBlock(actual,item,candidate), b = feedbackBlock(expected,item,candidate);
    if (a && b && actual.slice(0,a.start) === expected.slice(0,b.start) &&
        actual.slice(a.end) === expected.slice(b.end)) return true;
  }
  return false;
}

function mergeFeedback(original: unknown, item: Item, block: string) {
  if (original != null && typeof original !== 'string') throw Error('Неверное поле обратной связи.');
  const text = String(original ?? '');
  for (const candidate of [item.block,item.previousBlock,block]) {
    const found = feedbackBlock(text,item,candidate);
    if (found) return candidate === block ? text : text.slice(0,found.start) + block + text.slice(found.end);
  }
  if (feedbackMarker.test(text) || item.block) throw Error('Чужой или изменённый маркер в обратной связи.');
  return text ? text + '\n\n' + block : block;
}

function sameFields(data: Row['data'], expected: Row['data'], item: Item, block: string) {
  return Object.entries(expected).every(([id,value]) => id === fields.feedback ?
    sameFeedback(data[id],value,item,block) : value === '' ? (data[id] ?? '') === '' : isDeepStrictEqual(data[id],value));
}
const registryProse=new Set(['Предусловие','Шаги воспроизведения','Ожидание','Постусловие']);
function registryFieldMatches(table:Baseline['tables']['webPc'],id:string,actual:unknown,expected:unknown) {
  const column=table.schema.columns.find(col=>col.id===id);
  if (column && registryProse.has(column.name) && typeof expected==='string' && (actual==null || typeof actual==='string'))
    return (actual ?? '').replace(/(?:\r?\n)+$/,'')===expected.replace(/(?:\r?\n)+$/,'');
  return expected==='' ? (actual ?? '')==='' : isDeepStrictEqual(actual,expected);
}
function registryMatches(table:Baseline['tables']['webPc'],actual:Row['data'],expected:Row['data']) {
  return Object.entries(expected).every(([id,value])=>registryFieldMatches(table,id,actual[id],value));
}
function remaining(w: Wave) {
  return w.rows.filter(r=>!r.terminal?.confirmed).map(r => ({ sourceUuid: r.sourceUuid, reason: r.reason ||
    (!r.open.confirmed ? 'Подтвердить «Новое» в Juxt' : !r.claim?.confirmed ? 'Назначить claim по UUID' : !r.registryUuid && !r.blockedReason ? 'Подготовить файл и выполнить register' :
      !r.operationId && !r.blockedReason ? 'Исполнить официальный Runner и attach-run' : !w.solVerdict ? 'Получить независимое ревью Sol и выполнить close' : 'Сверить журналы и завершить строку') }));
}

function execution(root: string, wave: Wave, run: RunEvidence) {
  const info = readEvidence(root, run.result, wave.rows);
  const immutable = ['digest', 'operationId', 'resultSha256', 'reportSha256', 'sha', 'ids', 'executedIds', 'finishedAt'] as const;
  if (immutable.some(key => !isDeepStrictEqual(info.record[key], run[key])) ||
      info.kind === 'v2' && (run.kind !== 'v2' || run.historical || info.record.result !== run.result || info.record.report !== run.report) ||
      info.kind === 'legacy' && run.kind !== undefined)
    throw Error('Сохранённое исполнение Runner изменилось.');
  return info;
}

type CurrentExecution = Extract<ReturnType<typeof execution>, { kind: 'v2' }>;
function currentBinding(info: CurrentExecution): ArchiveBinding & { kind: 'v2' } {
  const { operationId, resultSha256, reportSha256 } = info.record;
  return { kind: 'v2', operationId, resultSha256, reportSha256 };
}

function currentExecutions(root: string, wave: Wave) {
  if (new Set(wave.runs.map(run => run.operationId)).size !== wave.runs.length)
    throw Error('Повтор операции Runner в волне.');
  return wave.runs.map(run => execution(root, wave, run)).filter(info => info.kind === 'v2');
}

function requestWave(waves: readonly Wave[], req: Request): Wave | undefined {
  return req.wave ? waves.find(wave => wave.waveId === req.wave) : waves.find(wave => wave.rows.some(row => row.sourceUuid === req.source));
}

function admitRunInputs(ctx: Context, req: Request, ledger?: Ledger) {
  if (!['attach-run', 'close', 'sync-pending', 'verify'].includes(req.action)) return;
  const all = ledger?.waves ?? [];
  const selected = requestWave(all, req);
  const waves = req.action === 'sync-pending' || req.action === 'verify' ? all : selected ? [selected] : [];
  let incoming;
  if (req.action === 'attach-run') {
    if (!req.result) throw Error('Требуется точный путь result.json.');
    incoming = selected ? readEvidence(ctx.root, req.result, selected.rows) : readCampaignSavedResult(ctx.root, req.result);
  }
  const formats = waves.map(wave => ({
    wave, current: currentExecutions(ctx.root, wave).length > 0,
  }));
  const pendingSource = waves.some(wave => wave.rows.some(row => !row.open.confirmed ||
    row.claim && !row.claim.confirmed || row.registration && !row.registration.confirmed));
  if (incoming?.kind === 'legacy' && (req.pushSha || req.proof) ||
      req.action === 'close' && formats.some(({ wave, current }) => wave.runs.length && !current) ||
      req.action === 'sync-pending' && !pendingSource && !formats.some(({ current }) => current) &&
        formats.some(({ wave }) => wave.runs.length &&
          (wave.pushes?.some(push => !push.confirmed) || wave.closeRequested && wave.rows.some(row => !row.terminal?.confirmed)))) {
    throw Error('Исторический результат Runner не подтверждает новую запись Git code, push или закрытие волны.');
  }
}

export async function coordinate(ctx: Context, req: Request) {
  assertCampaignEnabled();
  if (!/^[a-z\d][a-z\d_-]*$/i.test(ctx.campaignId)) throw Error('Некорректный ID кампании.');
  const audit = req.action === 'verify' || req.action === 'resume';
  const file = join(ctx.directory, 'waves.json');
  if (['attach-run', 'close', 'sync-pending', 'verify'].includes(req.action)) {
    admitRunInputs(ctx, req, existsSync(file) ? json(file) : undefined);
  }
  if (audit && ['baseline.json','queue.json','queue.original.json','journal.jsonl'].some(f=>!existsSync(join(ctx.directory,f))))
    throw Error('Для сверки требуется полный комплект исходной ведомости. Выполните init.');
  if (!audit) mkdirSync(ctx.directory, { recursive: true, mode: 0o700 });
  const lock = audit ? undefined : new Database(join(ctx.directory,'.writer.sqlite'), { create:true });
  try {
    if (lock) lock.exec('BEGIN IMMEDIATE');
    const stored: Ledger | undefined = existsSync(file) ? json(file) : undefined;
    admitRunInputs(ctx, req, stored);
    const { baseline, queue } = await initializeCampaign(ctx.directory, ctx.campaignId, ctx.capture ?? (async () => {
      const s = await readCurrentSnapshot();
      return captureBaseline(ctx.campaignId,s,{ mode:'verified-snapshot', directory:s.directory,codeSha:baselineHead(ctx.root) });
    }));
    const ledger: Ledger = stored ?? { version:1, campaignId:ctx.campaignId, baselineSha256:queue.baselineSha256, waves:[] };
    if (ledger.version !== 1 || ledger.campaignId !== ctx.campaignId || ledger.baselineSha256 !== queue.baselineSha256)
      throw Error('Ведомость операций принадлежит другой кампании.');
    const save = () => { if (audit) throw Error('Режим только чтения.'); writeAtomic(file,JSON.stringify(ledger,null,2)+'\n'); };
    const problems: string[] = [];
    const before = new Map(ledger.waves.map(w=>[w.waveId,w]));
    if (before.size !== ledger.waves.length) throw Error('Повтор волны.');
    for (const w of ledger.waves) if (!isDeepStrictEqual(w.rows.map(r=>r.sourceUuid),queue.waves[w.waveId-1]?.sourceUuids) ||
      w.rows.some(r=>!baseline.sources.some(s=>s.sourceUuid===r.sourceUuid && s.sourceRevision===(r.initialRevision ?? r.sourceRevision))))
      throw Error('Ведомость расходится с исходными UUID/редакциями.');
    let wave = requestWave(ledger.waves, req);
    if (req.action === 'open' && !wave) {
      const plan = queue.waves[(req.wave ?? 0)-1];
      if (!plan) throw Error('Нет такой волны.');
      wave = { waveId:plan.waveId, startedAt:new Date().toISOString(), remoteRef, runs:[], rows:plan.sourceUuids.map(uuid=>({ sourceUuid:uuid,
        sourceRevision:baseline.sources.find(s=>s.sourceUuid===uuid)!.sourceRevision, open:operation() })) };
      ledger.waves.push(wave); save();
    }
    const item = wave?.rows.find(r=>r.sourceUuid === req.source);
    if (['claim','register'].includes(req.action) && !item) throw Error('Сначала открыть волну этого UUID.');
    if (['attach-run','close'].includes(req.action) && !wave) throw Error('Сначала открыть волну.');
    if (req.action === 'claim' && item) {
      if (!!req.kind === !!req.blockedReason || req.kind && !['smoke','regress'].includes(req.kind)) throw Error('Выберите вид или конкретную причину блокировки.');
      const requested = baseline.sources.find(s=>s.sourceUuid === item.sourceUuid)!.kind;
      if (req.kind && requested !== 'auto' && requested !== req.kind) throw Error('Вид расходится с авторским сценарием.');
      if (item.claim && (item.kind !== req.kind || item.blockedReason !== req.blockedReason)) throw Error('Существует другое назначение UUID.');
      item.claim ??= operation(); item.kind = req.kind; item.blockedReason = req.blockedReason;
      if (req.draft) item.draft = req.draft;
      save();
    }
    if (req.action === 'register' && item) {
      if (!item.claim || !item.kind || !req.file) throw Error('Нужны claim, вид и файл.');
      if (item.registration?.confirmed && item.file && item.testId && item.kind && item.fileSha256 !== inspectFile(ctx.root,item.testId,item.kind,req.file,item.sourceUuid)) {
        if (item.terminal?.confirmed || wave?.agent?.sent) throw Error('Новая редакция кода требует пересмотра завершённого результата.');
        item.priorRuns = wave!.runs.map(r=>r.operationId); item.registration=operation(); item.fileSha256=undefined;
        item.runDocId=undefined; item.operationId=undefined; item.testedSha=undefined;
      }
      if (item.file && item.file !== req.file) throw Error('Запрос содержит другой путь ранее назначенного файла.');
      item.file = req.file; item.registration ??= operation(); save();
    }
    let attached: ReturnType<typeof readEvidence> | undefined;
    if (req.action === 'attach-run' && wave) {
      if (!req.result) throw Error('Требуется точный путь result.json.');
      attached = readEvidence(ctx.root,req.result,wave.rows);
      const { record } = attached;
      const found = wave.runs.find(r=>r.operationId===record.operationId);
      if (found) {
        const previous = execution(ctx.root, wave, found);
        if (previous.kind !== attached.kind || previous.record.digest !== record.digest ||
            previous.record.result !== record.result || previous.record.resultSha256 !== record.resultSha256 ||
            previous.record.reportSha256 !== record.reportSha256) throw Error('Идентичность сохранённого результата изменилась.');
      }
      if (!found) wave.runs.push(attached.kind === 'legacy' ? { ...record, historical: true } : record);
    }
    const requestedReview = req.review && (req.action === 'close' || req.action === 'attach-run' && (req.proof || req.pushSha))
      ? resolve(ctx.root,req.review) : undefined;
    if (wave && requestedReview) {
      const digest = hash(readFileSync(requestedReview));
      if (wave.agent?.sent && digest !== wave.reviewDigest) throw Error('Ревью уже использовано для создания документа.');
      wave.review = requestedReview; wave.reviewDigest = digest;
    }
    if (req.pushSha || req.proof) {
      if (!wave || !['attach-run','close'].includes(req.action)) throw Error('Требуется одобренная волна испытанного SHA.');
      const proof = req.proof ? resolve(ctx.root,req.proof) : undefined;
      const sha = req.pushSha ?? attached?.record.sha ?? (proof && receiptSha(proof));
      if (!fullSha(sha) || attached && (attached.kind !== 'v2' || attached.record.sha !== sha) ||
          proof && receiptSha(proof) !== sha) throw Error('Пакет доказательств требует испытанный SHA этой волны.');
      await reviewedSha(ctx, baseline, wave, sha, attached?.result.operationId);
      if (req.pushSha) {
        const intents = wave.pushes ??= [];
        if (!intents.some(push=>push.sha===sha && push.reviewDigest===wave!.reviewDigest))
          intents.push({...operation(),sha,ref:remoteRef,reviewDigest:wave.reviewDigest});
      }
      if (proof) {
        (wave.proofs ??= {})[sha] = proof;
        (wave.proofReviews ??= {})[sha] = wave.reviewDigest!;
      }
    }
    if (req.action === 'close' && wave) {
      wave.closeRequested = true;
      if (currentExecutions(ctx.root, wave).length) wave.currentClose = true;
    }
    if (attached || req.action === 'close' || req.pushSha || req.proof) save();
    const relevant = ['sync-pending','verify','resume','init'].includes(req.action) ? ledger.waves : wave ? [wave] : [];
    const offline = 'Juxt недоступен. Ведомость сохранена для sync-pending.';
    const canRetry = req.retryAccess || !ledger.access || !ledger.access.denied && Date.now()-Date.parse(ledger.access.at)>900000;
    let client = !ctx.offline && canRetry && req.action !== 'resume' ? (ctx.client ?? ctx.loadClient?.()) : undefined;
    function fault(error: unknown) {
      const reason = scrub(error);
      if (!reason.startsWith('GitHub:') && (error instanceof JuxtAccessDenied || /fetch failed|unable to connect|timed? ?out|timeout|network|ENOTFOUND|ECONN|TLS handshake|HTTP 50[234]/i.test(reason))) {
        client = undefined;
        if (!audit) { ledger.access = { service:'Juxt', at:new Date().toISOString(), cause:reason, denied:error instanceof JuxtAccessDenied }; save(); }
      }
      return reason;
    }
    if (client && !['init','resume'].includes(req.action)) {
      try { await client.checkTables(baseline.tables); if (!audit && ledger.access) { delete ledger.access; save(); } }
      catch (error) { problems.push(fault(error)); client = undefined; }
    }
    const verifyGit: NonNullable<Context['gitFile']> = async (sha,path,digest,proof) => {
      const cached=ledger.gitAccess;
      if (cached && !req.retryAccess && !req.proof && (cached.denied || Date.now()-Date.parse(cached.at)<900000))
        throw Error(cached.cause);
      try {
        const value=ctx.gitFile ? await ctx.gitFile(sha,path,digest,proof) : await publishedFile(ctx.root,sha,path,digest,proof);
        if (!audit && cached) { delete ledger.gitAccess; save(); }
        return value;
      } catch(error) {
        const cause=scrub(error);
        const denied=/HTTP (401|403)|Permission denied/i.test(cause);
        if (!audit && (denied || /Git: нет доступа|fetch failed|unable to connect|timeout|network|ENOTFOUND|ECONN|TLS/i.test(cause))) {
          ledger.gitAccess={at:new Date().toISOString(),denied,cause:'GitHub: '+cause}; save();
        }
        throw Error('GitHub: '+cause);
      }
    };
    const context = { ctx:{...ctx,gitFile:verifyGit}, baseline, save, getClient: () => client ?? wait(ledger.access?.cause || offline) };
    let adoptionFailed=false;
    if (req.action === 'claim' && item && wave && req.revision && req.revision !== item.sourceRevision) {
      try { await adoptRevision(context,wave,item,req.revision); }
      catch(error) { adoptionFailed=true; item.reason=fault(error); problems.push(item.reason); save(); }
    }
    if (req.action === 'verify') {
      if (!client) problems.push(ledger.access?.cause || offline);
      else {
        const current = await client.readTable(baseline.tables.input);
        const diff = compareCampaignInput(baseline,{...baseline.tables.input,rows:current});
        for (const uuid of [...diff.missingUuids,...diff.addedUuids,...diff.changedRevisions.filter(ch=>!ledger.waves.some(w=>w.rows.some(r=>r.sourceUuid===ch.sourceUuid && r.sourceRevision===ch.after))).map(r=>r.sourceUuid)]) problems.push(uuid + ': изменилась исходная ведомость');
        for (const change of diff.changedStatuses) {
          const r = ledger.waves.flatMap(w=>w.rows).find(s=>s.sourceUuid===change.sourceUuid);
          if (r?.status !== change.after) problems.push(change.sourceUuid + ': неожиданный статус ' + change.after);
        }
        for (const w of relevant) try { await auditWave(context,w); } catch (error) { problems.push(scrub(error)); }
      }
    } else if (!['init','resume'].includes(req.action)) {
      for (const w of relevant) {
        if (req.action !== 'attach-run') {
          const targets = adoptionFailed ? [] : item ? [item] : w.rows;
          for (const r of targets) {
            try { await advanceSource(context,w,r,req.action); if (r.reason) { delete r.reason; save(); } }
            catch(error) { r.reason = fault(error); problems.push(r.sourceUuid + ': ' + r.reason); save(); }
          }
        }
        if (req.action === 'attach-run' || req.action === 'sync-pending') {
          for (const run of w.runs) try {
            const info = execution(ctx.root, w, run);
            if (info.kind === 'legacy') await advanceHistoricalRun(context, w, run);
            else if (req.action === 'sync-pending' || run.operationId === attached?.result.operationId)
              await advanceCurrentRun(context, w, run, info);
            if (run.reason) { delete run.reason; save(); }
          } catch (error) {
            run.reason = fault(error); problems.push(run.operationId + ': ' + run.reason); save();
          }
        }
        if (req.action === 'close' || req.action === 'sync-pending' || req.action === 'attach-run' && attached?.kind === 'v2') {
          for (const push of w.pushes ?? []) {
            if (push.confirmed || !push.reviewDigest || push.reviewDigest !== w.reviewDigest) continue;
            try {
              if (ctx.offline) throw Error('Push ожидает подключения.');
              if (ledger.gitAccess && !req.retryAccess && (ledger.gitAccess.denied || Date.now()-Date.parse(ledger.gitAccess.at)<900000))
                throw Error(ledger.gitAccess.cause);
              if (push.ref!==remoteRef) throw Error('Потеряна привязка намерения push.');
              const decisions = await reviewedSha(ctx, baseline, w, push.sha);
              for (const [row, decision] of decisions) await verifyDecision(context, w, row, decision);
              push.sent=true; save();
              push.remoteTip=pushSavedSha(ctx.root,push.sha);
              push.confirmed=true; delete push.reason;
            } catch(error) {
              push.reason=scrub(error);
              const denied=/permission denied|authentication failed|HTTP (401|403)/i.test(push.reason);
              if (denied || /timed out|ENOTFOUND|ECONN|could not resolve host/i.test(push.reason)) {
                if (ledger.gitAccess?.cause!==push.reason || req.retryAccess)
                  ledger.gitAccess={at:new Date().toISOString(),denied,cause:'GitHub: '+push.reason};
              }
              problems.push(push.sha+': '+push.reason);
            }
            save();
          }
          if (w.closeRequested && (w.currentClose || !w.runs.length || w.rows.every(row => !!row.blockedReason))) {
            try { await closeWave(context,w,problems); delete w.reason; }
            catch (error) { w.reason = fault(error); problems.push(w.reason); }
            save();
          }
        }
      }
    }
    const summary = ledger.waves.map(w=>({ waveId:w.waveId, rows:w.rows.map(r=>({
      sourceUuid:r.sourceUuid, sourceRevision:r.sourceRevision, status:r.status, testId:r.testId, registryUuid:r.registryUuid,
      draft:r.draft, file:r.file, runnerSnapshot:r.runnerSnapshot, testedSha:r.testedSha, gitUrl:r.gitUrl,
      operationId:r.operationId, runDocId:r.runDocId, agentDocId:r.agentDocId, blockedReason:r.blockedReason, reason:r.reason,
    })), pending:remaining(w), reason:w.reason, agentDocId:w.agentDocId,
      runs:w.runs, pushes:w.pushes, prepared:w.rows.filter(r=>r.file || r.draft).length, reviewed:w.solVerdict?.rows.length ?? 0,
      executed:new Set(w.runs.flatMap(r=>r.executedIds)).size, published:w.runs.filter(r=>r.published).length, finalized:w.rows.filter(r=>r.terminal?.confirmed).length }));
    const nextWave = queue.waves.find(w=>!ledger.waves.some(a=>a.waveId===w.waveId))?.waveId;
    const blocked = (req.action==='resume' || req.action==='verify') && (nextWave !== undefined || summary.some(w=>w.pending.length));
    return { code:problems.length || blocked ? 2 : 0, campaignId:ctx.campaignId, waveCount:queue.waves.length,
      count:queue.waves.reduce((n,w)=>n+w.sourceUuids.length,0), waves:summary, nextWave, problems, access:ledger.access, gitAccess:ledger.gitAccess };
  } finally { lock?.close(); }
}
const baselineHead = (root: string) => execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
type Work = {ctx: Context; baseline: Baseline; save: () => void; getClient:()=>CampaignJuxt};

async function manual(c: Work, r: Item) {
  const table = c.baseline.tables.input;
  const row = await c.getClient().readRow(table,r.sourceUuid);
  const changes = compareCampaignInput(c.baseline,{ ...table,rows:[row] }).changedRevisions;
  return {row, revision:changes[0]?.after ?? (r.initialRevision ?? r.sourceRevision)};
}
class SourceConflict extends CurrentRowDeferred {}
function validateRevision(r: Item, revision: string) {
  if (revision !== r.sourceRevision) throw new SourceConflict('Автор изменил редакцию ' + revision + '. Нужна сверка сценария.');
}
async function ownedRow(c: Work,r: Item,allowPendingTerminal=false) {
  const live=await manual(c,r);
  requireOwner(r,live,allowPendingTerminal);
  return live;
}
function requireOwner(r:Item,live:Awaited<ReturnType<typeof manual>>,allowPendingTerminal:boolean) {
  validateRevision(r,live.revision);
  const status=live.row.data[fields.status] ?? '', feedback=String(live.row.data[fields.feedback] ?? '');
  const terminal=allowPendingTerminal && r.terminal?.sent && status===r.terminal.targetStatus && r.terminal.targetBlock &&
    feedbackBlock(feedback,r,r.terminal.targetBlock) ? r.terminal : undefined;
  const block=terminal?.targetBlock ?? r.block;
  const expected=terminal?.targetStatus ?? r.status;
  if (status!==expected)
    throw new SourceConflict('Сменился статус: ожидался «'+expected+'», прочитан «'+status+'». Требуется сверка владельца.');
  if (!block || !feedbackBlock(feedback,r,block)) throw new SourceConflict('Сменился маркер владельца строки. Требуется сверка.');
  try { mergeFeedback(feedback,{...r,block},block); }
  catch(error) { throw new SourceConflict(scrub(error)); }
}
async function adoptRevision(c: Work,w: Wave,r: Item,revision: string) {
  const observed=await manual(c,r);
  if (!/^[a-f0-9]{64}$/.test(revision) || observed.revision!==revision) throw Error('Живая редакция отличается от указанной.');
  const status=String(observed.row.data[fields.status] ?? '');
  const feedback=String(observed.row.data[fields.feedback] ?? '');
  const matching=[r.compensation,r.claim,r.open].filter((op):op is Op=>!!op && !!op.sent && !op.confirmed &&
    op.targetStatus===status && !!op.targetBlock && !!feedbackBlock(feedback,r,op.targetBlock));
  if (matching.length>1) throw Error('Несколько операций претендуют на одну строку.');
  const original=matching[0]?.targetBlock ?? r.block;
  if (original) {
    if (!feedbackBlock(feedback,r,original) || !matching.length && status!==r.status) throw Error('Чужой статус или маркер новой редакции.');
    mergeFeedback(feedback,{...r,block:original},original);
  } else if (status!=='' || /\[Кампания |(^|\n)op=[\da-f-]+; rev=/.test(feedback)) {
    throw Error('Чужой статус или маркер новой редакции.');
  }
  if (r.registration?.sent && !r.registryUuid) {
    const matches=(await c.getClient().readTable(c.baseline.tables.webPc)).filter(row=>row.data[fields.id]===r.testId);
    if (!r.registrationData || matches.length!==1 || !registryMatches(c.baseline.tables.webPc,matches[0].data,r.registrationData))
      throw Error('Сначала сверить неизвестный исход предыдущей регистрации.');
    r.registryUuid=matches[0].id; r.registeredFields=r.registrationData; c.save();
  }
  if (w.agent?.sent && !w.agentDocId) throw Error('Сначала сверить неизвестный исход создания журнала.');
  const last=await manual(c,r);
  if (last.revision!==revision || last.row.data[fields.status]!==observed.row.data[fields.status] ||
      !sameFeedback(last.row.data[fields.feedback],observed.row.data[fields.feedback],r,original)) throw Error('Строка изменилась во время сверки владельца.');
  if (matching.length) {
    const op=matching[0]; r.status=status; r.previousBlock=r.block; r.block=op.targetBlock; op.confirmed=true;
  }
  const requested=observed.row.data[field(c.baseline.tables.input,'Вид')];
  if (r.kind && requested!=='auto' && requested!==r.kind) throw Error('Изменён вид теста, требуется сверка сохранённого резерва.');
  (r.history ??=[]).push({sourceRevision:r.sourceRevision,registryUuid:r.registryUuid,testId:r.testId,testedSha:r.testedSha,
    status:r.status,open:{...r.open},claim:r.claim,registration:r.registration,terminal:r.terminal,runDocId:r.runDocId,agentDocId:w.agentDocId,
    agentOperation:w.agent?.id,agentName:w.agentName,review:w.solVerdict,previousFields:r.registeredFields,previousGit:r.gitUrl});
  r.initialRevision ??= r.sourceRevision; r.sourceRevision=revision; r.claim=operation(); r.claimFrom=status || undefined;
  r.terminal=undefined; r.registration=undefined; r.fileSha256=undefined; r.priorRuns=w.runs.map(x=>x.operationId);
  r.agentDocId=undefined; r.runDocId=undefined; r.operationId=undefined; r.testedSha=undefined; r.recheckRevision=undefined; r.compensation=undefined;
  w.closeRequested=false; w.currentClose=undefined; w.solVerdict=undefined; w.review=undefined; w.reviewDigest=undefined; w.testedSha=undefined;
  if (w.agentDocId) w.startedAt=new Date().toISOString();
  w.agentDocId=undefined; w.agent=undefined; w.agentBody=undefined; w.reason=undefined;
  w.agentName=undefined; w.agentFinishedAt=undefined;
  c.save();
}
async function advanceSource(c: Work, w: Wave, r: Item, action: Request['action']) {
  if (r.compensation?.sent && !r.compensation.confirmed && ['attach-run','close','sync-pending'].includes(action)) {
    const {row}=await manual(c,r), op=r.compensation;
    if (op.targetBlock && row.data[fields.status]===op.targetStatus && feedbackBlock(String(row.data[fields.feedback]),r,op.targetBlock)) {
      mergeFeedback(row.data[fields.feedback],{...r,block:op.targetBlock},op.targetBlock);
      r.previousBlock=r.block; r.block=op.targetBlock; r.status=op.targetStatus; op.confirmed=true; c.save();
    }
  }
  if (r.terminal?.confirmed || r.open.confirmed && (!r.claim || r.claim.confirmed) && (!r.registration || r.registration.confirmed)) {
    if (['open','claim','register'].includes(action)) {
      await ownedRow(c,r);
      if (action==='register') {
        if (!r.registration?.confirmed || !r.registryUuid || !r.registeredFields || !r.testId || !r.kind || !r.file || !r.fileSha256)
          throw Error('Отсутствует подтверждённая регистрация '+r.sourceUuid);
        const rows=await c.getClient().readTable(c.baseline.tables.webPc);
        const found=rows.filter(row=>row.data[fields.id]===r.testId);
        if (found.length!==1 || found[0].id!==r.registryUuid || !registryMatches(c.baseline.tables.webPc,found[0].data,r.registeredFields))
          throw Error('Реестр изменился после регистрации '+r.testId);
        bindCatalog(c.ctx.root,{id:r.testId,role:r.kind,file:r.file,sourceSha256:r.fileSha256,sourceUuid:r.sourceUuid,registryRowId:r.registryUuid},true);
        await ownedRow(c,r);
      }
    }
    return;
  }
  const client = c.getClient(), table = c.baseline.tables.input;
  if (!r.open.confirmed) {
    // Juxt has no compare-and-swap. A server-owned status alone cannot identify the operation.
    await transition(c,r,r.open,'','Новое','Волна '+w.waveId+'.');
  }
  if (r.claim && !r.claim.confirmed) {
    if (r.kind && !r.testId) {
      await ownedRow(c,r);
      const registry = await client.readTable(c.baseline.tables.webPc);
      await ownedRow(c,r);
      r.testId = await reserveTestId(c.ctx.directory,r.sourceUuid,r.kind,registry.map(x=>String(x.data[fields.id])));
      c.save();
    }
    const text = 'Волна ' + w.waveId + '. В работе. ' + (r.testId ? 'Готовится ' + r.testId : r.blockedReason);
    await transition(c,r,r.claim,r.claimFrom ?? 'Новое','В работе',text);
  }
  if (!r.registration || r.registration.confirmed) return;
  if (!r.testId || !r.kind || !r.file) throw Error('Ожидает ID и исполняемый файл.');
  const digest = inspectFile(c.ctx.root,r.testId,r.kind,r.file,r.sourceUuid);
  if (r.fileSha256 && r.fileSha256 !== digest) throw Error('Файл изменился после намерения регистрации.');
  r.fileSha256 = digest; c.save();
  const latest = await ownedRow(c,r);
  const registry = c.baseline.tables.webPc;
  const data = Object.fromEntries(authors.map(a=>[field(registry,a), a === 'Вид' ? r.kind : latest.row.data[field(table,a)] ?? '']));
  data[fields.id] = r.testId;
  const find = async (allowPrior=false) => {
    const matches = (await client.readTable(registry)).filter(row=>row.data[fields.id] === r.testId);
    if (matches.length > 1 || matches.length && !registryMatches(registry,matches[0].data,data) &&
      !(allowPrior && matches[0].id===r.registryUuid && r.registeredFields && registryMatches(registry,matches[0].data,r.registeredFields))) throw Error('Коллизия ID или правка полей в реестре ' + r.testId);
    return matches[0];
  };
  let found = await find(true);
  if (found && r.registryUuid===found.id && r.registeredFields && !registryMatches(registry,found.data,data)) {
    const changes=Object.fromEntries(Object.entries(data).filter(([key,val])=>key!==fields.id && !registryFieldMatches(registry,key,found.data[key],val)));
    await ownedRow(c,r);
    r.registrationData=data; r.registration.sent=true; c.save();
    await client.updateRegistryAuthors(registry,found.id,changes);
    found=await find();
  }
  if (!found) {
    if (r.registration.sent) throw Error('Исход создания записи неизвестен. Сверить резерв ' + r.testId);
    await ownedRow(c,r);
    r.registrationData=data; r.registration.sent = true; c.save();
    try { r.registryUuid = await client.createRegistry(registry,data); c.save(); }
    catch(error) { if (error instanceof JuxtAccessDenied) { r.registration.sent=false; c.save(); } throw error; }
    found = await find();
  } else if (!r.registration.sent && found.id!==r.registryUuid) throw Error('ID занят внешним владельцем до запроса регистрации.');
  if (!found || !isRowId(found.id) || r.registryUuid && r.registryUuid !== found.id) throw Error('Не подтверждён серверный UUID.');
  r.registryUuid=found.id; r.registeredFields=data; c.save();
  await ownedRow(c,r);
  bindCatalog(c.ctx.root,{id:r.testId,role:r.kind,file:r.file,sourceSha256:digest,sourceUuid:r.sourceUuid,registryRowId:found.id},false,r.catalogDigest);
  r.catalogDigest=digest; r.registeredFields=data; c.save();
  if (c.ctx.refreshBinding) {
    r.runnerSnapshot = await c.ctx.refreshBinding(r.testId, found.id);
    if (!r.runnerSnapshot) throw Error('Снимок Runner не подтвердил UUID ' + r.testId);
  }
  const confirmed=await find();
  if (confirmed?.id!==r.registryUuid) throw Error('Не подтверждена последняя сверка реестра '+r.testId);
  await ownedRow(c,r);
  r.registration.confirmed=true; c.save();
}

function includesLinks(actual: ReturnType<typeof referenceLinks>, expected: ReturnType<typeof referenceLinks>) {
  return expected.every(link=>actual.some(candidate=>candidate.id===link.id && candidate.label===link.label));
}

async function transition(c: Work, r: Item, op: Op, before: string, after: string, message: string, link = false, verifyDependencies?: () => Promise<void>) {
  const client = c.getClient();
  const actual = await manual(c,r);
  const block = marker(r,op,message);
  // If a process died after the write, preserve enough information to recognize/retract its exact block.
  if (actual.revision !== r.sourceRevision) {
    if (op===r.terminal && op.sent) await reconcileConflict(c,r,actual.row,actual.revision,after,block);
    validateRevision(r,actual.revision);
  }
  const current = actual.row.data, status = current[fields.status] ?? '';
  const text = mergeFeedback(current[fields.feedback],r,block);
  const replay = op.sent && status===after;
  const data: Row['data'] = { [fields.status]:after, [fields.feedback]:text };
  if (link) {
    const links = referenceLinks(current[fields.links]);
    const owned = { id:r.registryUuid!, label:r.testId! };
    const registry = await client.readTable(c.baseline.tables.webPc);
    for (const l of [...links,owned])
      if (!registry.some(x=>x.id===l.id && x.data[fields.id]===l.label)) throw Error('Связь не подтверждается по UUID и ID.');
    const required = op.targetLinks ?? [owned];
    if (replay && (!includesLinks(links,required) || !includesLinks(links,[owned])))
      throw Error('Не подтверждены сохранённые связи 3288 → 3282 '+r.testId);
    data[fields.links] = includesLinks(links,[owned]) ? links : [...links,owned];
  }
  const { [fields.links]: expectedLinks, ...expectedFields } = data;
  if (!(replay && sameFields(current,expectedFields,r,block))) {
    if (replay && op===r.terminal) throw Error('Изменился подтверждённый итог строки.');
    if (status!==before || r.block && !feedbackBlock(String(current[fields.feedback]),r,r.block)) throw Error('Сменился статус или владелец строки.');
    // Recheck after reading any references, immediately before the single partial status/feedback patch.
    await verifyDependencies?.();
    const last = await manual(c,r);
    validateRevision(r,last.revision);
    if (!(isDeepStrictEqual(last.row.data,current) ||
      last.row.data[fields.feedback] !== current[fields.feedback] &&
      sameFeedback(last.row.data[fields.feedback],current[fields.feedback],r,block) &&
      isDeepStrictEqual({...last.row.data,[fields.feedback]:current[fields.feedback]},current))) throw Error('Строка изменилась перед записью. Сверить повторно.');
    op.sent=true; op.targetStatus=after; op.targetBlock=block;
    if (link) op.targetLinks=referenceLinks(data[fields.links]);
    c.save();
    await client.patch(DOC.input,r.sourceUuid,data);
  }
  const observed = await manual(c,r);
  if (observed.revision !== r.sourceRevision) {
    if (op===r.terminal) await reconcileConflict(c,r,observed.row,observed.revision,after,block);
    validateRevision(r,observed.revision);
  }
  if (!sameFields(observed.row.data,expectedFields,r,block) ||
      link && !includesLinks(referenceLinks(observed.row.data[fields.links]),referenceLinks(expectedLinks)))
    throw Error('Juxt не подтвердил записанные поля.');
  if (verifyDependencies) {
    try { await verifyDependencies(); }
    catch (error) {
      await reopenTerminal(c,r,observed.row,after,block,'Требуется повторная сверка доказательств. '+scrub(error));
      throw error;
    }
  }
  r.previousBlock=r.block; r.block=block; r.status=after; op.confirmed=true; c.save();
}

async function reconcileConflict(c: Work,r: Item,row: Row,revision: string,status: string,block: string) {
  r.recheckRevision=revision; c.save();
  await reopenTerminal(c,r,row,status,block,'Автор изменил сценарий. Требуется повторная проверка редакции ' + revision.slice(0,16));
}
async function reopenTerminal(c:Work,r:Item,row:Row,status:string,block:string,reason:string) {
  const latest = await manual(c,r);
  if (row.data[fields.status]!==status || latest.row.data[fields.status]!==status ||
    !feedbackBlock(String(latest.row.data[fields.feedback]),r,block)) return;
  if (!r.compensation || r.compensation.confirmed) r.compensation=operation();
  const replacement = marker(r,r.compensation,reason);
  const feedback = mergeFeedback(latest.row.data[fields.feedback],{...r,block},replacement);
  r.compensation.targetStatus='В работе'; r.compensation.targetBlock=replacement; r.compensation.sent=true; c.save();
  await c.getClient().patch(DOC.input,r.sourceUuid,{[fields.status]:'В работе',[fields.feedback]:feedback});
  const checked = await manual(c,r);
  if (checked.row.data[fields.status]!=='В работе' || !feedbackBlock(String(checked.row.data[fields.feedback]),r,replacement))
    throw Error('Исход восстановления после авторской правки неизвестен.');
  r.status='В работе'; r.previousBlock=block; r.block=replacement; r.compensation.confirmed=true; c.save();
}


function lastAttempt(result: RunResult,id: string) {
  return Math.max(-Infinity,...Object.values(result.tests[id] ?? {}).flatMap(t=>{
    const a=t.attempts.at(-1);
    return a && ['passed','failed','timedOut'].includes(t.status) ? [Date.parse(a.startTime)+a.ms] : [];
  }));
}
async function historicalGitLink(c: Work, w: Wave, r: Item, run: RunEvidence, result: RunResult) {
  if (!r.testId || !r.registryUuid || !r.file || !r.fileSha256 || !r.kind || !fullSha(run.sha))
    throw Error('Нет привязки для архивного Git code.');
  bindCatalog(c.ctx.root,{id:r.testId,role:r.kind,file:r.file,sourceSha256:r.fileSha256,registryRowId:r.registryUuid,sourceUuid:r.sourceUuid},true);
  const manifest = w.proofs?.[run.sha] ?? legacyProof(c.ctx.directory,w.proof,run.sha);
  const url = await c.ctx.gitFile!(run.sha,r.file,r.fileSha256,manifest ? proofFor(manifest,r.testId) : undefined);
  const row=await c.getClient().readRow(c.baseline.tables.webPc,r.registryUuid);
  if (row.data[fields.id]!==r.testId) throw Error('UUID указывает на другой ID.');
  const expected=historicalCompletedRows(result).find(update=>update.id===r.testId);
  if (!expected || await c.getClient().inspectHistoricalResult(expected)!=='confirmed')
    throw Error('Расходятся исторический исход, браузер или дата '+r.testId);
  const at = row.data[fields.at];
  if (typeof at!=='string' || Date.parse(at)!==lastAttempt(result,r.testId) || row.data[fields.git]!==url || r.gitUrl!==url)
    throw Error('Исторический Git code или результат не подтверждён '+r.testId);
  await ownedRow(c,r,true);
}

function receiptSha(path: string) {
  const manifest = json(path);
  const first = manifest.files ? Object.keys(manifest.files)[0] : undefined;
  const url = first ? json(proofFor(path,first)).url : manifest.url;
  return typeof url === 'string' ? /^https:\/\/github\.com\/tivan-test\/R7-Autotests4\.0\/blob\/([0-9a-f]{40})\//.exec(url)?.[1] : undefined;
}

function legacyProof(directory: string,path: string | undefined,sha: string) {
  if (!path) return undefined;
  const original = basename(dirname(path));
  if (fullSha(original) && path === join(directory,'github-proofs',original,'manifest.json')) {
    const candidate = join(directory,'github-proofs',sha,'manifest.json');
    return existsSync(candidate) ? candidate : undefined;
  }
  return receiptSha(path) === sha ? path : undefined;
}

function proofFor(path: string,id: string) {
  const doc = json(path);
  return doc.files ? resolve(dirname(path), doc.files[id] ?? wait('В пакете доказательств отсутствует ' + id)) : path;
}
async function advanceHistoricalRun(c: Work, wave: Wave, run: RunEvidence) {
  const info = execution(c.ctx.root, wave, run);
  if (info.kind !== 'legacy') throw Error('Ожидался исторический результат Runner.');
  const { result, dir, record } = info;
  const client = c.getClient();
  if (run.published) {
    const receipt = readPublication(dir, result, record.resultSha256);
    if (!receipt.published || receipt.docId !== run.docId ||
        receipt.reportSha256 !== record.reportSha256 ||
        await findCompletedRunReport(client, dir, result) !== run.docId)
      throw Error('Не подтверждён исторический журнал Runner.');
    return;
  }
  const published = await publishSaved(dir, client, undefined, { binding: { kind:'legacy', operationId: record.operationId,
    resultSha256: record.resultSha256, reportSha256: record.reportSha256 } });
  const current = execution(c.ctx.root, wave, run);
  const receipt = readPublication(dir, current.result, record.resultSha256);
  if (receipt.reportSha256 !== record.reportSha256) throw Error('Сохранённое исполнение Runner изменилось.');
  if (!receipt.docId || receipt.journal !== published.url) throw Error('Runner не подтвердил исторический журнал.');
  if (run.docId !== receipt.docId || run.published !== receipt.published) {
    run.docId = receipt.docId;
    run.published = receipt.published;
    c.save();
  }
}
function validateReview(ctx: Context,w: Wave) {
  if (!w.review || !w.reviewDigest) throw Error('Ожидает независимое ревью Sol.');
  const bytes=readFileSync(w.review);
  if (hash(bytes)!==w.reviewDigest) throw Error('Сохранённое независимое ревью изменилось.');
  const review: Review=JSON.parse(bytes.toString('utf8'));
  if (review.model!=='gpt-6.2-sol' || review.campaignId!==ctx.campaignId || review.waveId!==w.waveId ||
    review.specification!=='accepted' || review.quality!=='accepted' || !Array.isArray(review.rows) ||
    review.rows.length!==w.rows.length || new Set(review.rows.map(row=>row.sourceUuid)).size!==w.rows.length)
    throw Error('Нет двух принятых вердиктов Sol по каждому UUID волны.');
  for (const r of w.rows) {
    const verdict=review.rows.find(s=>s.sourceUuid===r.sourceUuid);
    if (!r.claim?.confirmed || !verdict || verdict.sourceRevision!==r.sourceRevision ||
      (r.blockedReason ? verdict.disposition!=='blocked' || !!r.testId :
       !r.registryUuid || !r.fileSha256 || !fullSha(review.testedSha) || verdict.fileSha256!==r.fileSha256 ||
         !['automated','product-failure'].includes(verdict.disposition))) throw Error('Ревью или доказательства не совпадают для ' + r.sourceUuid);
  }
  return review;
}
async function snapshotSourceRevision(baseline: Baseline, r: Item, result: RunResultV2) {
  const snapshot = await readExecutionSnapshot(result);
  if (!snapshot || result.registry.uncheckedIds.includes(r.testId!)) return;
  const rows = snapshot.webPc.rows.filter(row => row.data[fields.id] === r.testId);
  if (rows.length !== 1 || rows[0].id !== r.registryUuid) return;
  const source = snapshot.input.rows.find(row => row.id === r.sourceUuid);
  if (!source) return;
  const diff = compareCampaignInput(baseline, { ...snapshot.input, rows: [source] });
  return diff.changedRevisions.find(change => change.sourceUuid === r.sourceUuid)?.after ??
    baseline.sources.find(row => row.sourceUuid === r.sourceUuid)?.sourceRevision;
}

function checkSourceFile(ctx: Context, r: Item) {
  const { testId, kind, file, sourceUuid, fileSha256, registryUuid } = r;
  if (!r.registration?.confirmed || !testId || !kind || !file || !fileSha256 || !registryUuid ||
      inspectFile(ctx.root, testId, kind, file, sourceUuid) !== fileSha256) {
    throw new SourceConflict('Изменились каталог, файл или привязка участника '+sourceUuid);
  }
  bindCatalog(ctx.root, { id:testId, role:kind, file, sourceSha256:fileSha256, registryRowId:registryUuid, sourceUuid }, true);
}

async function currentOwner(c: Work, r: Item, result: RunResultV2) {
  if (r.priorRuns?.includes(result.operationId) ||
      await snapshotSourceRevision(c.baseline,r,result) !== r.sourceRevision)
    throw new CurrentRowDeferred('Снимок исполнения не подтверждает текущую авторскую редакцию '+r.sourceUuid);
  await readRegisteredRegistryRow(c,r);
  await ownedRow(c, r, true);
  checkSourceFile(c.ctx, r);
}

async function inspectParticipantPairs(c: Work, row: Item, info: CurrentExecution, pairs: readonly PublicationPairKey[]) {
  const change = row.gitChange?.after ? confirmedGitChange(row,await readGitLink(c,row)) : undefined;
  const report = await inspectSavedPublication(info.dir,c.getClient(),{
    binding:currentBinding(info), pairs, guard:(_id,result)=>currentOwner(c,row,result), relatedChange:change,
  });
  const drift = report.pairs.find(pair=>!pair.current && !pair.newer);
  if (drift) throw Error('Расходится результат '+row.testId+' · '+drift.receipt.browser+' — '+drift.reason);
}

async function advanceCurrentRun(c: Work, w: Wave, run: RunEvidence, info: CurrentExecution) {
  const owner = (id: string) => {
    const row = w.rows.find(row => row.testId === id);
    if (!row || !info.result.expected.some(pair => pair.id === id)) throw Error('ID отсутствует в плане участника.');
    return currentOwner(c,row,info.result);
  };
  const binding = currentBinding(info);
  const previous = readPublication(info.dir, info.result, run.resultSha256);
  if (previous.published && previous.docId === run.docId &&
      previous.pairs?.every(pair => pair.state === 'confirmed' || pair.state === 'newer')) {
    let inspected = false;
    for (const row of w.rows) {
      const pairs = previous.pairs.filter(pair=>pair.id===row.testId).map(({ id,uuid,browser })=>({ id,uuid:uuid!,browser }));
      if (!pairs.length || row.priorRuns?.includes(info.result.operationId)) continue;
      const revision = await snapshotSourceRevision(c.baseline,row,info.result);
      if (revision !== undefined && revision !== row.sourceRevision) continue;
      await inspectParticipantPairs(c,row,info,pairs);
      inspected = true;
    }
    if (!inspected) await inspectSavedPublication(info.dir,c.getClient(),{ binding,pairs:[] });
    return;
  }
  const outcome = await publishSaved(info.dir, c.getClient(), owner, { binding });
  const current = execution(c.ctx.root, w, run);
  const receipt = readPublication(info.dir, current.result, run.resultSha256);
  if (!receipt.published || receipt.journal !== outcome.url || receipt.reportSha256 !== run.reportSha256 || outcome.historical)
    throw Error('Runner не подтвердил текущий журнал.');
  if (run.docId !== receipt.docId || run.published !== receipt.published ||
      !isDeepStrictEqual(run.deferred, outcome.deferred) || !isDeepStrictEqual(run.newer, outcome.newer)) {
    Object.assign(run, { docId:receipt.docId, published:receipt.published, deferred:outcome.deferred, newer:outcome.newer });
    c.save();
  }
  if (Object.keys(outcome.deferred).length) throw Error(Object.entries(outcome.deferred)
    .map(([pair, reason]) => pair + ' — ' + reason).join('. '));
}

type Observation = {
  run: CurrentExecution; browser: BrowserId; test: BrowserResultV2; time: number; sourceRevision?: string;
};
type Decision = {
  status: string; text: string; journals: Map<CurrentExecution, PublicationPairKey[]>; support: Set<Observation>;
  sha?: string; operationId?: string;
};

function requireCleanPair(obs: Observation, row: Item, sha: string) {
  const { run, browser, test, sourceRevision } = obs;
  const result = run.result;
  if (sourceRevision !== row.sourceRevision || result.codeRevision !== sha || !result.finished || result.signal ||
      !['passed','failed'].includes(test.classification.outcome) || test.attempts.some(attempt => attempt.cleanupErrors.length)) {
    throw Error('Ожидает чистую проверку '+row.testId+' · '+browser);
  }
  const problem = savedPairCurrentProblem(result, row.testId!, browser);
  if (problem) throw Error(row.testId+' · '+browser+' — '+problem);
  const setupProject = setupProjectName(browser);
  const setup = result.tests[result.setupId][setupProject];
  if (setup.classification.outcome !== 'passed' || setup.attempts.some(attempt => attempt.cleanupErrors.length) ||
      !setup.classification.endedAt || Date.parse(setup.classification.endedAt) > Date.parse(test.attempts[0].startTime) ||
      savedPairCurrentProblem(result, result.setupId, setupProject)) {
    throw Error('Ожидает подтверждённую подготовку '+row.testId+' · '+browser);
  }
}

async function runObservations(ctx: Context, baseline: Baseline, w: Wave, r: Item) {
  const runs = currentExecutions(ctx.root,w).filter(run => run.record.ids.includes(r.testId!) &&
    !r.priorRuns?.includes(run.result.operationId));
  return Promise.all(runs.map(async run => ({ run, revision:await snapshotSourceRevision(baseline,r,run.result) })));
}

function observedPairs(sources: Awaited<ReturnType<typeof runObservations>>, row: Item): Observation[] {
  return sources.flatMap(({ run, revision }) => {
    if (revision !== undefined && revision !== row.sourceRevision) return [];
    return run.result.expected.filter(pair => pair.id === row.testId).map(({ id, project }) => {
      const test = run.result.tests[id][project];
      return { run, browser:test.requestedBrowser!, test, time:Date.parse(test.classification.endedAt ?? run.result.finishedAt),
        sourceRevision:revision };
    });
  });
}

async function classify(ctx: Context, baseline: Baseline, w: Wave, review: Review, r: Item): Promise<Decision> {
  const journals: Decision['journals'] = new Map(), support: Decision['support'] = new Set();
  if (r.blockedReason) return { status:'Ошибка', text:r.blockedReason, journals, support };
  const id = r.testId!, sha = review.testedSha!;
  checkSourceFile(ctx, r);
  const participants = w.rows.filter(row => !row.blockedReason);
  const sources = await runObservations(ctx,baseline,w,r);
  const official = sources.filter(({ run, revision }) => revision === r.sourceRevision && run.result.codeRevision === sha &&
    run.record.ids.length === participants.length && participants.every(row => row.testId && run.record.ids.includes(row.testId)));
  if (!official.length) throw Error('Ожидает общий запуск всех ID на SHA Sol.');
  const required = new Map<BrowserId, number>();
  for (const { run } of official) {
    journals.set(run, []);
    for (const pair of Object.values(run.result.tests[id]).filter(test => !test.outsidePlan)) {
      const browser = pair.requestedBrowser!;
      required.set(browser, Math.min(required.get(browser) ?? Infinity,
        Date.parse(pair.classification.endedAt ?? run.result.finishedAt)));
    }
  }
  const observations = observedPairs(sources,r).filter(({ test, browser }) => {
    const confirmed = test.attempts.at(-1)?.evidence?.revision.confirmed;
    return required.has(browser) && (!confirmed || confirmed === sha);
  });
  const current = [...required].map(([browser, cutoff]) => {
    const candidates = observations.filter(obs => obs.browser === browser && obs.time >= cutoff)
      .sort((a,b) => b.time - a.time);
    if (!candidates.length || candidates[1]?.time === candidates[0].time)
      throw Error('Нельзя однозначно определить последнюю попытку '+id+' · '+browser);
    const latest = candidates[0];
    requireCleanPair(latest, r, sha);
    support.add(latest);
    const { run } = latest;
    journals.set(run, [...(journals.get(run) ?? []), { id, uuid:r.registryUuid!, browser }]);
    return latest;
  });
  const bad = current.filter(obs => obs.test.classification.outcome === 'failed');
  const verdict = review.rows.find(row => row.sourceUuid === r.sourceUuid)!;
  if (verdict.disposition !== (bad.length ? 'product-failure' : 'automated'))
    throw Error('Требуется подтверждение исхода Sol для '+id);
  const outcome = current.map(obs => {
    if (obs.test.classification.outcome === 'passed') return obs.browser+' — прошёл с первой попытки.';
    const failed = obs.test.attempts.at(-1)!;
    const expectation = failed.expectation || obs.test.expectation;
    if (!failed.step || !expectation || !failed.error) throw Error('Нет шага, ожидания или факта для '+id);
    const keys = new Set<string>();
    const candidates = [obs, ...observations.filter(other => other !== obs && other.browser === obs.browser &&
      other.time < obs.time && other.test.classification.outcome === 'failed').sort((a,b) => b.time - a.time)];
    for (const candidate of candidates) {
      try { requireCleanPair(candidate, r, sha); }
      catch { continue; }
      for (const attempt of candidate.test.attempts) {
        const key = observedAttemptKey(candidate.run.result.operationId, candidate.browser, attempt);
        if (key && ['failed','timedOut'].includes(attempt.status) && attempt.step === failed.step &&
            (attempt.expectation || candidate.test.expectation) === expectation && attempt.error === failed.error) {
          keys.add(key);
          support.add(candidate);
          if (!journals.has(candidate.run)) journals.set(candidate.run, []);
        }
      }
      if (keys.size >= 2) break;
    }
    if (keys.size < 2) throw Error('Ожидает воспроизведения продуктового падения '+id+' · '+obs.browser);
    return obs.browser+' — '+failed.step+'. Ожидание: '+expectation+'. Факт: '+scrub(failed.error).slice(0,350);
  }).join(' ');
  const primary = current.slice().sort((a,b) => b.time-a.time || a.browser.localeCompare(b.browser))[0];
  return { status:bad.length ? 'Ошибка' : 'Готово', text:id+' · '+outcome, journals, support, sha, operationId:primary.run.result.operationId };
}

async function reviewedSha(ctx: Context, baseline: Baseline, w: Wave, sha: string, operationId?: string) {
  const review = validateReview(ctx,w);
  if (review.testedSha !== sha) throw Error('Испытанный SHA расходится с одобренной редакцией.');
  const rows = w.rows.filter(row => !row.blockedReason);
  const decisions = await Promise.all(rows.map(async row => [row, await classify(ctx,baseline,w,review,row)] as const));
  if (!decisions.length || operationId && !decisions.some(([, decision]) =>
      [...decision.support].some(obs => obs.run.result.operationId === operationId)))
    throw Error('Нет текущего подтверждённого исполнения на одобренном SHA.');
  return decisions;
}

async function verifyDecision(c: Work, w: Wave, r: Item, decision: Decision, relatedChange?: RelatedRegistryChange) {
  await ownedRow(c,r,true);
  const docIds = new Map<string, number>();
  let row: RegistryRow | undefined;
  if (!decision.sha) return { docIds, row };
  for (const [run, pairs] of decision.journals) {
    const current = execution(c.ctx.root, w, w.runs.find(item => item.operationId === run.result.operationId)!);
    if (current.kind !== 'v2') throw Error('Текущий архив заменён историческим.');
    const { docId, pairs: checked } = await inspectSavedPublication(current.dir, c.getClient(), {
      binding: currentBinding(run), pairs, guard: (_id,result) => currentOwner(c,r,result), relatedChange,
    });
    for (const pair of checked) {
      if (!pair.current || !pair.row) throw Error('Расходится результат '+pair.receipt.id+' · '+pair.receipt.browser+' — '+pair.reason);
      if (row && !isDeepStrictEqual(row,pair.row)) throw Error('Строка реестра изменилась между сверками браузеров.');
      row=pair.row;
    }
    docIds.set(run.result.operationId, docId);
  }
  for (const evidence of decision.support) {
    await currentOwner(c,r,evidence.run.result);
    requireCleanPair(evidence,r,decision.sha);
  }
  await ownedRow(c,r,true);
  return { docIds, row };
}

async function readRegisteredRegistryRow(c: Work, r: Item) {
  const row=await c.getClient().readRow(c.baseline.tables.webPc,r.registryUuid!);
  if (row.data[fields.id]!==r.testId || !r.registeredFields ||
      !registryMatches(c.baseline.tables.webPc,row.data,r.registeredFields)) {
    throw new SourceConflict('Изменились UUID, ID или авторские поля реестра '+r.testId);
  }
  return row;
}

async function readGitLink(c: Work, r: Item) {
  return (await readRegisteredRegistryRow(c,r)).data[fields.git];
}

function confirmedGitChange(row: Item, git: unknown): RelatedRegistryChange | undefined {
  const change = row.gitChange;
  if (change?.after && git === change.url) return { before:change.before, after:change.after };
}

async function gitLink(c: Work, w: Wave, r: Item, decision: Decision, verify = false) {
  if (!decision.sha) {
    await ownedRow(c,r,true);
    return decision.text;
  }
  const sha = decision.sha;
  const old = await readGitLink(c,r);
  if (r.gitChange && !r.gitChange.after && old === r.gitChange.url)
    throw new CurrentRowDeferred('Не подтверждена серверная редакция записи Git code после потери ответа.');
  let relatedChange = confirmedGitChange(r,old);
  const proof = w.proofReviews?.[sha] === w.reviewDigest ? w.proofs?.[sha] : undefined;
  const before = await verifyDecision(c,w,r,decision,relatedChange);
  const url = await c.ctx.gitFile!(sha,r.file!,r.fileSha256!,proof ? proofFor(proof,r.testId!) : undefined);
  if (verify && (old !== url || r.gitUrl !== url || r.testedSha !== sha || r.operationId !== decision.operationId))
    throw Error('Git code или сохранённая привязка изменились '+r.testId);
  let acknowledged: RegistryRow | undefined;
  if (old!==url) {
    if (old && old!==r.gitUrl) throw Error('Git code изменён или не подтверждён '+r.testId);
    const prepared=await verifyDecision(c,w,r,decision,relatedChange);
    const client=c.getClient();
    const schema=await client.checkRegistry();
    const target={ id:r.testId!, uuid:r.registryUuid! };
    const latest=await client.inspectResult(target,schema);
    if (!prepared.row || !isDeepStrictEqual(latest,prepared.row)) throw Error('Реестр изменился перед записью Git code '+r.testId);
    await ownedRow(c,r);
    if (await readGitLink(c,r)!==old) throw Error('Git code изменился перед записью '+r.testId);
    checkSourceFile(c.ctx,r);
    if (r.gitChange?.url !== url) r.gitOperation=randomUUID();
    r.gitChange={ before:latest, url, sha };
    c.save();
    await client.patch(DOC.webPc,r.registryUuid!,{[fields.git]:url});
    acknowledged=await client.inspectResult(target,schema);
    if (!isDeepStrictEqual(latest.values,acknowledged.values) ||
        latest.updatedAt && (!acknowledged.updatedAt || Date.parse(acknowledged.updatedAt)<Date.parse(latest.updatedAt)))
      throw new CurrentRowDeferred('Чтение после записи Git code не подтвердило прежние поля Runner.');
    relatedChange={ before:latest, after:acknowledged };
  }
  if (await readGitLink(c,r)!==url) throw Error('Чтение Git code не подтвердило значение.');
  const checked=await verifyDecision(c,w,r,decision,relatedChange);
  if (acknowledged && !isDeepStrictEqual(checked.row,acknowledged) ||
      !isDeepStrictEqual(checked.docIds,before.docIds) || await readGitLink(c,r)!==url)
    throw Error('Git code или журналы изменились при сверке.');
  await ownedRow(c,r,true);
  if (!verify) {
    if (acknowledged) r.gitChange!.after=acknowledged;
    r.gitUrl=url; r.testedSha=sha; r.operationId=decision.operationId; r.runDocId=checked.docIds.get(decision.operationId!);
    c.save();
  }
  return decision.text+' Прогон '+[...checked.docIds.values()].map(journalUrl).join(' · ');
}

async function closeWave(c: Work,w: Wave,problems: string[]) {
  const review=validateReview(c.ctx,w);
  w.solVerdict=review; w.testedSha=review.testedSha ?? undefined; c.save();
  const decisions = new Map<string, { evidence:Decision; text:string }>();
  const conflicts = new Map<string,string>();
  const defer=(r:Item,error:unknown)=>{
    r.reason=scrub(error);
    problems.push(r.sourceUuid+': '+r.reason);
    if (error instanceof SourceConflict) {
      conflicts.set(r.sourceUuid,'Ожидает сверки. '+r.reason);
      if (r.terminal) r.terminal.confirmed=false;
    }
  };
  for (const r of w.rows) {
    try {
      const live=await manual(c,r);
      if (live.revision!==r.sourceRevision && r.terminal?.sent && r.terminal.targetBlock && r.terminal.targetStatus)
        await reconcileConflict(c,r,live.row,live.revision,r.terminal.targetStatus,r.terminal.targetBlock);
      requireOwner(r,live,true);
      const evidence=await classify(c.ctx,c.baseline,w,review,r);
      const text=await gitLink(c,w,r,evidence,!!w.agent?.sent);
      decisions.set(r.sourceUuid,{ evidence,text });
    }
    catch(error) { defer(r,error); }
  }
  let name=savedAgentReportName(c.ctx.campaignId,w);
  w.agent ??= operation(); c.save();
  const rowLine=(r:Item,outcome:string)=>'- '+r.sourceUuid+' · '+r.sourceRevision.slice(0,16)+' · '+(r.file ?? 'без файла')+' · '+outcome+
    (r.gitUrl?' · '+r.gitUrl:'');
  const reportBody=()=>{
    if (!decisions.size || decisions.size+conflicts.size!==w.rows.length) throw Error('Для итогового журнала требуются исходы всех UUID волны.');
    return ['# '+name,'','Исполнитель Codex. Sol gpt-6.2-sol принял соответствие и качество.',
      'Сверка выполнена до записи итоговых статусов. Подтверждённые переходы и поздние конфликты учитываются по UUID в ведомости кампании.',
      'Испытанный SHA: '+(w.testedSha ?? 'нет исполнимых тестов')+'. Ветка: '+w.remoteRef+'.','',
      ...w.rows.map(r=>rowLine(r,decisions.get(r.sourceUuid)?.text ?? conflicts.get(r.sourceUuid)!)),'','Operation ID: '+w.agent!.id].join('\n');
  };
  // Once sent, the exact saved report identifies a possibly lost creation response.
  let body=w.agent.sent ? w.agentBody ?? wait('Отсутствует сохранённое содержимое отчёта агента.') : reportBody();
  const client=c.getClient();
  let doc=await client.findAgent(name,w.agent.id,body);
  if (!doc) {
    if (w.agent.sent) throw Error('Исход создания отчёта агента неизвестен. Сверить '+w.agent.id);
    for (const r of w.rows) {
      const decision=decisions.get(r.sourceUuid);
      if (!decision) continue;
      try {
        if (await gitLink(c,w,r,decision.evidence,true)!==decision.text) throw Error('Изменились журналы решения.');
      }
      catch(error) { decisions.delete(r.sourceUuid); defer(r,error); }
    }
    // Record the actual completed preparation once, before the document can be created.
    // A sent (including lost-response) operation never receives a new title on retry.
    if (!decisions.size || decisions.size+conflicts.size!==w.rows.length) throw Error('Для итогового журнала требуются исходы всех UUID волны.');
    prepareAgentReportName(w,new Date().toISOString());
    name=savedAgentReportName(c.ctx.campaignId,w);
    body=reportBody();
    w.agentBody=body; w.agent.sent=true; c.save();
    try { w.agentDocId=await client.createAgent(name,body); c.save(); }
    catch(error) { if(error instanceof JuxtAccessDenied){w.agent.sent=false;c.save();} throw error; }
    doc=await client.findAgent(name,w.agent.id,body);
  }
  if (!doc || w.agentDocId && doc!==w.agentDocId) throw Error('Не подтверждён отчёт агента.');
  w.agentDocId=doc; w.agentBody=body; w.agent.sent=true; w.agent.confirmed=true; c.save();
  for (const r of w.rows) {
    const decision=decisions.get(r.sourceUuid);
    if (!decision) continue;
    try {
      if (!body.includes('\n'+rowLine(r,decision.text)+'\n'))
        throw Error('Текущий исход UUID расходится с отправленным отчётом агента. Требуется сверка.');
      r.agentDocId=doc; r.terminal ??= operation(); c.save();
      const verifyDependencies=async()=>{
        if (await client.findAgent(name,w.agent!.id,body)!==doc) throw Error('Содержимое отчёта агента изменилось.');
        if (await gitLink(c,w,r,decision.evidence,true)!==decision.text) throw Error('Изменились журналы решения.');
      };
      await transition(c,r,r.terminal,r.terminal.confirmed ? r.status! : 'В работе',decision.evidence.status,
        'Волна '+w.waveId+' · '+decision.text+' Автоматизация '+journalUrl(doc),!!r.registryUuid,verifyDependencies);
      delete r.reason; c.save();
    } catch(error) {
      if (r.terminal) r.terminal.confirmed=false;
      defer(r,error); c.save();
    }
  }
}
async function auditCurrentPairs(c: Work, w: Wave, r: Item) {
  const sources=await runObservations(c.ctx,c.baseline,w,r);
  const recent=new Map<BrowserId,Observation>();
  for (const obs of observedPairs(sources,r)) {
    const { run,browser }=obs;
    const receipt=readPublication(run.dir,run.result,run.record.resultSha256);
    if (!recordedPublicationPairs(receipt).some(pair=>pair.id===r.testId && pair.uuid===r.registryUuid && pair.browser===browser)) continue;
    const prior=recent.get(browser);
    if (!prior || obs.time > prior.time) recent.set(browser,obs);
  }
  for (const { run,browser } of recent.values()) {
    await inspectParticipantPairs(c,r,run,[{ id:r.testId!, uuid:r.registryUuid!, browser }]);
  }
}

async function auditWave(c: Work,w: Wave) {
  const client=c.getClient();
  if (w.agentDocId) {
    const review=validateReview(c.ctx,w);
    if (w.currentClose) for (const row of w.rows.filter(r=>r.terminal?.confirmed)) {
      const decision=await classify(c.ctx,c.baseline,w,review,row);
      const text=await gitLink(c,w,row,decision,true);
      if (decision.status!==row.status || !row.block?.includes(text))
        throw Error('Итог расходится с доказательствами '+row.sourceUuid);
    }
  }
  if (w.agentDocId && (!w.agent || !w.agentBody || await client.findAgent(savedAgentReportName(c.ctx.campaignId,w),w.agent.id,w.agentBody)!==w.agentDocId)) throw Error('Расходится документ агента волны '+w.waveId);
  for (const run of w.runs) {
    const info=execution(c.ctx.root,w,run);
    const { result,dir }=info;
    if (info.kind === 'v2') {
      const publication = readPublication(dir,result,run.resultSha256);
      if (run.published || run.docId || publication.published) {
        const report = await inspectSavedPublication(dir,client,{ binding:currentBinding(info), pairs:[] });
        if (run.docId && report.docId !== run.docId) throw Error('Расходится документ Runner '+run.operationId);
      }
      continue;
    }
    if (run.published) {
      const published=readPublication(dir,result);
      if (!published.published || published.docId!==run.docId || published.journal!==journalUrl(run.docId!))
        throw Error('Локальная публикация Runner расходится с ведомостью '+run.operationId);
    }
    if (run.docId && !run.historical) for (const update of historicalCompletedRows(result)) {
      if (run.deferred?.[update.id] || run.superseded?.includes(update.id)) continue;
      if (await client.inspectHistoricalResult(update)==='pending') throw Error('Расхождение с фактическим результатом '+update.id);
    }
    if (run.docId && await findCompletedRunReport(client,dir,result)!==run.docId) throw Error('Расходится документ Runner '+run.operationId);
  }
  for (const r of w.rows) {
    const {row,revision}=await manual(c,r);
    validateRevision(r,revision);
    if ((row.data[fields.status] ?? '')!==(r.status ?? '') || r.block && !feedbackBlock(String(row.data[fields.feedback]),r,r.block))
      throw Error('Расходятся статус или обратная связь '+r.sourceUuid);
    if (r.registryUuid) {
      const found=await client.readRow(c.baseline.tables.webPc,r.registryUuid);
      const table=c.baseline.tables.webPc;
      const expected=Object.fromEntries(authors.map(a=>[field(table,a),a==='Вид' ? r.kind : row.data[field(c.baseline.tables.input,a)]??'']));
      if (found.data[fields.id]!==r.testId || !registryMatches(table,found.data,expected)) throw Error('Изменились авторские поля реестра '+r.testId);
      if (r.terminal?.confirmed) {
        const links=referenceLinks(row.data[fields.links]);
        const expectedLinks=r.terminal.targetLinks ?? [{ id:r.registryUuid, label:r.testId! }];
        if (!includesLinks(links,expectedLinks))
          throw Error('Не подтверждены сохранённые связи 3288 → 3282 '+r.testId);
      }
      if (r.gitUrl) {
        const run=w.runs.find(x=>x.operationId===r.operationId);
        if (!run) throw Error('Нет сохранённого прогона для Git code '+r.testId);
        const info=execution(c.ctx.root,w,run);
        if (info.kind === 'legacy') await historicalGitLink(c,w,r,run,info.result);
        else if (!r.terminal?.confirmed) {
          const decision=await classify(c.ctx,c.baseline,w,validateReview(c.ctx,w),r);
          await gitLink(c,w,r,decision,true);
        }
      } else if (!r.terminal?.confirmed) await auditCurrentPairs(c,w,r);
    }
  }
}
