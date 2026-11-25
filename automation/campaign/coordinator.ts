import { execFileSync } from 'node:child_process';
import { Database } from 'bun:sqlite';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readCurrentSnapshot } from '../runner/backup';
import { redact } from '../runner/env';
import { redactor } from '../runner/export-redaction';
import { DOC, isRowId, JuxtAccessDenied, juxtToken, type Row } from '../runner/juxt';
import { CurrentRowDeferred, journalUrl, type Browser, type RunUpdate } from '../runner/juxt-run';
import { completedRows, expectedReportBodies, publishSaved, readPublication } from '../runner/publish-run';
import { writeAtomic, type RunResult } from '../runner/run-result';
import { referenceLinks } from '../runner/safe-export';
import { authors, CampaignJuxt, field, fields } from './juxt';
import { bindCatalog, fullSha, hash, inspectFile, json, publishedFile, pushSavedSha, readEvidence, remoteRef, type RunEvidence } from './evidence';
import { reserveTestId } from './reservations';
import { captureBaseline, compareCampaignInput, initializeCampaign, type Baseline } from './state';

export type Request = { action: 'init'|'open'|'claim'|'register'|'attach-run'|'close'|'sync-pending'|'resume'|'verify';
  wave?: number; source?: string; revision?: string; kind?: 'smoke'|'regress'; blockedReason?: string; file?: string; draft?: string;
  result?: string; pushSha?: string; review?: string; proof?: string; retryAccess?: boolean };
type Context = { root: string; directory: string; campaignId: string; offline?: boolean; client?: CampaignJuxt;
  gitFile?: (sha: string, file: string, digest: string, proof?: string) => Promise<string>;
  refreshBinding?: (testId: string, registryUuid: string) => Promise<string>; capture?: () => Promise<Baseline> };
type Op = { id: string; sent?: boolean; confirmed?: boolean; targetStatus?: string; targetBlock?: string };
type Item = { sourceUuid: string; initialRevision?: string; sourceRevision: string;
  priorRuns?: string[]; registeredFields?: Row['data']; registrationData?:Row['data']; catalogDigest?: string; history?: object[]; claimFrom?: string; compensation?: Op; open: Op; claim?: Op; registration?: Op; terminal?: Op;
  blockedReason?: string; draft?: string; kind?: 'smoke'|'regress'; testId?: string; file?: string; fileSha256?: string;
  registryUuid?: string; runnerSnapshot?: string; gitUrl?: string; gitOperation?: string; operationId?: string; runDocId?: number; agentDocId?: number;
  testedSha?: string; status?: string; reason?: string; recheckRevision?: string; previousBlock?: string; block?: string };
type ReviewRow = {sourceUuid: string; sourceRevision: string; fileSha256?: string; disposition: 'automated'|'product-failure'|'blocked'};
type Review = { campaignId: string; waveId: number; model: string; testedSha: string | null; specification: string; quality: string; rows: ReviewRow[] };
type Push = Op & {sha:string; ref:typeof remoteRef; remoteTip?:string; reason?:string};
type Wave = { waveId: number; pushes?:Push[]; rows: Item[]; runs: RunEvidence[]; closeRequested?: boolean; review?: string; reviewDigest?: string;
  solVerdict?: Review; remoteRef: string; testedSha?: string; proof?: string; proofs?: Record<string,string>; agent?: Op; agentBody?: string; agentDocId?: number; reason?: string };
type Ledger = { version: 1; campaignId: string; baselineSha256: string; waves: Wave[];
  gitAccess?: {at:string; cause:string; denied:boolean}; access?: { service: 'Juxt'; at: string; cause: string; denied: boolean } };
const operation = (): Op => ({ id: randomUUID() });
const scrub = (error: unknown) => redactor([juxtToken()])(redact(error instanceof Error ? error.message : String(error))).slice(0, 600);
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

export async function coordinate(ctx: Context, req: Request) {
  if (!/^[a-z\d][a-z\d_-]*$/i.test(ctx.campaignId)) throw Error('Некорректный ID кампании.');
  const audit = req.action === 'verify' || req.action === 'resume';
  if (audit && ['baseline.json','queue.json','queue.original.json','journal.jsonl'].some(f=>!existsSync(join(ctx.directory,f))))
    throw Error('Для сверки требуется полный комплект исходной ведомости. Выполните init.');
  const { baseline, queue } = await initializeCampaign(ctx.directory, ctx.campaignId, ctx.capture ?? (async () => {
    const s = await readCurrentSnapshot();
    return captureBaseline(ctx.campaignId,s,{ mode:'verified-snapshot', directory:s.directory,codeSha:baselineHead(ctx.root) });
  }));
  const file = join(ctx.directory, 'waves.json');
  const lock = audit ? undefined : new Database(join(ctx.directory,'.writer.sqlite'), { create:true });
  try {
    if (lock) lock.exec('BEGIN IMMEDIATE');
    const ledger: Ledger = existsSync(file) ? json(file) : { version:1, campaignId:ctx.campaignId, baselineSha256:queue.baselineSha256, waves:[] };
    if (ledger.version !== 1 || ledger.campaignId !== ctx.campaignId || ledger.baselineSha256 !== queue.baselineSha256)
      throw Error('Ведомость операций принадлежит другой кампании.');
    const save = () => { if (audit) throw Error('Режим только чтения.'); writeAtomic(file,JSON.stringify(ledger,null,2)+'\n'); };
    const problems: string[] = [];
    const before = new Map(ledger.waves.map(w=>[w.waveId,w]));
    if (before.size !== ledger.waves.length) throw Error('Повтор волны.');
    for (const w of ledger.waves) if (!isDeepStrictEqual(w.rows.map(r=>r.sourceUuid),queue.waves[w.waveId-1]?.sourceUuids) ||
      w.rows.some(r=>!baseline.sources.some(s=>s.sourceUuid===r.sourceUuid && s.sourceRevision===(r.initialRevision ?? r.sourceRevision))))
      throw Error('Ведомость расходится с исходными UUID/редакциями.');
    let wave = req.wave ? before.get(req.wave) : ledger.waves.find(w=>w.rows.some(r=>r.sourceUuid===req.source));
    if (req.action === 'open' && !wave) {
      const plan = queue.waves[(req.wave ?? 0)-1];
      if (!plan) throw Error('Нет такой волны.');
      wave = { waveId:plan.waveId, remoteRef, runs:[], rows:plan.sourceUuids.map(uuid=>({ sourceUuid:uuid,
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
    let attachedSha: string | undefined;
    if (req.action === 'attach-run' && wave) {
      if (!req.result) throw Error('Требуется точный путь result.json.');
      const { record } = readEvidence(ctx.root,req.result,wave.rows);
      attachedSha = record.sha;
      const found = wave.runs.find(r=>r.operationId===record.operationId);
      if (found && (found.digest !== record.digest || found.result !== record.result || found.resultSha256 && found.resultSha256!==record.resultSha256 || found.reportSha256 && found.reportSha256!==record.reportSha256)) throw Error('Идентичность сохранённого результата изменилась.');
      if (!found) wave.runs.push(record);
      else { found.resultSha256=record.resultSha256; found.reportSha256=record.reportSha256; }
      save();
    }
    if (req.pushSha) {
      if (!wave || !['attach-run','close'].includes(req.action) || !fullSha(req.pushSha) || !wave.runs.some(run=>run.sha===req.pushSha))
        throw Error('Намерение push требует испытанного полного SHA этой волны.');
      const intents=wave.pushes ??=[];
      if (!intents.some(p=>p.sha===req.pushSha)) intents.push({...operation(),sha:req.pushSha,ref:remoteRef});
      save();
    }
    if ((req.action === 'close' || req.action === 'attach-run') && wave && req.proof) {
      const path = resolve(ctx.root,req.proof);
      const sha = attachedSha ?? req.pushSha ?? receiptSha(path);
      if (!fullSha(sha) || !wave.runs.some(run => run.sha === sha)) throw Error('Пакет доказательств требует испытанный SHA этой волны.');
      (wave.proofs ??= {})[sha] = path;
      save();
    }
    if (req.action === 'close' && wave) {
      wave.closeRequested = true;
      if (req.review) {
        const path = resolve(ctx.root,req.review), digest = hash(readFileSync(path));
        if (wave.agent?.sent && digest !== wave.reviewDigest) throw Error('Ревью уже использовано для создания документа.');
        wave.review = path; wave.reviewDigest = digest;
      }
      save();
    }
    const relevant = ['sync-pending','verify','resume','init'].includes(req.action) ? ledger.waves : wave ? [wave] : [];
    let client = ctx.client;
    const offline = 'Juxt недоступен. Ведомость сохранена для sync-pending.';
    const canRetry = req.retryAccess || !ledger.access || !ledger.access.denied && Date.now()-Date.parse(ledger.access.at)>900000;
    if (!canRetry) client = undefined;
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
    const checkedFiles=new Set<string>();
    const checkCommit=async (sha:string,file:string,digest:string)=>{
      const key=JSON.stringify([sha,file,digest]);
      if (checkedFiles.has(key)) return;
      if (ctx.gitFile) await ctx.gitFile(sha,file,digest);
      else {
        let contents:Buffer;
        try {contents=execFileSync('git',['show',sha+':'+file],{cwd:ctx.root,stdio:['ignore','pipe','pipe']});}
        catch {throw Error('Локальный Git не подтвердил файл на испытанном SHA.');}
        if (hash(contents)!==digest) throw Error('SHA-256 испытанного Git-объекта расходится с зарегистрированной версией.');
      }
      checkedFiles.add(key);
    };
    const context = { ctx:{...ctx,gitFile:verifyGit}, baseline, save,checkCommit, getClient: () => client ?? wait(ledger.access?.cause || offline) };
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
        const targets = adoptionFailed ? [] : item ? [item] : w.rows;
        for (const r of targets) {
          try { await advanceSource(context,w,r,req.action); if (r.reason) { delete r.reason; save(); } }
          catch(error) { r.reason = fault(error); problems.push(r.sourceUuid + ': ' + r.reason); save(); }
        }
        if (['attach-run','close','sync-pending'].includes(req.action)) {
          for (const push of w.pushes ?? []) {
            if (push.confirmed) continue;
            try {
              if (ctx.offline) throw Error('Push ожидает подключения.');
              if (ledger.gitAccess && !req.retryAccess && (ledger.gitAccess.denied || Date.now()-Date.parse(ledger.gitAccess.at)<900000))
                throw Error(ledger.gitAccess.cause);
              if (!w.runs.some(r=>r.sha===push.sha) || push.ref!==remoteRef) throw Error('Потеряна привязка намерения push.');
              push.sent=true; save();
              push.remoteTip=pushSavedSha(ctx.root,push.sha);
              push.confirmed=true; delete push.reason;
            } catch(error) {
              push.reason=scrub(error);
              const denied=/permission denied|authentication failed|HTTP (401|403)/i.test(push.reason);
              if (denied || /timed out|ENOTFOUND|ECONN|could not resolve host/i.test(push.reason)) {
                if (ledger.gitAccess?.cause!==push.reason || req.retryAccess)
                  ledger.gitAccess={at:new Date().toISOString(),cause:push.reason,denied};
              }
              problems.push(push.sha+': '+push.reason);
            }
            save();
          }
          for (const run of w.runs) try { problems.push(...await advanceRun(context,w,run)); delete run.reason; save(); }
          catch (error) { run.reason=fault(error); problems.push(run.operationId + ': ' + run.reason); save(); }
          if (w.closeRequested) {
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
type Work = {ctx: Context; baseline: Baseline; save: () => void; checkCommit:(sha:string,file:string,digest:string)=>Promise<void>; getClient:()=>CampaignJuxt};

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
    agentOperation:w.agent?.id,review:w.solVerdict,previousFields:r.registeredFields,previousGit:r.gitUrl});
  r.initialRevision ??= r.sourceRevision; r.sourceRevision=revision; r.claim=operation(); r.claimFrom=status || undefined;
  r.terminal=undefined; r.registration=undefined; r.fileSha256=undefined; r.priorRuns=w.runs.map(x=>x.operationId);
  r.agentDocId=undefined; r.runDocId=undefined; r.operationId=undefined; r.testedSha=undefined; r.recheckRevision=undefined; r.compensation=undefined;
  w.closeRequested=false; w.solVerdict=undefined; w.review=undefined; w.reviewDigest=undefined; w.testedSha=undefined;
  w.agentDocId=undefined; w.agent=undefined; w.agentBody=undefined; w.reason=undefined;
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
  const data: Row['data'] = { [fields.status]:after, [fields.feedback]:text };
  if (link) {
    const links = referenceLinks(current[fields.links]);
    const registry = await client.readTable(c.baseline.tables.webPc);
    for (const l of [...links,{id:r.registryUuid!,label:r.testId!}])
      if (!registry.some(x=>x.id===l.id && x.data[fields.id]===l.label)) throw Error('Связь не подтверждается по UUID и ID.');
    data[fields.links] = links.some(l=>l.id===r.registryUuid) ? links : [...links,{id:r.registryUuid,label:r.testId}];
  }
  if (!(op.sent && status===after && sameFields(current,data,r,block))) {
    if (status!==before || r.block && !feedbackBlock(String(current[fields.feedback]),r,r.block)) throw Error('Сменился статус или владелец строки.');
    // Recheck after reading any references, immediately before the single partial status/feedback patch.
    await verifyDependencies?.();
    const last = await manual(c,r);
    validateRevision(r,last.revision);
    if (!(isDeepStrictEqual(last.row.data,current) ||
      last.row.data[fields.feedback] !== current[fields.feedback] &&
      sameFeedback(last.row.data[fields.feedback],current[fields.feedback],r,block) &&
      isDeepStrictEqual({...last.row.data,[fields.feedback]:current[fields.feedback]},current))) throw Error('Строка изменилась перед записью. Сверить повторно.');
    op.sent=true; op.targetStatus=after; op.targetBlock=block; c.save();
    await client.patch(DOC.input,r.sourceUuid,data);
  }
  const observed = await manual(c,r);
  if (observed.revision !== r.sourceRevision) {
    if (op===r.terminal) await reconcileConflict(c,r,observed.row,observed.revision,after,block);
    validateRevision(r,observed.revision);
  }
  if (!sameFields(observed.row.data,data,r,block)) throw Error('Juxt не подтвердил записанные поля.');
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


const runName = (r: RunResult) => new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'})
  .format(new Date(r.startedAt)).replace(',','');
function execution(c: Work,w: Wave,run: RunEvidence) {
  const info = readEvidence(c.ctx.root,run.result,w.rows);
  if (info.record.digest!==run.digest || info.record.operationId!==run.operationId || info.record.resultSha256!==run.resultSha256 || info.record.reportSha256!==run.reportSha256) throw Error('Сохранённое исполнение Runner изменилось.');
  return info;
}
function lastAttempt(result: RunResult,id: string) {
  return Math.max(-Infinity,...Object.values(result.tests[id] ?? {}).flatMap(t=>{
    const a=t.attempts.at(-1);
    return a && ['passed','failed','timedOut'].includes(t.status) ? [Date.parse(a.startTime)+a.ms] : [];
  }));
}
async function gitLink(c: Work,w: Wave,r: Item,run: RunEvidence,result: RunResult,verify=false,browsers?:RunUpdate['browsers']) {
  if (!r.testId || !r.registryUuid || !r.file || !r.fileSha256 || !r.kind) throw Error('Нет привязки для Git code.');
  bindCatalog(c.ctx.root,{id:r.testId,role:r.kind,file:r.file,sourceSha256:r.fileSha256,registryRowId:r.registryUuid,sourceUuid:r.sourceUuid},true);
  const check = c.ctx.gitFile ?? ((sha,file,digest,proof)=>publishedFile(c.ctx.root,sha,file,digest,proof));
  const manifest = w.proofs?.[run.sha] ?? legacyProof(c.ctx.directory,w.proof,run.sha);
  const url = await check(run.sha,r.file,r.fileSha256,manifest ? proofFor(manifest,r.testId) : undefined);
  const read = async () => {
    const row=await c.getClient().readRow(c.baseline.tables.webPc,r.registryUuid!);
    if (row.data[fields.id]!==r.testId) throw Error('UUID указывает на другой ID.');
    const expected=completedRows(result).find(update=>update.id===r.testId);
    if (!expected || await c.getClient().inspectResult(expected,browsers)!=='confirmed') throw Error('Расходятся фактический исход, браузер или дата '+r.testId);
    const at = row.data[fields.at];
    if (typeof at!=='string' || Date.parse(at)!==lastAttempt(result,r.testId!)) throw Error('Реестр содержит другой результат или более свежую версию ' + r.testId);
    return row.data[fields.git];
  };
  const old=await read();
  if (old!==url) {
    if (verify || old && old!==r.gitUrl) throw Error('Git code изменён или не подтверждён ' + r.testId);
    r.gitOperation ??= randomUUID(); c.save();
    await ownedRow(c,r);
    const latest=await read();
    if (latest!==old && latest!==url) throw Error('Git code изменился перед записью '+r.testId);
    if (latest!==url) await c.getClient().patch(DOC.webPc,r.registryUuid,{[fields.git]:url});
    if (await read()!==url) throw Error('Чтение Git code не подтвердило значение.');
  }
  await ownedRow(c,r,verify);
  if (!verify) { r.gitUrl=url; r.testedSha=run.sha; c.save(); }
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
async function advanceRun(c: Work,w: Wave,run: RunEvidence) {
  const { result,dir } = execution(c,w,run);
  const client = c.getClient();
  // Match the saved receipt and execution before accepting our own pending terminal status.
  // This check also applies while another row keeps the publication partially deferred.
  const pendingTerminal=(r: Item,id: string) => !!r.terminal?.sent && !r.terminal.confirmed &&
    publishedFor(run,id) && r.operationId===run.operationId && r.testedSha===run.sha && !!r.gitUrl;
  const guard=async (id: string) => {
    if (id===result.setupId) return;
    const r=w.rows.find(row=>row.testId===id);
    if (r?.priorRuns?.includes(run.operationId))
      throw new CurrentRowDeferred('Историческая попытка предыдущей редакции '+r.sourceUuid,true);
    if (!r || !r.registration?.confirmed || !r.registryUuid || !r.registeredFields || !r.kind || !r.file || !r.fileSha256)
      throw new CurrentRowDeferred('Не подтверждена регистрация '+id);
    try {
      if (inspectFile(c.ctx.root,id,r.kind,r.file,r.sourceUuid)!==r.fileSha256)
        throw Error('Редакция файла отличается от зарегистрированной '+id);
      bindCatalog(c.ctx.root,{id,role:r.kind,file:r.file,sourceSha256:r.fileSha256,sourceUuid:r.sourceUuid,registryRowId:r.registryUuid},true);
      await c.checkCommit(run.sha,r.file,r.fileSha256);
    } catch(error) { throw new CurrentRowDeferred(scrub(error)); }
    const registry=await client.readRow(c.baseline.tables.webPc,r.registryUuid);
    if (!registryMatches(c.baseline.tables.webPc,registry.data,r.registeredFields)) throw new CurrentRowDeferred('Изменились авторские поля web-pc '+id);
    await ownedRow(c,r,pendingTerminal(r,id));
  };
  if (!run.published) {
    const published=await publishSaved(dir,client,guard);
    const verified=readPublication(dir,execution(c,w,run).result);
    if (!verified.docId || verified.journal!==published.url) throw Error('Runner не подтвердил журнал.');
    Object.assign(run,{docId:verified.docId,published:verified.published,newer:published.newer,confirmedIds:published.confirmedIds,
      superseded:published.superseded,deferred:published.deferred}); c.save();
  }
  if (await client.findReport(runName(result),run.operationId,expectedReportBodies(dir,result,true))!==run.docId) throw Error('Не подтверждён документ Runner в папке 3300.');
  const problems=Object.entries(run.deferred ?? {}).map(([id,reason])=>id+': '+reason);
  run.gitPending={};
  for (const id of run.ids) {
    if (run.deferred?.[id] || run.superseded?.includes(id)) continue;
    const r=w.rows.find(r=>r.testId===id)!;
    if (r.priorRuns?.includes(run.operationId) || !Number.isFinite(lastAttempt(result,id))) continue;
    // A newer execution can be registered in this campaign or already published by another coordinator.
    const later=w.runs.some(x=>x!==run && x.ids.includes(id) && publishedFor(x,id) &&
      lastAttempt(execution(c,w,x).result,id)>lastAttempt(result,id));
    if (later || run.newer?.includes(id)) continue;
    try {
      const confirmTerminal=pendingTerminal(r,id);
      await guard(id);
      r.operationId=run.operationId; r.runDocId=run.docId; c.save();
      await gitLink(c,w,r,run,result,confirmTerminal);
    } catch(error) {
      const reason=scrub(error); run.gitPending[id]=reason;
      problems.push(id+': '+reason);
    }
  }
  c.save();
  return problems;
}
function publishedFor(run:RunEvidence,id:string) {
  return !!run.docId && !run.deferred?.[id] && !run.superseded?.includes(id) &&
    (run.published || run.confirmedIds?.includes(id));
}

function validateReview(c: Work,w: Wave) {
  if (!w.review || !w.reviewDigest) throw Error('Ожидает независимое ревью Sol.');
  const bytes=readFileSync(w.review);
  if (hash(bytes)!==w.reviewDigest) throw Error('Сохранённое независимое ревью изменилось.');
  const review: Review=JSON.parse(bytes.toString('utf8'));
  if (review.model!=='gpt-6.2-sol' || review.campaignId!==c.ctx.campaignId || review.waveId!==w.waveId ||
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
function classify(c: Work,w: Wave,review: Review,r: Item) {
  const runs=new Set<RunEvidence>();
  const browsers:RunUpdate['browsers']={};
  if (r.blockedReason) return { status:'Ошибка', text:r.blockedReason, runs, browsers };
  const id=r.testId!;
  const all=w.rows.filter(r=>r.testId).map(r=>r.testId!);
  const groupRuns=w.runs.filter(run=>run.sha===review.testedSha && !r.priorRuns?.includes(run.operationId) &&
    publishedFor(run,id) && run.ids.length===all.length && all.every(x=>run.ids.includes(x)))
    .sort((a,b)=>Date.parse(a.finishedAt)-Date.parse(b.finishedAt));
  const official=groupRuns.at(-1);
  if (!official) throw Error('Ожидает общий подтверждённый запуск всех ID на SHA Sol.');
  const firstGroupTime=Date.parse(groupRuns[0].finishedAt);
  const current=w.runs.filter(run=>run.sha===review.testedSha && run.ids.includes(id) && publishedFor(run,id) &&
    Date.parse(run.finishedAt)>=firstGroupTime).sort((a,b)=>Date.parse(b.finishedAt)-Date.parse(a.finishedAt))[0];
  if (!current || current.newer?.includes(id) || r.operationId!==current.operationId || !r.gitUrl || r.testedSha!==review.testedSha)
    throw Error('Ожидает актуальный Git code и подтверждённую попытку ' + id);
  if (w.runs.some(run=>run.sha===review.testedSha && run.ids.includes(id) && !r.priorRuns?.includes(run.operationId) &&
      Date.parse(run.finishedAt)>=Date.parse(current.finishedAt) && (!publishedFor(run,id) || run.reason || run.gitPending?.[id])))
    throw Error('Ожидает сверки последнего сохранённого запуска '+id);
  const result=execution(c,w,current).result, setup=result.tests[result.setupId].setup;
  if (!result.finished || setup.status!=='passed' || !setup.attempts.length || setup.attempts.at(-1)?.status!=='passed' ||
    result.signal || result.diagnostics.length || result.tests[id].chromium?.outsidePlan) throw Error('Неполное исполнение или сбой setup ' + id);
  const requiredProjects=new Set(groupRuns.flatMap(run=>execution(c,w,run).result.expected.filter(p=>p.id===id).map(p=>p.project)));
  const evidenceByProject=new Map<string,RunEvidence>();
  const applicable=w.runs.filter(run=>run.sha===review.testedSha && run.ids.includes(id) && publishedFor(run,id) &&
    !r.priorRuns?.includes(run.operationId) && Date.parse(run.finishedAt)>=firstGroupTime)
    .sort((a,b)=>Date.parse(a.finishedAt)-Date.parse(b.finishedAt));
  const pairs=new Map<string,RunResult['tests'][string][string]>();
  for (const run of applicable) {
    const actual=execution(c,w,run).result;
    for (const [browser,test] of Object.entries(actual.tests[id])) {
      pairs.set(browser,test); evidenceByProject.set(browser,run);
    }
  }
  if ([...requiredProjects].some(browser=>!pairs.has(browser))) throw Error('Не подтверждена вся матрица '+id);
  const projects=[...pairs.entries()];
  if (projects.some(([,p])=>!['passed','failed','timedOut'].includes(p.status) || !p.attempts.length ||
    p.flaky || p.attempts.some(a=>a.cleanupErrors.length) ||
    (p.status==='passed' && p.attempts.some(a=>a.status!=='passed')))) throw Error('Ожидает чистую проверку ' + id);
  const verdict=review.rows.find(s=>s.sourceUuid===r.sourceUuid)!;
  const bad=projects.filter(([,t])=>t.status!=='passed');
  if (bad.length && verdict.disposition!=='product-failure' || !bad.length && verdict.disposition!=='automated')
    throw Error('Требуется подтверждение исхода Sol для ' + id);
  runs.add(official); runs.add(current);
  evidenceByProject.forEach(run=>runs.add(run));
  const outcome=projects.map(([browser,t])=>{
    browsers[browser as Browser]=t.status==='passed';
    if (t.status==='passed') return browser + ' — прошёл с первой попытки.';
    const a=t.attempts.at(-1)!;
    if (!a.step || !(a.expectation || t.expectation) || !a.error) throw Error('Нет шага, ожидания или факта для ' + id);
    // Count the final attempt itself first, then one corroborating attempt on this revision.
    const source=evidenceByProject.get(browser)!;
    const candidates=[source,...w.runs.filter(run=>run!==source && run.sha===review.testedSha && run.ids.includes(id) &&
      publishedFor(run,id) && !r.priorRuns?.includes(run.operationId))];
    let count=0;
    for (const run of candidates) {
      const attempts=execution(c,w,run).result.tests[id][browser]?.attempts ?? [];
      const corroborating=attempts.filter(attempt=>['failed','timedOut'].includes(attempt.status) && attempt.step===a.step &&
        attempt.expectation===a.expectation && !attempt.cleanupErrors.length);
      if (corroborating.length) { runs.add(run); count+=corroborating.length; }
      if (count>=2) break;
    }
    if (count<2) throw Error('Ожидает воспроизведения продуктового падения ' + id);
    return browser + ' — ' + a.step + '. Ожидание: ' + (a.expectation || t.expectation) + '. Факт: ' + scrub(a.error).slice(0,350);
  }).join(' ');
  const urls=[...runs].map(run=>journalUrl(run.docId!));
  return { status:bad.length ? 'Ошибка' : 'Готово', text:id+' · '+outcome+' Прогон '+urls.join(' · '), runs, browsers };
}

async function verifyDecision(c:Work,w:Wave,r:Item,decision:ReturnType<typeof classify>) {
  if (!r.testId) {
    await ownedRow(c,r,true);
    return;
  }
  for (const run of decision.runs) {
    const {result,dir}=execution(c,w,run);
    if (!publishedFor(run,r.testId) || await c.getClient().findReport(runName(result),run.operationId,expectedReportBodies(dir,result,true))!==run.docId)
      throw Error('Не подтверждён документ Runner '+run.operationId);
  }
  const current=w.runs.find(run=>run.operationId===r.operationId)!;
  await gitLink(c,w,r,current,execution(c,w,current).result,true,decision.browsers);
}

async function closeWave(c: Work,w: Wave,problems: string[]) {
  const review=validateReview(c,w);
  w.solVerdict=review; w.testedSha=review.testedSha ?? undefined; c.save();
  const decisions = new Map<string,ReturnType<typeof classify>>();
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
      const decision=classify(c,w,review,r);
      await verifyDecision(c,w,r,decision);
      decisions.set(r.sourceUuid,decision);
    }
    catch(error) { defer(r,error); }
  }
  const name='Автоматизация · '+c.ctx.campaignId+' · волна '+w.waveId;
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
      try { await verifyDecision(c,w,r,decision); }
      catch(error) { decisions.delete(r.sourceUuid); defer(r,error); }
    }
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
        await verifyDecision(c,w,r,decision);
      };
      await transition(c,r,r.terminal,r.terminal.confirmed ? r.status! : 'В работе',decision.status,
        'Волна '+w.waveId+' · '+decision.text+' Автоматизация '+journalUrl(doc),!!r.registryUuid,verifyDependencies);
      delete r.reason; c.save();
    } catch(error) {
      if (r.terminal) r.terminal.confirmed=false;
      defer(r,error); c.save();
    }
  }
}
async function auditWave(c: Work,w: Wave) {
  const client=c.getClient();
  if (w.agentDocId) {
    const review=validateReview(c,w);
    for (const row of w.rows.filter(r=>r.terminal?.confirmed)) {
      const decision=classify(c,w,review,row);
      if (decision.status!==row.status) throw Error('Итог расходится с доказательствами '+row.sourceUuid);
      await verifyDecision(c,w,row,decision);
    }
  }
  if (w.agentDocId && (!w.agent || !w.agentBody || await client.findAgent('Автоматизация · '+c.ctx.campaignId+' · волна '+w.waveId,w.agent.id,w.agentBody)!==w.agentDocId)) throw Error('Расходится документ агента волны '+w.waveId);
  for (const run of w.runs) {
    const { result,dir }=execution(c,w,run);
    if (run.published) {
      const published=readPublication(dir,result);
      if (!published.published || published.docId!==run.docId || published.journal!==journalUrl(run.docId!))
        throw Error('Локальная публикация Runner расходится с ведомостью '+run.operationId);
    }
    if (run.docId) for (const update of completedRows(result)) {
      if (run.deferred?.[update.id] || run.superseded?.includes(update.id)) continue;
      if (await client.inspectResult(update)==='pending') throw Error('Расхождение с фактическим результатом '+update.id);
    }
    if (run.docId && await client.findReport(runName(result),run.operationId,expectedReportBodies(dir,result,true))!==run.docId) throw Error('Расходится документ Runner '+run.operationId);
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
      if (r.terminal?.confirmed && !referenceLinks(row.data[fields.links]).some(l=>l.id===r.registryUuid && l.label===r.testId))
        throw Error('Не подтверждена связь 3288 → 3282 '+r.testId);
      if (r.gitUrl) {
        const run=w.runs.find(x=>x.operationId===r.operationId)!;
        await gitLink(c,w,r,run,execution(c,w,run).result,true);
      }
    }
  }
}
