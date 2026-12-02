import type { AccountNumber } from './accounts';
import type { BrowserId } from './browsers';
import { redact } from './env';
import type { RunPair, RunPlan } from './planning';
import { setupProjectName } from './selection';

type Env = Record<string, string>;
export type PreparationFact = {
  role: 'П1' | 'П2' | 'П3' | 'RG-0179';
  browserId?: BrowserId;
  step: string;
  message: string;
  screenshot?: string;
  readyAfter?: string;
};
export class PreparationError extends Error {
  constructor(readonly step: string, message: string, readonly screenshot?: string) { super(message); }
}
type Operations = {
  configure(role: AccountNumber, browserId: BrowserId): Env;
  setup(env: Env, browserId: BrowserId): Promise<boolean>;
  ensure(role: AccountNumber, browserId: BrowserId, verify: boolean): Promise<void>;
  ready(role: AccountNumber, browserId: BrowserId): boolean;
  login(role: AccountNumber, browserId: BrowserId): Promise<void>;
  expiry(browserId: BrowserId): Promise<{ readyAfter?: string }>;
  products(pairs: RunPair[], env: Env): Promise<void>;
};
export function preparationState() {
  return { blocked: new Map<string, string>(), preparation: [] as PreparationFact[] };
}

export async function executePreparedPlan(plan: RunPlan, ops: Operations, state = preparationState(), signal?: AbortSignal) {
  const { blocked, preparation } = state;
  const environments = new Map<BrowserId, ReadonlyMap<AccountNumber, Env>>();
  let lastActiveBrowser: BrowserId | undefined;
  const allRoles = [1, 2, 3] as const;
  let uncheckedRoles = new Set<AccountNumber>();
  const expiryId = 'RG-0179';
  const pairKey = (id: string, project: string) => id + ':' + project;

  function activate(browserId: BrowserId, previouslyPrepared: boolean) {
    if (lastActiveBrowser === browserId) return;
    lastActiveBrowser = browserId;
    uncheckedRoles = new Set(previouslyPrepared ? allRoles : []);
  }

  function record(browserId: BrowserId, role: PreparationFact['role'], step: string, error: unknown) {
    const message = error instanceof PreparationError ? error.message :
      step === 'Конфигурация' && error instanceof Error && /^(Не задан (?:R7_USER[123]_(?:LOGIN|PASSWORD|FULL_NAME)|CORP_LOGIN_HOST)|Неверный BASE_URL стенда)\.$/.test(error.message)
        ? error.message : 'Не удалось завершить подготовку.';
    const fact = {
      browserId, role, step: redact(error instanceof PreparationError ? error.step : step).slice(0, 200),
      message: redact(message).slice(0, 380),
      ...(error instanceof PreparationError && error.screenshot && { screenshot: error.screenshot }),
    };
    preparation.push(fact);
    return [role, fact.step, fact.message].join(' · ');
  }

  function blockPairs(browserId: BrowserId, role: AccountNumber, reason: string, pairs = plan.expected) {
    for (const pair of pairs) {
      const key = pairKey(pair.id, pair.project);
      if (pair.project === browserId && plan.accountCounts[pair.id] >= role && !blocked.has(key)) {
        blocked.set(key, reason);
      }
    }
  }

  async function prepareBrowser(browserId: BrowserId) {
    signal?.throwIfAborted();
    const env = new Map<AccountNumber, Env>();
    environments.set(browserId, env);
    let primary: Env;
    try { primary = ops.configure(1, browserId); }
    catch (error) {
      signal?.throwIfAborted();
      const reason = record(browserId, 'П1', 'Конфигурация', error);
      blocked.set(pairKey(plan.setupId, setupProjectName(browserId)), reason);
      blockPairs(browserId, 1, reason);
      return env;
    }
    activate(browserId, false);
    if (!await ops.setup(primary, browserId)) {
      blockPairs(browserId, 1, 'Подготовка SM-0000 не прошла.');
      return env;
    }
    env.set(1, primary);
    for (const role of plan.additionalAccounts) {
      let step = 'Конфигурация';
      try {
        signal?.throwIfAborted();
        const roleEnv = ops.configure(role, browserId);
        step = 'Корпоративный вход';
        await ops.login(role, browserId);
        env.set(role, roleEnv);
      } catch (error) {
        signal?.throwIfAborted();
        const reason = record(browserId, `П${role}`, step, error);
        blockPairs(browserId, role, reason);
      }
    }
    return env;
  }

  if (!plan.expected.length) {
    for (const browserId of plan.browsers) await prepareBrowser(browserId);
    return state;
  }

  for (const [index, pair] of plan.expected.entries()) {
    signal?.throwIfAborted();
    const browserId = pair.project;
    const key = pairKey(pair.id, browserId);
    const prepared = environments.get(browserId);
    const env = prepared ?? await prepareBrowser(browserId);
    if (blocked.has(key)) continue;
    activate(browserId, true);
    const required = plan.accountCounts[pair.id];
    const roles = allRoles.filter(role => role <= required);

    function blockRole(role: AccountNumber, error: unknown) {
      const reason = record(browserId, `П${role}`, 'Обновление сессии', error);
      blockPairs(browserId, role, reason, plan.expected.slice(index));
    }

    async function ensureRoles() {
      // A slow later login can consume an earlier role's reserve. Recheck in bounded rounds.
      for (let round = 0; round < 3; round++) {
        for (const role of roles) {
          try {
            if (round === 0 || !ops.ready(role, browserId)) {
              await ops.ensure(role, browserId, uncheckedRoles.has(role));
              uncheckedRoles.delete(role);
            }
          } catch (error) {
            signal?.throwIfAborted();
            blockRole(role, error);
            return;
          }
        }
        if (roles.every(role => ops.ready(role, browserId))) return;
      }
      const stale = roles.find(role => !ops.ready(role, browserId));
      if (stale) blockRole(stale, new PreparationError('Срок сессии', 'Не удалось обеспечить срок сессии для следующего теста.'));
    }

    await ensureRoles();
    if (blocked.has(key)) continue;
    if (pair.id === expiryId) {
      try {
        const { readyAfter } = await ops.expiry(browserId);
        if (readyAfter) {
          const message = 'Ожидается истечение ссылки. Проверка возможна с ' + readyAfter + '.';
          blocked.set(key, message);
          preparation.push({ browserId, role: expiryId, step: 'Срок приглашения', message, readyAfter });
          continue;
        }
      } catch (error) {
        signal?.throwIfAborted();
        blocked.set(key, record(browserId, expiryId, 'Подготовка приглашения', error));
        continue;
      }
      if (!roles.every(role => ops.ready(role, browserId))) await ensureRoles();
      if (blocked.has(key)) continue;
    }
    signal?.throwIfAborted();
    await ops.products([pair], Object.assign({}, ...roles.map(role => env.get(role))));
  }
  return state;
}
