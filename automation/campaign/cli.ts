import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { parse } from 'dotenv';
import { readCurrentSnapshot, refreshSnapshot } from '../runner/backup';
import { ROOT, redact } from '../runner/env';
import { redactor } from '../runner/export-redaction';
import { juxtToken } from '../runner/juxt';
import { fields } from './juxt';
import { coordinate, type Request } from './coordinator';
import { CampaignJuxt } from './juxt';
import { captureBaseline } from './state';

const actions = ['init','open','claim','register','attach-run','close','sync-pending','resume','verify'] as const;

function safeErrorMessage(error: unknown, loadedToken = ''): string {
  const message = error instanceof Error ? error.message : 'Ошибка кампании.';
  const knownTokens = [loadedToken, process.env.JUXT_TOKEN_CODEX ?? '', process.env.JUXT_TOKEN ?? ''];
  return redact(redactor(knownTokens)(message));
}

export async function main(argv: string[]) {
  const [action,...args]=argv;
  if (!actions.some(a=>a===action)) throw Error('Команда кампании: ' + actions.join(', '));
  const {values:v}=parseArgs({args,options:{
    campaign:{type:'string'},wave:{type:'string'},source:{type:'string'},revision:{type:'string'},kind:{type:'string'},
    'blocked-reason':{type:'string'},draft:{type:'string'},file:{type:'string'},result:{type:'string'},review:{type:'string'},
    'push-sha':{type:'string'},'github-proof':{type:'string'},offline:{type:'boolean'},'retry-access':{type:'boolean'},
  }});
  if (!v.campaign || !/^[a-z\d][a-z\d_-]*$/i.test(v.campaign)) throw Error('Ожидается --campaign <id>.');
  if (['open','attach-run','close'].includes(action) && (!v.wave || !/^[1-9]\d*$/.test(v.wave))) throw Error('Ожидается --wave <номер>.');
  if (['register','claim'].includes(action) && !v.source) throw Error('Ожидается --source <uuid>.');
  if (v.kind && !['smoke','regress'].includes(v.kind)) throw Error('Вид: smoke или regress.');
  const req: Request = { action:action as Request['action'], wave:v.wave ? Number(v.wave) : undefined, source:v.source?.toLowerCase(),revision:v.revision,
    kind:v.kind as Request['kind'], draft:v.draft, file:v.file, blockedReason:v['blocked-reason'], result:v.result,
    pushSha:v['push-sha'],proof:v['github-proof'], review:v.review, retryAccess:v['retry-access'] };
  const directory=join(ROOT,'private/campaigns',v.campaign), live=join(directory,'live-source');
  let token='';
  let client: CampaignJuxt | undefined;
  let clientLoaded = false;
  function loadClient() {
    if (clientLoaded || v.offline || action === 'resume') return client;
    clientLoaded = true;
    token=juxtToken();
    const privateFile=join(ROOT,'private','.env.juxt');
    if (!token && process.env.R7_NO_DOTENV!=='1' && existsSync(privateFile)) token=juxtToken(parse(readFileSync(privateFile)));
    if (token) client = new CampaignJuxt(token, 18000);
    return client;
  }
  let fallback: string | undefined;
  const result=await coordinate({root:ROOT,directory,campaignId:v.campaign,offline:v.offline,loadClient,refreshBinding:async(id,uuid)=>{
    // The exporter must import the manifest after bindCatalog has published the new entry.
    const proc=Bun.spawn([process.execPath,'--no-env-file','automation/runner/export.ts'],{
      cwd:ROOT,env:{...process.env,JUXT_TOKEN_CODEX:token},stdout:'ignore',stderr:'pipe' });
    const [code,diag]=await Promise.all([proc.exited,new Response(proc.stderr).text()]);
    if (code!==0) throw Error('Повторить экспорт снимка Runner. '+redactor([token])(redact(diag)).slice(0,260));
    const current=await readCurrentSnapshot();
    if (!current.webPc.rows.some(r=>r.id===uuid && r.data[fields.id]===id)) throw Error('В снимке Runner нет ожидаемой привязки.');
    return current.directory;
  },capture:async()=>{
    let fresh=false;
    const snapshotClient = loadClient();
    if (snapshotClient) try { await refreshSnapshot(live,snapshotClient,undefined,[token]); fresh=true; }
    catch(error) { fallback=redactor([token])(redact(error instanceof Error?error.message:'Juxt недоступен')); }
    const pair=existsSync(join(live,'current.json')) ? await readCurrentSnapshot(live) : await readCurrentSnapshot();
    const codeSha=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
    return captureBaseline(v.campaign!,pair,{mode:fresh?'live':'verified-snapshot',directory:pair.directory,codeSha});
  }},req).catch(error => {
    throw Error(safeErrorMessage(error, token));
  });
  console.log(JSON.stringify({...result,...(fallback && {snapshotFallback:fallback})},null,2));
  return result.code;
}
if (import.meta.main) {
  try { process.exitCode=await main(process.argv.slice(2)); }
  catch(error) { console.error(safeErrorMessage(error)); process.exitCode=1; }
}
