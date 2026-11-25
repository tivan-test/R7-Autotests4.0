import { test } from '@playwright/test';
import { appendFileSync } from 'node:fs';
import { basename,dirname } from 'node:path';

export function observePrecondition(stage: string, facts: Record<string,boolean|number>) {
  const label=process.env.R7_DRAFT_EVIDENCE;
  if (process.env.R7_DRAFT_WAVE!=='wave-06' || !label || !/^[a-z0-9-]+$/.test(label)) return;
  const uuid=basename(dirname(test.info().file));
  if (!/^[0-9a-f-]{36}$/.test(uuid)) return;
  appendFileSync('/app/diagnostic-results/'+label+'.preconditions.jsonl',JSON.stringify({uuid,stage,facts})+'\n',{mode:0o600});
}
