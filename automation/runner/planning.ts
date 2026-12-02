import { webPcTests } from '../catalog/entries';
import type { AccountNumber } from './accounts';
import type { BrowserId } from './browsers';
import { engineProjects, type EngineTargets } from './engine-targets';
import {
  browserProjectIds, requiredAccountCount, selectProductIds, setupProjectName,
  type CatalogItem, type SelectionOptions,
} from './selection';

export type ProductTest = CatalogItem & { projects: readonly string[]; file: string };
export type RunPair = { id: string; project: BrowserId; file: string };
export type RunOptions = SelectionOptions & (
  { browsers: BrowserId[]; engineTargets?: never } | { browsers?: never; engineTargets: EngineTargets }
);
export type RunPlan = {
  setupId: typeof setupId;
  setupFile: string;
  setupProjects: string[];
  expectedProductIds: string[];
  expected: RunPair[];
  browsers: BrowserId[];
  engineTargets?: EngineTargets;
  additionalAccounts: AccountNumber[];
  accountCounts: Record<string, AccountNumber>;
};

export const setupId = 'SM-0000';
const testDirectory = 'tests/web-pc/';
const requiredSetup = webPcTests.find(test => test.id === setupId && test.role === 'setup');

function verifyProjects(test: ProductTest, projects: readonly string[]): void {
  const missing = projects.filter(project => !test.projects.includes(project));
  const extra = test.projects.filter(project => !projects.includes(project));
  if (test.projects.length !== new Set(test.projects).size) throw new Error(`повтор ID ${test.id}`);
  if (missing.length || extra.length) {
    throw new Error(`Каталог Playwright: ${test.id}, ${test.file}: отсутствуют проекты [${missing}], лишние [${extra}].`);
  }
}

export function verifySetupDiscovery(setups: readonly ProductTest[]): void {
  const [setup] = setups;
  const kindTags = setup?.tags.filter(tag => tag === '@smoke' || tag === '@regress');
  if (setups.length !== 1 || setup.id !== setupId || requiredSetup?.file !== testDirectory + setup.file ||
      kindTags?.length !== 1 || kindTags[0] !== '@smoke' || requiredAccountCount(setup) !== 1) {
    throw new Error('Ожидался один setup SM-0000 из манифеста с тегами @smoke и @accounts-1.');
  }
  verifyProjects(setup, browserProjectIds.map(setupProjectName));
}

export function verifyRequiredDiscovery(catalog: readonly ProductTest[]): void {
  const remaining = new Map(webPcTests.filter(spec => spec.role !== 'setup').map(spec => [spec.id, spec]));
  for (const test of catalog) {
    const spec = remaining.get(test.id);
    const kindTags = test.tags.filter(tag => tag === '@smoke' || tag === '@regress');
    if (!spec || spec.file !== testDirectory + test.file || kindTags.length !== 1 || kindTags[0] !== `@${spec.role}`) {
      throw new Error(`Каталог Playwright: незарегистрированная, повторная или несовпадающая проверка ${test.id} в ${test.file}.`);
    }
    verifyProjects(test, browserProjectIds);
    remaining.delete(test.id);
  }
  if (remaining.size) throw new Error(`В каталоге Playwright отсутствуют обязательные тесты: ${[...remaining.keys()].join(', ')}.`);
}

export function makeRunPlan(catalog: readonly ProductTest[], options: RunOptions): RunPlan {
  if (!requiredSetup) throw new Error('В манифесте нет setup SM-0000.');
  const expectedProductIds = selectProductIds(catalog, options);
  const browsers = options.engineTargets ? engineProjects(options.engineTargets) : [...new Set(options.browsers)];
  if (!browsers.length) throw new Error('--browsers ожидает непустой список.');
  const additionalAccounts = new Set<AccountNumber>();
  const accountCounts: Record<string, AccountNumber> = Object.create(null);
  const itemsById = new Map(catalog.map(item => [item.id, item]));
  const expected = expectedProductIds.flatMap(id => {
    const item = itemsById.get(id)!;
    const count = requiredAccountCount(item);
    accountCounts[id] = count;
    if (count >= 2) additionalAccounts.add(2);
    if (count === 3) additionalAccounts.add(3);
    return browsers.map(project => {
      if (!item.projects.includes(project)) throw new Error(`${id} отсутствует в проекте ${project}.`);
      return { id, project, file: item.file };
    });
  });
  if (!expectedProductIds.length) accountCounts[setupId] = 1;
  return {
    setupId,
    setupFile: requiredSetup.file.slice(testDirectory.length),
    setupProjects: browsers.map(setupProjectName),
    expectedProductIds,
    expected,
    browsers,
    ...(options.engineTargets && { engineTargets: options.engineTargets }),
    accountCounts,
    additionalAccounts: [...additionalAccounts].sort(),
  };
}
