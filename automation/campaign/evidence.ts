import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { sourceUuidFromSpec } from '../catalog/entries';
import { readPublishableArchive } from '../runner/publish-run';
import { writeAtomic } from '../runner/run-result';
import type { RunResultV2 } from '../runner/saved-run-result';
import { browserNames } from '../runner/selection';
import { assertCampaignEnabled } from './creation-pause';

export const remoteRef = 'refs/heads/coverage/web-pc-campaign';
const repo = 'tivan-test/R7-Autotests4.0';
export const fullSha = (sha: unknown): sha is string => typeof sha === 'string' && /^[a-f0-9]{40}$/.test(sha);
export const hash = (buf: Buffer | string) => createHash('sha256').update(buf).digest('hex');
export const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
type Entry = { id: string; role: string; file: string; sourceSha256: string; registryRowId: string; sourceUuid: string };
export function inspectFile(root: string, id: string, kind: string, file: string, uuid: string) {
  if (!new RegExp('^tests/web-pc/' + kind + '/' + id + '-[A-Za-z0-9_-]+\\.spec\\.ts$').test(file) ||
    realpathSync(join(root, file)) !== join(realpathSync(root), file)) throw Error('Путь не соответствует ID/виду исполняемого файла.');
  const bytes = readFileSync(join(root, file));
  if (sourceUuidFromSpec(bytes.toString('utf8'), file) !== uuid) throw Error('Другой исходный UUID в файле теста.');
  return hash(bytes);
}
export function bindCatalog(root: string, entry: Entry, verify = false, priorDigest?: string): void {
  if (!verify) assertCampaignEnabled();
  const path = join(root, 'automation/catalog/web-pc.json');
  const catalog: { tests: Entry[]; campaignTests: Entry[]; issuedIds: string[] } = json(path);
  const matches = [...catalog.tests, ...catalog.campaignTests].filter(t =>
    t.id === entry.id || t.sourceUuid === entry.sourceUuid || t.registryRowId === entry.registryRowId || t.file === entry.file);
  if (matches.length === 1 && isDeepStrictEqual(matches[0], entry)) return;
  if (!verify && priorDigest && matches.length === 1 && isDeepStrictEqual(matches[0], {...entry,sourceSha256:priorDigest}) &&
      catalog.campaignTests.includes(matches[0])) {
    matches[0].sourceSha256=entry.sourceSha256;
    writeAtomic(path, JSON.stringify(catalog,null,2)+'\n');
    return bindCatalog(root,entry,true);
  }
  if (verify || matches.length || catalog.issuedIds.includes(entry.id)) throw Error('Конфликт каталога, ID или UUID ' + entry.id);
  catalog.campaignTests.push(entry);
  writeAtomic(path, JSON.stringify(catalog, null, 2) + '\n');
  bindCatalog(root, entry, true);
}

function campaignGit(root: string) {
  const git=(...args: string[])=>execFileSync('git',args,{
    cwd:root,timeout:18000,stdio:['ignore','pipe','pipe'],env:{...process.env,GIT_TERMINAL_PROMPT:'0'},
  });
  const origin=git('remote','get-url','origin').toString().trim();
  const allowed=['git@github.com:'+repo+'.git','https://github.com/'+repo+'.git','https://github.com/'+repo,'ssh://git@github.com/'+repo+'.git'];
  if (!allowed.includes(origin)) throw Error('Другой репозиторий origin.');
  return git;
}
export function pushSavedSha(root: string,sha: string) {
  if (!fullSha(sha)) throw Error('Для push нужен полный SHA.');
  const git=campaignGit(root);
  const pushUrl=git('remote','get-url','--push','--all','origin').toString().trim();
  if (pushUrl!==git('remote','get-url','origin').toString().trim()) throw Error('Адрес push отличается от проверенного origin.');
  if (git('rev-parse','--verify',sha+'^{commit}').toString().trim()!==sha) throw Error('Испытанный коммит отсутствует в checkout.');
  const read=()=>{
    const response=git('ls-remote','origin',remoteRef).toString().trim();
    if (!response) return undefined;
    const [tip,ref,...extra]=response.split(/\s+/);
    if (!fullSha(tip) || ref!==remoteRef || extra.length) throw Error('Не подтверждена целевая ветка.');
    return tip;
  };
  const includes=(ancestor:string,tip:string)=>{
    try {git('merge-base','--is-ancestor',ancestor,tip); return true;}
    catch(error){if ((error as {status?:number}).status===1) return false; throw Error('Нет локальной истории для сверки удалённой ветки.');}
  };
  const tip=read();
  if (tip && includes(sha,tip)) return tip;
  if (tip && !includes(tip,sha)) throw Error('Ветки разошлись. Ожидает сверки без перезаписи истории.');
  git('push','--no-follow-tags','origin',sha+':'+remoteRef);
  const after=read();
  if (!after || !includes(sha,after)) throw Error('Удалённая ветка не подтвердила испытанный коммит.');
  return after;
}
export async function publishedFile(root: string, sha: string, file: string, digest: string, proof?: string) {
  if (!fullSha(sha) || !/^tests\/web-pc\/(smoke|regress)\/(SM|RG)-\d{4}-[A-Za-z0-9_-]+\.spec\.ts$/.test(file)) throw Error('Неверный SHA или путь Git.');
  const git=campaignGit(root);
  let tip: string;
  try {
    const response = git('ls-remote','--exit-code','origin',remoteRef).toString().trim().split(/\s+/);
    if (response.length !== 2 || response[1] !== remoteRef || !fullSha(response[0])) throw Error();
    tip = response[0];
  } catch { throw Error('Git: нет доступа к опубликованной ветке. Подтвердить push и доступ читателя.'); }
  try {
    git('merge-base','--is-ancestor',sha,tip);
    if (hash(git('show',sha + ':' + file)) !== digest) throw Error();
  } catch { throw Error('Git: требуется push, доступ к ветке или соответствующий файл на испытанном SHA.'); }
  const url = 'https://github.com/' + repo + '/blob/' + sha + '/' + file;
  let content: Buffer;
  if (proof) {
    const observed = json(proof);
    if (observed.url !== url || observed.httpStatus !== 200 || typeof observed.contentBase64 !== 'string') throw Error('Страница GitHub не подтверждена.');
    content = Buffer.from(observed.contentBase64, 'base64');
  } else {
    const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
    const response = await fetch('https://api.github.com/repos/' + repo + '/contents/' + file + '?ref=' + sha, {
      signal: AbortSignal.timeout(18000), redirect: 'error',
      headers: { Accept: 'application/vnd.github.raw+json', ...(token && { Authorization: 'Bearer ' + token }) },
    });
    if (!response.ok) throw Error('GitHub Contents: HTTP ' + response.status + '. Нужен доступ читателя или снимок страницы из Chrome.');
    content = Buffer.from(await response.arrayBuffer());
  }
  if (hash(content) !== digest) throw Error('Содержимое GitHub расходится с испытанным файлом.');
  return url;
}

export type RunEvidence = { operationId: string; result: string; report: string; sha: string | null; digest: string; kind?: 'v2';
  resultSha256: string; reportSha256: string; ids: string[]; executedIds: string[]; finishedAt: string; reason?: string; confirmedIds?:string[]; superseded?:string[]; deferred?:Record<string,string>; gitPending?:Record<string,string>; published?: boolean; docId?: number; newer?: string[]; historical?: true };
export type RunSource = { testId?: string; registryUuid?: string; file?: string };
export function readCampaignSavedResult(root: string, path: string) {
  const absolute = realpathSync(resolve(root, path));
  const dir = dirname(absolute), runs = realpathSync(join(root, 'private/runs/run'));
  if (dirname(dir) !== runs || basename(absolute) !== 'result.json') throw Error('Требуется исходный result.json в каталоге прогона Runner.');
  if (realpathSync(join(dir, 'report.md')) !== join(dir, 'report.md')) throw Error('Требуется исходный report.md в каталоге прогона Runner.');
  return { dir, ...readPublishableArchive(dir) };
}
export function readEvidence(root: string, path: string, sources: RunSource[]) {
  const saved = readCampaignSavedResult(root, path);
  const { dir, publication } = saved;
  const common = {
    operationId: saved.result.operationId, result: relative(root, dir) + '/result.json',
    report: relative(root, dir) + '/report.md', sha: saved.result.codeRevision,
    resultSha256: publication.resultSha256, reportSha256: publication.reportSha256,
    ids: saved.result.expectedProductIds, executedIds: saved.result.executedProductIds, finishedAt: saved.result.finishedAt,
  };
  if (saved.kind === 'v2') {
    validateCampaignPlan(root, saved.result, sources);
    const record = { ...common, kind: 'v2' as const, digest: publication.resultSha256 };
    return { kind: 'v2' as const, result: saved.result, record, dir };
  }
  const { result } = saved;
  if (!fullSha(result.codeRevision) ||
    !Array.isArray(result.expectedProductIds) || !result.expectedProductIds.length ||
    result.setupId !== 'SM-0000' || new Set(result.expectedProductIds).size !== result.expectedProductIds.length ||
    !Array.isArray(result.expected) || !Array.isArray(result.browsers) || !result.browsers.length ||
    new Set(result.browsers).size !== result.browsers.length || result.browsers.some(p => !browserNames.some(b=>b===p)) ||
    !Array.isArray(result.executedProductIds) || new Set(result.executedProductIds).size!==result.executedProductIds.length || result.executedProductIds.some(id => !result.expectedProductIds.includes(id)) ||
    !isDeepStrictEqual([...new Set(result.expected.map(p=>p.project))].sort(), [...result.browsers].sort()) ||
    result.expected.some(p => !result.expectedProductIds.includes(p.id)) ||
    result.registry.uncheckedIds.some(id => result.expectedProductIds.includes(id)) ||
    result.unmatchedTests.length || Object.entries(result.tests).some(([id, projects]) => id !== result.setupId &&
      (!result.expectedProductIds.includes(id) || Object.values(projects).some(p => p.outsidePlan))))
    throw Error('Не подтверждены оригинальный каталог, SHA, план или UUID результата Runner.');
  const setup = json(join(root, 'automation/catalog/web-pc.json')).tests.find((t: Entry) => t.id === 'SM-0000');
  const prep = result.tests[result.setupId]?.setup;
  if (!setup || Object.keys(result.tests[result.setupId] ?? {}).length!==1 || !prep || prep.role !== 'setup' || prep.registryRowId !== setup.registryRowId ||
      prep.file !== setup.file.replace('tests/web-pc/', '')) throw Error('Не подтверждены файл и UUID подготовки Runner.');
  for (const id of result.expectedProductIds) {
    const source = sources.find(s => s.testId === id);
    const plan = result.expected.filter(p => p.id === id);
    const projects = result.tests[id];
    const required=id.startsWith('RG-') ? ['chromium'] : result.browsers;
    if (!isDeepStrictEqual(plan.map(p=>p.project).sort(), [...required].sort())) throw Error('Неполная матрица браузеров '+id);
    if (!source?.registryUuid || !plan.length || !projects || Object.keys(projects).length !== plan.length ||
      new Set(plan.map(p=>p.project)).size !== plan.length || !plan.some(p=>p.project === 'chromium'))
      throw Error('Неполный план или неизвестный UUID ' + id);
    const attempted=Object.values(projects).some(pair=>pair.attempts?.some(a=>a.status!=='skipped'));
    if (attempted!==result.executedProductIds.includes(id)) throw Error('Не совпадают исполненные ID и попытки '+id);
    for (const p of plan) {
      const test = projects[p.project];
      if (!browserNames.some(b => b === p.project) || !result.browsers.includes(p.project) ||
        !test || test.role !== 'product' || test.outsidePlan || test.file !== p.file ||
        source.file !== 'tests/web-pc/' + p.file || test.registryRowId !== source.registryUuid ||
        !Array.isArray(test.attempts)) throw Error('План, файл или UUID не совпадают для ' + id);
      if (['passed','failed','timedOut'].includes(test.status) && (!result.executedProductIds.includes(id) ||
          test.attempts.at(-1)?.status !== test.status || !test.attempts.every(a => Number.isFinite(Date.parse(a.startTime)) &&
          Number.isFinite(a.ms) && a.ms >= 0))) throw Error('Нет подтверждённой попытки ' + id);
    }
  }
  // Only Runner publication metadata can change when publishing the same execution.
  const { docId: _doc, journal: _url, published: _published, ...immutable } = result;
  const resultPath = relative(root, resolve(root,path));
  const record = { ...common, result: resultPath, report: join(dirname(resultPath), 'report.md'),
    sha: result.codeRevision, digest: hash(JSON.stringify(immutable)) };
  return { kind: 'legacy' as const, result, record, dir };
}

function validateCampaignPlan(root: string, result: RunResultV2, sources: RunSource[]) {
  if (!result.expectedProductIds.length) throw Error('Для волны требуется продуктовый план Runner.');
  const setup = json(join(root, 'automation/catalog/web-pc.json')).tests.find((test: Entry) => test.id === result.setupId);
  for (const { id, file, project } of [...result.expectedSetup, ...result.expected]) {
    const source = id === result.setupId && setup
      ? { file: setup.file, registryUuid: setup.registryRowId }
      : sources.find(s => s.testId === id);
    const pair = result.tests[id][project];
    if (!source?.registryUuid || file !== source.file?.replace('tests/web-pc/', '') ||
      pair.registryRowId !== undefined && pair.registryRowId !== source.registryUuid ||
      pair.registryRowId === undefined && !result.registry.uncheckedIds.includes(id)) {
      throw Error('План, файл или UUID волны не совпадают для ' + id + ' · ' + project);
    }
  }
}
