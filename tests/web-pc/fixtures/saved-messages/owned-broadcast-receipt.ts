import { type Page, type Response, type TestInfo } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export function trackBroadcast(page:Page,info:TestInfo,name:string) {
  const label=process.env.R7_DRAFT_EVIDENCE;
  const dir=label && /^[a-z0-9-]+$/.test(label) ? '/app/diagnostic-results/owned-recovery' : info.outputPath('owned-recovery');
  mkdirSync(dir,{recursive:true,mode:0o700});
  const filename=join(dir,'broadcast-'+randomUUID()+'.json');
  let id:string|undefined;
  function save(state:string) {
    const temp=filename+'.writing';
    writeFileSync(temp,JSON.stringify({source:basename(info.file),attempt:info.retry,label,name,id,state,at:new Date().toISOString()}),{flag:'wx',mode:0o600});
    renameSync(temp,filename);
  }
  async function watch(r:Response) {
    const path=new URL(r.url()).pathname;
    if (!r.ok()) return;
    const method=r.request().method(),marker='Описание_'+name;
    const read=method==='GET' && /\/room\/[\w-]+\/?$/.test(path);
    const creation=method==='POST' && /\/room\/?$/.test(path) && (r.request().postData()??'').includes(marker);
    if (!read && !creation) return;
    const reply=await r.json().catch(()=>undefined);
    const room=reply?.data?.room ?? reply?.data;
    if (typeof room?._id!=='string' || !/^[\w-]+$/.test(room._id) || room.description!==marker || id) return;
    if (read && path.replace(/\/$/,'').split('/').at(-1)!==room._id) return;
    id=room._id;
    save('identified');
  }
  save('prepared');
  page.on('response',watch);
  return {id:()=>id,removed:()=>save('removed'),close:()=>page.off('response',watch)};
}
