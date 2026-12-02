import type { BrowserId, BrowserProfile } from './browsers';

type EngineId = BrowserProfile['engine'];
type RegistryBrowserId = Exclude<BrowserId, 'chromium'>;

const definitions = {
  chrome: { label: 'Chrome', engine: 'chromium', column: 'chrome' },
  edge: { label: 'Edge', engine: 'chromium', column: 'edge' },
  yandex: { label: 'Yandex', engine: 'chromium', column: 'yandex' },
  firefox: { label: 'Firefox', engine: 'firefox', column: 'firefox' },
  safari: { label: 'Safari', engine: 'webkit', column: 'webkit' },
} as const satisfies Record<string, { label: string; engine: EngineId; column: RegistryBrowserId }>;

type EngineTarget = keyof typeof definitions;
export type EngineTargets = { version: 1; targets: readonly EngineTarget[] };

function isEngineTarget(value: unknown): value is EngineTarget {
  return typeof value === 'string' && Object.hasOwn(definitions, value);
}

export function normalizeEngineTargets(value = 'chrome'): EngineTargets {
  if (value.trim().toLowerCase() === 'all') return { version: 1, targets: Object.keys(definitions) as EngineTarget[] };
  const targets = new Set<EngineTarget>();
  for (const token of value.split(',')) {
    const name = token.trim().toLowerCase();
    const target = name === 'msedge' ? 'edge' : name === 'webkit' ? 'safari' : name;
    if (!isEngineTarget(target)) {
      throw Error(`--browsers в режиме движков ожидает chrome, edge, yandex, firefox, safari или all. Получено «${name}».`);
    }
    targets.add(target);
  }
  return { version: 1, targets: [...targets] };
}

export function engineProjects({ targets }: EngineTargets): EngineId[] {
  return [...new Set(targets.map(target => definitions[target].engine))];
}

export function isEngineTargets(value: unknown, projects: readonly string[]): value is EngineTargets {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 2 ||
      !('version' in value) || value.version !== 1 || !('targets' in value) ||
      !Array.isArray(value.targets) || !value.targets.length || !value.targets.every(isEngineTarget) ||
      new Set(value.targets).size !== value.targets.length) return false;
  const expected = engineProjects({ version: 1, targets: value.targets });
  return expected.length === projects.length && expected.every((project, index) => project === projects[index]);
}

export function engineColumns({ targets }: EngineTargets, project: BrowserId): RegistryBrowserId[] {
  return targets.map(target => definitions[target]).filter(({ engine }) => engine === project).map(({ column }) => column);
}

export function engineSelectionLabel(selection: EngineTargets): string {
  const names: Record<EngineId, string> = { chromium: 'Chromium', firefox: 'Firefox', webkit: 'WebKit' };
  const targets = selection.targets.map(target => definitions[target]).map(({ label, engine }) => `${label} → ${names[engine]}`);
  const engines = engineProjects(selection).map(engine => names[engine]);
  return `Цели реестра — ${targets.join(', ')}. Движки Playwright по плану — ${engines.join(', ')}.`;
}
