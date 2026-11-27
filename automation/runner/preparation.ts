import type { AccountNumber } from './accounts';
import { redact } from './env';
import type { makeRunPlan } from './run';

type Plan = ReturnType<typeof makeRunPlan>;
type Env = Record<string, string>;
export type PreparationFact = {
  role: 'П1' | 'П2' | 'П3' | 'RG-0179';
  step: string;
  message: string;
  screenshot?: string;
  readyAfter?: string;
};
export class PreparationError extends Error {
  constructor(readonly step: string, message: string, readonly screenshot?: string) { super(message); }
}
type Operations = {
  configure(role: AccountNumber): Env;
  setup(env: Env): Promise<boolean>;
  singleRole(pairs: Plan['expected'], env: Env): Promise<void>;
  login(role: AccountNumber): Promise<void>;
  expiry(): Promise<{ readyAfter?: string }>;
  products(pairs: Plan['expected'], env: Env): Promise<void>;
};
export function preparationState() {
  return { blocked: new Map<string,string>(), preparation: [] as PreparationFact[] };
}
export async function executePreparedPlan(plan: Plan, ops: Operations, state = preparationState()) {
  const { blocked, preparation } = state;
  const env: Env = {};
  const peerEnvironments = new Map<AccountNumber, Env>();
  function record(role: PreparationFact['role'], step: string, error: unknown) {
    const message = error instanceof PreparationError ? error.message :
      step === 'Конфигурация' && error instanceof Error && /^(Не задан (?:R7_USER[123]_(?:LOGIN|PASSWORD|FULL_NAME)|CORP_LOGIN_HOST)|Неверный BASE_URL стенда)\.$/.test(error.message)
        ? error.message : 'Не удалось завершить подготовку.';
    const fact = { role, step: redact(error instanceof PreparationError ? error.step : step).slice(0,200), message: redact(message).slice(0, 380),
      ...(error instanceof PreparationError && error.screenshot && { screenshot:error.screenshot }) };
    preparation.push(fact);
    return [role, fact.step, fact.message].join(' · ');
  }
  try { Object.assign(env, ops.configure(1)); }
  catch (error) {
    const reason = record('П1','Конфигурация',error);
    for (const id of [plan.setupId, ...plan.expectedProductIds]) blocked.set(id, reason);
    return state;
  }
  // With one role Playwright's own setup dependency can execute the whole selection.
  if (!plan.additionalAccounts.length) {
    await ops.singleRole(plan.expected, env);
    return state;
  }
  if (!await ops.setup(env)) {
    for (const id of plan.expectedProductIds) blocked.set(id, 'Подготовка SM-0000 не прошла.');
    return state;
  }
  for (const role of plan.additionalAccounts) {
    let step = 'Конфигурация';
    try {
      const roleEnv = ops.configure(role);
      step = 'Корпоративный вход';
      await ops.login(role);
      peerEnvironments.set(role, roleEnv);
    } catch (error) {
      const reason = record(`П${role}`, step, error);
      for (const [id, count] of plan.accountCounts) {
        if (count >= role && !blocked.has(id)) blocked.set(id, reason);
      }
    }
  }
  const expiryId = 'RG-0179';
  if (plan.accountCounts.has(expiryId) && !blocked.has(expiryId)) {
    try {
      const { readyAfter } = await ops.expiry();
      if (readyAfter) {
        const message = 'Ожидается истечение ссылки. Проверка возможна с ' + readyAfter + '.';
        blocked.set(expiryId, message);
        preparation.push({ role:expiryId, step:'Срок приглашения', message, readyAfter });
      }
    } catch (error) { blocked.set(expiryId,record(expiryId, 'Подготовка приглашения',error)); }
  }
  const eligible = plan.expected.filter(pair => !blocked.has(pair.id));
  if (eligible.length) {
    const required = Math.max(...eligible.map(pair => plan.accountCounts.get(pair.id)!));
    for (const [role, values] of peerEnvironments) {
      if (role <= required) Object.assign(env, values);
    }
    await ops.products(eligible, env);
  }
  return state;
}
