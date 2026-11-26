import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename,dirname,join } from 'node:path';
import { type TestInfo } from '@playwright/test';

export function diskFileIntent(info: TestInfo, name: string) {
  const key=randomUUID();
  const diagnostic=process.env.R7_DRAFT_EVIDENCE;
  const store=/^wave-(27|28|29)$/.test(process.env.R7_DRAFT_WAVE??'') && diagnostic && /^[a-z0-9-]+$/.test(diagnostic) && existsSync('/app/diagnostic-results') ?
    '/app/diagnostic-results/owned-recovery' : info.outputPath('owned-recovery');
  mkdirSync(store,{recursive:true,mode:0o700});
  const receipt=join(store,key+'.json');
  const record={source:basename(info.file),attempt:info.retry,diagnostic,name};
  let id: string | undefined;
  const write=(state:'attempted'|'created'|'removed') => {
    const temp=join(dirname(receipt),key+'.writing');
    writeFileSync(temp,JSON.stringify({...record,id,state,at:new Date().toISOString()}),{mode:0o600,flag:'wx'});
    renameSync(temp,receipt);
  };
  write('attempted');
  return {
    created(value: string) { id = value; write('created'); },
    removed() { write('removed'); },
  };
}

export function createdDiskFile(info: TestInfo, id: string, name: string) {
  const receipt = diskFileIntent(info, name);
  receipt.created(id);
  return receipt.removed;
}
