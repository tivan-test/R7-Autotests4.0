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
  ensure(role: AccountNumber): Promise<void>;
  ready(role: AccountNumber): boolean;
  login(role: AccountNumber): Promise<void>;
  expiry(): Promise<{ readyAfter?: string }>;
  products(pairs: Plan['expected'], env: Env): Promise<void>;
};
export function preparationState() {
  return { blocked: new Map<string,string>(), preparation: [] as PreparationFact[] };
}
export async function executePreparedPlan(plan: Plan, ops: Operations, state = preparationState(), signal?: AbortSignal) {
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
      signal?.throwIfAborted();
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
    } catch (error) { signal?.throwIfAborted(); blocked.set(expiryId,record(expiryId, 'Подготовка приглашения',error)); }
  }
  for (const [index, pair] of plan.expected.entries()) {
    signal?.throwIfAborted();
    if (blocked.has(pair.id)) continue;
    const required = plan.accountCounts.get(pair.id)!;
    const roles = ([1, 2, 3] as const).filter(role => role <= required);
    const block = (role: AccountNumber, error: unknown) => {
        const reason = record(`П${role}`, 'Обновление сессии', error);
        for (const future of plan.expected.slice(index)) {
          if (plan.accountCounts.get(future.id)! >= role && !blocked.has(future.id)) blocked.set(future.id, reason);
        }
    };
    // Renewals are serialized. A slow later login may consume an earlier role's reserve.
    for (let round = 0; round < 3; round++) {
      for (const role of roles) {
        try { if (round === 0 || !ops.ready(role)) await ops.ensure(role); }
        catch (error) { signal?.throwIfAborted(); block(role, error); break; }
      }
      if (blocked.has(pair.id) || roles.every(role => ops.ready(role))) break;
    }
    if (!blocked.has(pair.id)) {
      const stale = roles.find(role => !ops.ready(role));
      if (stale) block(stale, new PreparationError('Срок сессии', 'Не удалось обеспечить срок сессии для следующего теста.'));
    }
    if (blocked.has(pair.id)) continue;
    for (const [role, values] of peerEnvironments) {
      if (role <= required) Object.assign(env, values);
    }
    await ops.products([pair], env);
  }
  return state;
}
