import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPlaywrightProcess } from '../runner/process';
import { allSpecs, parsePlaywrightReport } from '../runner/run-result';
import { ROOT, testEnv } from '../runner/env';

test('interrupt retains completed Playwright attempts and distinguishes active from unstarted tests', async () => {
  const dir=mkdtempSync(join(tmpdir(),'r7-interrupt-'));
  const controller=new AbortController();
  try {
    symlinkSync(join(ROOT,'node_modules'),join(dir,'node_modules'),'dir');
    writeFileSync(join(dir,'playwright.config.cjs'),`module.exports={testDir:'.',testMatch:'probe.spec.cjs',workers:1,retries:1,timeout:20000};`);
    writeFileSync(join(dir,'probe.spec.cjs'),`const {test,expect}=require('@playwright/test');const fs=require('node:fs');
      test('completed pass',()=>expect(1).toBe(1));
      test('completed failure with retry',()=>expect(1).toBe(2));
      test('active',async()=>{fs.writeFileSync(${JSON.stringify(join(dir,'active'))},'ready');await new Promise(r=>setTimeout(r,20000));});
      test('pending',()=>{});`);
    const running=runPlaywrightProcess(['--config',join(dir,'playwright.config.cjs'),'--reporter=json'],testEnv([]),controller.signal,{cwd:dir,graceMs:3000});
    const until=Date.now()+10000;
    while(!existsSync(join(dir,'active'))&&Date.now()<until)await Bun.sleep(20);
    expect(existsSync(join(dir,'active'))).toBe(true);
    controller.abort('SIGINT');
    const reply=await running;
    expect(reply.code).toBe(130);
    const specs=allSpecs(parsePlaywrightReport(reply.stdout).suites);
    const attempts=specs.map(s=>s.tests[0].results.filter(r=>r.workerIndex>=0).map(r=>r.status));
    expect(attempts).toEqual([['passed'],['failed','failed'],['interrupted'],[]]);
  } finally {controller.abort();rmSync(dir,{recursive:true,force:true});}
},15000);

test('forced phase shutdown terminates a busy worker as well as its CLI',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'r7-busy-worker-'));let worker=0;
  try {
    symlinkSync(join(ROOT,'node_modules'),join(dir,'node_modules'),'dir');
    writeFileSync(join(dir,'playwright.config.cjs'),`module.exports={testDir:'.',testMatch:'probe.spec.cjs',workers:1};`);
    writeFileSync(join(dir,'probe.spec.cjs'),`const {test}=require('@playwright/test');test('busy',()=>{require('node:fs').writeFileSync(${JSON.stringify(join(dir,'worker'))},String(process.pid));const end=Date.now()+6000;while(Date.now()<end){}});`);
    const reply=await runPlaywrightProcess(['--config',join(dir,'playwright.config.cjs'),'--reporter=json'],testEnv([]),undefined,{cwd:dir,timeoutMs:1500,graceMs:300});
    expect(reply.timedOut).toBe(true);expect(reply.signal).toBe('SIGKILL');
    worker=Number(readFileSync(join(dir,'worker'),'utf8'));
    const active=()=>{const state=Bun.spawnSync(['ps','-o','stat=','-p',String(worker)]).stdout.toString().trim();return !!state&&!state.startsWith('Z');};
    const until=Date.now()+500;while(active()&&Date.now()<until)await Bun.sleep(20);
    expect(active()).toBe(false);
  }finally{
    if(worker){try{process.kill(worker,'SIGKILL');}catch{/* already gone */}}
    rmSync(dir,{recursive:true,force:true});
  }
},10000);

test('the phase deadline interrupts a slow child before its authentication reserve is exhausted',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'r7-phase-budget-'));
  try {
    symlinkSync(join(ROOT,'node_modules'),join(dir,'node_modules'),'dir');
    writeFileSync(join(dir,'playwright.config.cjs'),`module.exports={testDir:'.',testMatch:'probe.spec.cjs',workers:1};`);
    writeFileSync(join(dir,'probe.spec.cjs'),`const {test}=require('@playwright/test');test('slow',async()=>{await new Promise(r=>setTimeout(r,5000));});`);
    const started=Date.now();
    const reply=await runPlaywrightProcess(['--config',join(dir,'playwright.config.cjs'),'--reporter=json'],testEnv([]),undefined,{cwd:dir,timeoutMs:1500,graceMs:500});
    expect(reply.timedOut).toBe(true);expect(reply.code).toBe(130);expect(Date.now()-started).toBeLessThan(3000);
    expect(allSpecs(parsePlaywrightReport(reply.stdout).suites)[0].tests[0].results[0].status).toBe('interrupted');
  }finally{rmSync(dir,{recursive:true,force:true});}
},10000);

test('a hung reporter is forcibly bounded after graceful interruption', async () => {
  const dir=mkdtempSync(join(tmpdir(),'r7-hung-reporter-'));const controller=new AbortController();
  try {
    symlinkSync(join(ROOT,'node_modules'),join(dir,'node_modules'),'dir');
    writeFileSync(join(dir,'playwright.config.cjs'),`module.exports={testDir:'.',testMatch:'probe.spec.cjs',workers:1};`);
    writeFileSync(join(dir,'probe.spec.cjs'),`const {test}=require('@playwright/test');test('active',async()=>{require('node:fs').writeFileSync(${JSON.stringify(join(dir,'active'))},'ready');await new Promise(r=>setTimeout(r,20000));});`);
    writeFileSync(join(dir,'reporter.cjs'),`module.exports=class{async onEnd(){await new Promise(()=>setInterval(()=>{},1000));}};`);
    const running=runPlaywrightProcess(['--config',join(dir,'playwright.config.cjs'),'--reporter='+join(dir,'reporter.cjs')],testEnv([]),controller.signal,{cwd:dir,graceMs:300});
    const until=Date.now()+10000;
    while(!existsSync(join(dir,'active'))&&Date.now()<until)await Bun.sleep(20);
    expect(existsSync(join(dir,'active'))).toBe(true);
    const began=Date.now();controller.abort('SIGTERM');
    const reply=await running;
    expect(reply.signal).toBe('SIGKILL');
    expect(Date.now()-began).toBeLessThan(2000);
  } finally {controller.abort();rmSync(dir,{recursive:true,force:true});}
},15000);
