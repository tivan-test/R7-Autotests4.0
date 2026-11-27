import { expect, test } from 'bun:test';
import { makeRunPlan } from '../runner/run';
import { executePreparedPlan } from '../runner/preparation';
import { buildRunResult } from '../runner/run-result';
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
    async singleRole(pairs) { commands.push('setup', ...pairs.map(pair => pair.id)); },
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
  expect(commands).toEqual(['setup','login2','login3','expiry','SM-0001','SM-0002']);
  expect(result.tests['RG-0179'].chromium.reason).toContain('2030-01-01');
  expect(result.preparation?.[0].readyAfter).toBe('2030-01-01T00:00:00.000Z');
  expect((await scenario()).commands).toContain('RG-0179');
});
