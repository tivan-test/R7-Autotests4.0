import { expect, test } from 'bun:test';
import { makeRunPlan } from '../runner/run';
import { executePreparedPlan, preparationState } from '../runner/preparation';
import { buildRunResult, parsePlaywrightReport } from '../runner/run-result';
import { ensureSessionLifetime } from '../runner/session-lifetime';
import type { BrowserId } from '../runner/browsers';
import { engineProjects, normalizeEngineTargets } from '../runner/engine-targets';
import { tmpdir } from 'node:os';

const catalog = ['SM-0001', 'SM-0002', 'RG-0179'].map((id, i) => ({
  id, title: id, tags: [i === 2 ? '@regress' : '@smoke', '@accounts-' + (i+1)],
  file: id + '.ts', projects: ['chromium'],
}));
const plan = makeRunPlan(catalog, { browsers: ['chromium'] });
async function scenario(badConfig = 0, badLogin = 0, pending = false, selected = plan, setupOK = true) {
  const commands: string[] = [];
  let productEnv: Record<string,string> = {};
  const { blocked, preparation } = await executePreparedPlan(selected, {
    configure(role) { if (role === badConfig) throw Error('Не задан R7_USER' + role + '_LOGIN.'); return {['R7_USER'+role+'_PASSWORD']:'fixture'}; },
    async ensure() {}, ready: () => true,
    async setup() { commands.push('setup'); return setupOK; },
    async login(role) { commands.push('login'+role); if (role === badLogin) throw Error('UI failed'); },
    async expiry() { commands.push('expiry'); return pending ? { readyAfter: '2030-01-01T00:00:00.000Z' } : {}; },
    async products(pairs, env) { productEnv = env; commands.push(...pairs.map(pair => pair.id)); },
  });
  const { result } = await buildRunResult({ plan:selected, blocked, preparation, runDir:tmpdir(), operationId:'fixture', startedAt:new Date(),
    stand:null, finished:true, diagnostics:[], failures:[], signal:null, playwrightExitCode:null });
  return { commands, result, productEnv };
}
test('missing П3 credentials still run setup and one/two-role products', async () => {
  const {commands,result} = await scenario(3);
  expect(commands).toEqual(['setup','login2','SM-0001','SM-0002']);
  expect(result.tests['RG-0179'].chromium).toMatchObject({ status:'blocked', attempts:[] });
  expect(result.expectedProductIds).toEqual(['SM-0001','SM-0002','RG-0179']);
  expect(result.tests['RG-0179'].chromium.reason).toContain('П3');
});

test('session renewal is serialized between individual products even in a single-role selection', async () => {
  const selected = makeRunPlan([
    {id:'SM-0001',title:'one',tags:['@smoke','@accounts-1'],file:'one.ts',projects:['chromium']},
    {id:'SM-0002',title:'two',tags:['@smoke','@accounts-1'],file:'two.ts',projects:['chromium']},
  ],{browsers:['chromium']});
  const facts:string[]=[];
  await executePreparedPlan(selected, {
    configure: () => ({}), setup: async () => {facts.push('setup');return true;},
    login: async () => {}, expiry: async () => ({}),
    ensure: async role => {facts.push('ensure'+role);}, ready: () => true,
    products: async pairs => {expect(pairs).toHaveLength(1);facts.push(pairs[0].id);},
  });
  expect(facts).toEqual(['setup','ensure1','SM-0001','ensure1','SM-0002']);
});

test('failed mid-run renewal blocks only future dependent cases and preserves already completed ones', async () => {
  const selected=makeRunPlan(['SM-0001','SM-0002','SM-0003'].map((id,i)=>({id,title:id,
    tags:['@smoke', i===2?'@accounts-1':'@accounts-2'],file:id+'.ts',projects:['chromium']})),{browsers:['chromium']});
  const ran:string[]=[];let renewals=0;
  const state=await executePreparedPlan(selected,{
    configure:()=>({}),setup:async()=>true,login:async()=>{},expiry:async()=>({}),
    ensure:async role=>{if(role===2 && ++renewals===2)throw Error('renewal unavailable');}, ready: () => true,
    products:async pairs=>{ran.push(...pairs.map(pair=>pair.id));},
  });
  expect(ran).toEqual(['SM-0001','SM-0003']);
  expect([...state.blocked.keys()]).toEqual(['SM-0002:chromium']);
  expect(state.preparation).toHaveLength(1);
  expect(state.preparation[0].role).toBe('П2');
});
test('П2 login failure leaves single-role products eligible and records separate preparation', async () => {
  const {commands,result,productEnv} = await scenario(0,2);
  expect(productEnv).toEqual({R7_USER1_PASSWORD:'fixture'});
  expect(commands).toEqual(['setup','login2','login3','SM-0001']);
  expect(result.preparation?.[0].role).toBe('П2');
  expect(result.tests['SM-0002'].chromium.attempts).toEqual([]);
  expect(result.tests['RG-0179'].chromium.reason).toContain('П2');
});
test('П3 login failure leaves П1/П2 eligible; missing П2 settings also leave П1 eligible',async () => {
  expect((await scenario(0,3)).commands).toEqual(['setup','login2','login3','SM-0001','SM-0002']);
  expect((await scenario(2)).commands).toEqual(['setup','login3','SM-0001']);
});
test('missing primary configuration gives every pair, including setup, a zero-attempt blocked reason', async () => {
  const {commands,result} = await scenario(1);
  expect(commands).toEqual([]);
  expect(result.executedProductIds).toEqual([]);
  for (const projects of Object.values(result.tests)) for (const pair of Object.values(projects)) {
    expect(pair.status).toBe('blocked'); expect(pair.reason).toContain('П1'); expect(pair.attempts).toEqual([]);
  }
});
test('setup runs when only a blocked product was selected; failed setup never stages expiry',async () => {
  const expiryOnly = makeRunPlan(catalog, { browsers:['chromium'],ids:['RG-0179'] });
  expect((await scenario(3,0,false,expiryOnly)).commands).toEqual(['setup','login2']);
  expect((await scenario(0,0,false,plan,false)).commands).toEqual(['setup']);
});
test('future expiry is separately blocked with deadline while the rest executes; ready expiry executes',async () => {
  const {commands,result} = await scenario(0,0,true);
  expect(commands).toEqual(['setup','login2','login3','SM-0001','SM-0002','expiry']);
  expect(result.tests['RG-0179'].chromium.reason).toContain('2030-01-01');
  expect(result.preparation?.[0].readyAfter).toBe('2030-01-01T00:00:00.000Z');
  expect((await scenario()).commands).toContain('RG-0179');
});

test('later-role renewal cannot consume the earlier role reserve unnoticed', async () => {
  const selected=makeRunPlan(catalog,{browsers:['chromium'],ids:['SM-0002']});
  const valid=new Map([[1,true],[2,false]]);const facts:string[]=[];
  await executePreparedPlan(selected,{
    configure:()=>({}),setup:async()=>true,login:async()=>{},expiry:async()=>({}),
    ready:role=>valid.get(role)===true,
    ensure:async role=>{facts.push('ensure'+role);valid.set(role,true);if(role===2)valid.set(1,false);},
    products:async()=>{expect(valid.get(1)).toBe(true);expect(valid.get(2)).toBe(true);facts.push('product');},
  });
  expect(facts).toEqual(['ensure1','ensure2','ensure1','product']);
});

test('cancellation during renewal remains an interruption, not a false preparation failure',async()=>{
  const controller=new AbortController(), state=preparationState();
  const selected=makeRunPlan(catalog,{browsers:['chromium'],ids:['SM-0001']});
  let ran=false;
  await expect(executePreparedPlan(selected,{
    configure:()=>({}),setup:async()=>true,login:async()=>{},expiry:async()=>({}),ready:()=>true,
    ensure:async()=>{controller.abort('SIGINT');controller.signal.throwIfAborted();},products:async()=>{ran=true;},
  },state,controller.signal)).rejects.toBe('SIGINT');
  expect(ran).toBe(false);expect(state.preparation).toEqual([]);expect(state.blocked.size).toBe(0);
});

test('role failure is browser scoped and product attempts retain plan order', async () => {
  const profiles = ['firefox', 'webkit'] as const;
  const multiCatalog = [...catalog, { id: 'RG-0180', title: 'Three', tags: ['@regress', '@accounts-3'], file: 'three.ts', projects: [] }]
    .map(entry => ({ ...entry, projects: profiles }));
  const selected = makeRunPlan(multiCatalog, { browsers: [...profiles] });
  const ran: string[] = [];
  const logs: string[] = [];
  const state = await executePreparedPlan(selected, {
    configure: () => ({}),
    async setup(_env, browser) { logs.push('setup:' + browser); return true; },
    async login(role, browser) { if (role === 3 && browser === 'firefox') throw Error('fixture failure'); },
    async ensure(role, browser, verify) { if (verify) logs.push('probe:' + browser + ':' + role); },
    ready: () => true,
    async expiry(browser) { logs.push('expiry:' + browser); return {}; },
    async products(pairs) { for (const pair of pairs) ran.push(pair.id + ':' + pair.project); },
  });
  expect(ran).toEqual(selected.expected.filter(pair => pair.project !== 'firefox' || selected.accountCounts[pair.id] < 3)
    .map(pair => pair.id + ':' + pair.project));
  expect(logs.filter(log => log.startsWith('setup'))).toEqual(['setup:firefox', 'setup:webkit']);
  expect(logs.filter(log => log.startsWith('expiry'))).toEqual(['expiry:webkit']);
  expect(logs).toContain('probe:firefox:2');
  expect(logs).toContain('probe:webkit:3');
  const { result } = await buildRunResult({ plan:selected, ...state, runDir:tmpdir(), operationId:'fixture', startedAt:new Date(),
    stand:null, finished:true, diagnostics:[], failures:[], signal:null, playwrightExitCode:null });
  for (const id of ['RG-0179', 'RG-0180']) {
    expect(result.tests[id].firefox).toMatchObject({ status:'blocked', attempts:[] });
    expect(result.tests[id].webkit.status).toBe('missing');
  }
  expect(state.preparation).toMatchObject([{ role:'П3', browserId:'firefox' }]);
});

test('all engines prepare expiry at execution time and consume their own ready operation', async () => {
  const engineTargets = normalizeEngineTargets('all');
  const profiles = engineProjects(engineTargets);
  const selected = makeRunPlan(catalog.map(entry => ({ ...entry, projects: profiles })), {
    engineTargets, ids: ['RG-0179'],
  });
  const commands: string[] = [];
  const staged = new Set<BrowserId>();
  const consumed = new Set<BrowserId>();
  const readyAfter = '2030-01-01T00:00:00.000Z';
  let now = Date.parse(readyAfter) - 1;
  const run = () => executePreparedPlan(selected, {
    configure: () => ({}), setup: async () => true, login: async () => {},
    ensure: async () => {}, ready: () => true,
    async expiry(browserId) {
      commands.push('expiry:' + browserId);
      expect(consumed.has(browserId)).toBe(false);
      if (now < Date.parse(readyAfter)) {
        staged.add(browserId);
        return { readyAfter };
      }
      expect(staged.has(browserId)).toBe(true);
      return {};
    },
    async products([pair]) {
      commands.push('product:' + pair.project);
      expect(staged.delete(pair.project)).toBe(true);
      consumed.add(pair.project);
    },
  });

  const pending = await run();
  expect(commands).toEqual(['expiry:chromium', 'expiry:firefox', 'expiry:webkit']);
  expect([...pending.blocked.keys()]).toEqual(profiles.map(profile => 'RG-0179:' + profile));
  expect(pending.preparation).toMatchObject(profiles.map(browserId => ({ browserId, role: 'RG-0179', readyAfter })));
  expect(consumed.size).toBe(0);

  commands.length = 0;
  now++;
  const ready = await run();
  expect(commands).toEqual([
    'expiry:chromium', 'product:chromium', 'expiry:firefox', 'product:firefox', 'expiry:webkit', 'product:webkit',
  ]);
  expect([...consumed]).toEqual(profiles);
  expect(staged.size).toBe(0);
  expect(ready.blocked.size).toBe(0);
  expect(ready.preparation).toEqual([]);
});

test('a profile with sufficient cookie lifetime renews if a different profile revoked its live session', async () => {
  const profiles = ['firefox', 'webkit'] as const;
  const selected = makeRunPlan(catalog.slice(0, 2).map(entry => ({ ...entry, tags: ['@smoke', '@accounts-1'], projects: profiles })), {
    browsers: [...profiles],
  });
  let active: BrowserId | undefined;
  const events: string[] = [];
  const origin = 'https://stand.invalid';
  const now = 1_000_000;
  const read = () => ({ cookies: [{ name: 'team-at', domain: 'stand.invalid', path: '/', expires: now / 1000 + 900 }] });
  await executePreparedPlan(selected, {
    configure: () => ({}),
    async setup(_env, browserId) { active = browserId; return true; },
    async login() {},
    async ensure(_role, browserId, verify) {
      await ensureSessionLifetime(origin, {
        read, now: () => now,
        ...(verify && { verify: async () => { events.push('probe:' + browserId); return active === browserId; } }),
        renew: async () => { events.push('renew:' + browserId); active = browserId; },
      });
    },
    ready: () => true,
    async expiry() { return {}; },
    async products([pair]) {
      expect(active).toBe(pair.project);
      events.push(pair.id + ':' + pair.project);
    },
  });
  expect(events).toEqual([
    'SM-0001:firefox', 'SM-0001:webkit',
    'probe:firefox', 'renew:firefox', 'SM-0002:firefox',
    'probe:webkit', 'renew:webkit', 'SM-0002:webkit',
  ]);
});

test('a launched setup without an attempt keeps its Playwright status and blocks only its products', async () => {
  const profiles = ['firefox', 'webkit'] as const;
  const selected = makeRunPlan([{ ...catalog[0], projects: profiles }], { browsers: [...profiles] });
  const activity: string[] = [];
  const prep = await executePreparedPlan(selected, {
    configure: () => ({}),
    async setup(_env, browserId) { activity.push('setup:' + browserId); return browserId === 'webkit'; },
    login: async () => {}, ensure: async () => {}, ready: () => true, expiry: async () => ({}),
    async products([pair]) { activity.push('product:' + pair.project); },
  });
  expect(activity).toEqual(['setup:firefox', 'setup:webkit', 'product:webkit']);
  const passed = { workerIndex: 0, retry: 0, status: 'passed', duration: 1,
    startTime: '2026-11-24T08:00:00.000Z', annotations: [], attachments: [], errors: [] };
  const specs = [
    { file: selected.setupFile, title: 'SM-0000 Fixture',
      tests: [{ projectName: 'setup-webkit', annotations: [], expectedStatus: 'passed', results: [passed] }] },
    { file: selected.expected[0].file, title: 'SM-0001 Fixture',
      tests: [{ projectName: 'webkit', annotations: [], expectedStatus: 'passed', results: [passed] }] },
  ];
  for (const firefoxStatus of ['missing', 'skipped'] as const) {
    const firefoxSetup = firefoxStatus === 'missing' ? [] : [{
      file: selected.setupFile, title: 'SM-0000 Fixture', tests: [{
        projectName: 'setup-firefox', annotations: [{ type: 'skip', description: 'Synthetic filter' }],
        expectedStatus: 'skipped', results: [{ ...passed, status: 'skipped', workerIndex: -1 }],
      }],
    }];
    const report = parsePlaywrightReport(JSON.stringify({ errors: [], suites: [{ specs: [...firefoxSetup, ...specs] }] }));
    const { result } = await buildRunResult({ plan: selected, ...prep, report, runDir: tmpdir(), operationId: 'fixture',
      startedAt: new Date(passed.startTime), stand: null, finished: true, diagnostics: [], failures: [], signal: null, playwrightExitCode: 1 });
    expect(result.outcome).toBe('incomplete');
    expect(result.tests['SM-0000']['setup-firefox']).toMatchObject({ status: firefoxStatus, attempts: [] });
    expect(result.tests['SM-0001'].firefox).toMatchObject({ status: 'blocked', attempts: [] });
    expect(result.tests['SM-0000']['setup-webkit'].status).toBe('passed');
    expect(result.tests['SM-0001'].webkit.status).toBe('passed');
  }
});
