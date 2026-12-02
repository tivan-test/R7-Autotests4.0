# R7 Cross-browser Implementation Plan

## Актуальное продолжение — 02.12.2026: движки на сервере

Пользователь возобновил работу и подтвердил проверки через движки. Этот раздел
заменяет прежнюю задачу обязательного локального запуска branded Яндекса.
Chrome/Edge/Яндекс используют Chromium, Firefox — Playwright Firefox, Safari —
WebKit. Фактический движок явно записывается в отчёте; старые результаты не
переименовываются. Полный текст решения — в актуальном уточнении спецификации.

- [x] Сохранить исходный diff и результаты остановленных/завершённых пилотов.
- [x] Убрать установленный агентом `/Applications/Yandex.app` в Корзину,
  сохранив пользовательские данные и исторические отчёты.
- [x] T7: выбор пяти названий, дедупликация движков, сохранённый план колонок,
  отчёты с фактическим движком и адресное изменение галочек.
- [x] T4/T7: серверный образ с движками и подтверждённой редакцией исходников;
  запуск без установки брендовых приложений на Mac и без Rosetta-подмены.
- [x] Проверить небольшой реальный набор в трёх движках, затем выполнить
  независимое spec/code/evidence review, исправить замечания и коммитить.
- [ ] Продолжать T5/T8 партиями по 10 существующих ID с указанным ранее ревью
  после прогонов. Не заявлять готовность остальных пар по результату пилота.

Checkout: `/Users/t1/R7/R7-Autotests4.0/.superpowers/worktrees/cross-browser-navigation-9`.
Архив исходного diff: `private/engine-runner-20261202/before-engine-change.patch`.
Принята и опубликована редакция `5984bf4dbf7d3ee1df8205cdc32d5d1483bb0792`.
Batch 1: SM-0001–SM-0010, операция `dcfb1236-8329-4f46-b943-7652cfc788a8`,
30/30 product + 3/3 setup retry0 pass. Независимые spec/evidence и code reviews
приняты после исправления замечаний. 71 служебная проверка + TypeScript прошли.
Runner опубликовал отчёт Juxt 3514, подтвердил 50 пар / 10 строк; независимое
перечитывание подтвердило сохранность защищённых полей. Код тестов не менялся.
[Доказательства и ревью](../../automation/cross-browser/engine-runner-acceptance.md).
Полный discovery: 1023 записи в 341 файле; это не полный прогон.
Следующая партия: SM-0011–SM-0020. Остальные 330 продуктовых сценариев не
приняты этим checkpoint. Точное состояние и команды — в handoff.

## Возобновление 02.12.2026 — согласовано пользователем

Продолжать существующую архитектуру и этот план. Сначала T6: существующий
SM-0001 в настоящем Яндекс Браузере; новые ID и копии сценариев не создавать.
Реализация и фактический прогон предшествуют независимому ревью пилота.
Затем T5/T8 выполнять партиями по 10 существующих строк: сверка критериев,
адаптация общих функций при необходимости, прогоны выбранных браузеров,
сильное независимое spec/code-review всей партии, исправления и адресная
повторная проверка, коммит и checkpoint. Последняя партия может быть меньше 10.
Прежние требования ревью каждого мелкого изменения заменены этим порядком.

- [ ] T6 pilot: SM-0001, точная среда Яндекса, результат и ревью после прогона.
- [ ] T7: привести publisher к существующим Chrome/Edge/Firefox/Safari/Yandex;
  Safari означает согласованную проверку WebKit. Не создавать удалённые колонки.
  Подтверждённое актуальное падение снимает только отметку соответствующего
  браузера; непроверенные пары не меняются, старый результат не затирает новый.
- [ ] T5/T8: вести перечень партий по 10 ID и результаты по каждой паре.

Один успешный пилот не разрешает записать совместимость всего Яндекса.
Блокировки, пропуски и непроверенное происхождение результата не являются pass.

## Partial release checkpoint - 2026-12-01

This release stops at the independently accepted T5 DOM-NAV batch, SM-0001 through SM-0009. Tested source: `34bec4e6ff169b8aff0538d3f2beea5e98ce69bc`; operation `08e48a4d-ad46-4804-bc1c-c5e746238e1b`; 36/36 product pairs and 4/4 setup passed at retry0. Only these 9 cases are the confirmed release scope. Other existing source files remain dependencies or unaccepted-for-release cases. Full T5/T8 acceptance remains OPEN.

User amendment 01.12.2026: registry uses browser names only. Safari column represents the explicitly agreed WebKit engine check; actual runtime identity stays WebKit. Removed WebKit/Chromium columns must not be recreated. This supersedes older table-label rules for this publication, without claiming the Apple Safari application ran. The old automated publisher is not yet adapted to this amendment; use local execution until that follow-up is independently accepted.

Release branch: `release/cross-browser-navigation-9`. [Scope, evidence and usage](../../automation/cross-browser/navigation-9-release.md). Product code in this branch is the exact tested source; only release documentation was added. This partial release does not accept or publish unfinished PROFILE/APPEARANCE changes.

Published and read back: GitHub branch `release/cross-browser-navigation-9`, initial commit `6f14702cae53a0cc7d651d45a381c27bdee389e0`; registry 3282 updated only SM-0001..SM-0009 with 36 browser marks and exact source links. [Publication receipt](../../automation/cross-browser/navigation-9-publication.md). Work on further scenarios remains paused. No fresh product execution is claimed by this documentation update.


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Расширить существующие web-pc сценарии на Chrome, Edge, Firefox и WebKit с точным выбором прогонов, доказуемыми результатами и отдельным исследованием Яндекса.

**Architecture:** Один набор TypeScript-сценариев запускается проектами Playwright. Реестр браузеров, планирование пар и подготовка сессий обеспечивают единое поведение Runner; существующая публикация расширяется без потери исторических данных. Selenium и настоящий Safari в текущий объём не входят.

**Tech Stack:** TypeScript, Playwright Test, Bun, Docker Compose, существующий Runner и Juxt. На основании прочитанного HEAD: Playwright `1.64.1`, Docker Bun `1.4.4`, TypeScript `~5.9`; использовать согласованный lockfile, не обновлять зависимости попутно.

**Spec:** [../specs/2026-11-30-r7-cross-browser.md](../specs/2026-11-30-r7-cross-browser.md)

## Global Constraints

- Согласованы TypeScript + Playwright и общие сценарии; Selenium требует отдельного решения.
- `all` означает ровно `chrome,edge,firefox,webkit`; default browser `chrome`, runtime `docker`.
- WebKit не является Safari; Chromium не является Chrome; никакой скрытой подмены.
- Сохраняются `workers: 1`, `retries: 1`, последовательные продуктовые процессы и изоляция аккаунтов.
- Не менять авторские поля ручного кейса, ID, UUID, связи и смысл предусловий.
- `blocked`, `skipped`, `not-run`, `interrupted` не являются успешным продуктовым результатом.
- Изменённые specs/setup требуют обновления SHA-256; секреты, state и raw результаты остаются в `private/`.
- Полная основная приёмка требует актуальных результатов всех N × 4 пар; инфраструктурная готовность учитывается отдельно.
- Фактическое состояние отмечается чекбоксами и подтверждающими результатами ниже. Согласование архитектуры не означает, что команды уже работают или браузеры уже проверены.

## Review Focus

1. **Выбран WebKit + regress:** Runner не добавляет Chromium и не теряет RG-пары. Тест T2 `regress uses requested browsers only`.
2. **Chrome отсутствует / неверный бинарник Яндекса:** нет запуска заменителя и ложного pass. Тест T4 `missing channel never falls back` и T6 `unverified yandex is blocked`.
3. **Ошибка П3 или устаревшая сессия одного браузера:** здоровые пары продолжаются, state чужого браузера не читается. Тесты T3 `role failure is browser scoped` и `state is bound to browser and account`.
4. **Прерванный запуск / старый журнал / повтор публикации:** нет новых галочек, дат и дубликатов без доказательства. Тесты T7 `partial run preserves previous facts`, `legacy webkit never updates Safari`.
5. **Отрицательная UI-проверка стала пустой в другом движке:** сломанное действие не даёт зелёный результат. Тест T5 `negative assertion rejects missing control` на изменённых helpers; полная сверка T8.

---

## Как выполнять и отмечать работу

Использовать SDD в смысле работы от спецификации: требование → задача → проверка → ревью → подтверждённый результат. Рекомендуемый способ исполнения — свежий исполнитель на задачу, затем независимый spec-review, затем code-review. Исполнитель не принимает собственную задачу. Ревью получает spec, diff, точные команды, exit codes, артефакты и список ограничений. Если отдельный агент недоступен, сохранить `awaiting-independent-review`; не изображать независимую проверку. Подготовка этого плана прошла самопроверку автора, не независимое ревью реализации.

После каждого проверяемого шага обновлять чекбокс и `../progress/2026-11-30-r7-cross-browser-handoff.md`. До долгого прогона записывать команду/операцию/путь результата, после — исход. Завершение задачи требует доказательств, ревью и сохранённого коммита. Если Git-запись недоступна, сохранить безопасный patch и статус `blocked: commit`, не придумывать SHA.

Выполнять задачи последовательно. Параллельные агенты могут читать и ревьюить, но не запускают общий стенд одновременно. Каждый новый исполнитель читает spec, plan, handoff и действующие AGENTS.md. Не выполнять `git reset --hard`, массовую очистку `private/`, удаление expiry volume или чужих объектов.

## Карта файлов

Все пути ниже относительно **реального корня R7-Autotests4.0**. Документы и исходники ведутся в рабочем checkout; его абсолютный путь и актуальный HEAD записаны в handoff.

| Файл | Действие и ответственность |
|---|---|
| `automation/runner/browsers.ts` | Новый: канонические браузеры, алиасы, профили запуска |
| `automation/runner/planning.ts` | Новый: чистый расчёт плана и проверка discovery, выделенные из run.ts |
| `automation/runner/browser-environment.ts` | Новый: проверка наличия и фактической идентичности браузера |
| `automation/runner/browser-evidence.ts` | Новый: версии и сведения о среде, необходимые для результата |
| `automation/runner/cross-browser-coverage.ts` | Новый: проверка полноты матрицы и актуальности доказательств |
| `playwright.config.ts` | Общие продуктовые проекты и отдельная подготовка каждого браузера |
| `automation/runner/selection.ts`, `run.ts` | Выбор, CLI, orchestration и сохранение полного плана |
| `automation/runner/accounts.ts`, `preparation.ts`, `session-lifetime.ts` | Подготовка/обновление сессий в выбранном профиле |
| `tests/web-pc/setup/SM-0000-login.setup.ts` | Один setup-сценарий, параметризованный проектом |
| `tests/web-pc/fixtures/`, `smoke/`, `regress/` | Только адресные изменения, определённые инвентаризацией T0/T5 |
| `automation/catalog/web-pc.json`, `entries.ts` | Стабильная регистрация, хеши, чтение каталога |
| `automation/runner/run-result.ts`, `juxt-run.ts`, `publish-run.ts`, `journal-document.ts` | Версии результатов, честные browser mappings, безопасная публикация |
| `run-tests`, `docker/runner/Dockerfile`, `docker/runner/entrypoint.sh`, `docker-compose.yml` | Native/Docker вход, установка и проверка окружения |
| `automation/checks/*cross-browser*.test.ts` | Новые сфокусированные контракты; конкретные имена ниже |
| `automation/checks/runner-selection.test.ts`, `accounts-session.test.ts`, `runner-preparation.test.ts`, `runner-session-lifetime.test.ts`, `juxt-publication.test.ts` | Расширение существующих проверок поведения |
| `docs/automation/cross-browser/` | Реестр исходного состояния, аудит, матрица, результаты исследования, ревью и приёмка |
| `README.md`, `START.md` | Проверенные команды и ограничения после реализации |

Точное множество изменяемых продуктовых файлов нельзя честно назвать до аудита всех fixtures. T0 создаёт `inventory.json` с существующими путями, T5 — `adaptation-batches.md` с точными Files/Tests для каждой партии **до её изменения**. Это обязательные исполняемые приложения плана, а не разрешение на произвольный рефакторинг.

## Общие интерфейсы между задачами

Следующие типы определить в указанных задачах; не создавать отдельную конкурирующую модель в каждой задаче.

```ts
// T1: automation/runner/browsers.ts
type BrowserId = 'chrome' | 'edge' | 'firefox' | 'webkit' | 'yandex' | 'chromium';
type BrowserProfile = {
  id: BrowserId; engine: 'chromium' | 'firefox' | 'webkit';
  channel?: 'chrome' | 'msedge'; executablePath?: string;
  core: boolean; experimental: boolean;
};
normalizeBrowsers(value: string | undefined): BrowserId[];
browserProfile(id: BrowserId, env: Readonly<Record<string, string | undefined>>): BrowserProfile;

// T2: automation/runner/planning.ts
type ProductTest = CatalogItem & { projects: readonly string[]; file: string };
type RunPair = { id: string; project: BrowserId; file: string };
type RunOptions = SelectionOptions & { browsers: BrowserId[] };
type RunPlan = {
  setupId: 'SM-0000'; setupProjects: string[]; expectedProductIds: string[];
  expected: RunPair[]; browsers: BrowserId[]; additionalAccounts: AccountNumber[];
  accountCounts: Record<string, AccountNumber>;
};
makeRunPlan(catalog: readonly ProductTest[], options: RunOptions): RunPlan;

// T4: automation/runner/browser-evidence.ts
type BrowserEvidence = {
  requested: BrowserId; actual: BrowserId; version: string;
  os: string; arch: string; playwrightVersion: string;
  runtime: 'native' | 'docker'; emulated: boolean;
};
// T4: automation/runner/browser-environment.ts
type BrowserAvailability =
  | { status: 'ready'; evidence: BrowserEvidence }
  | { status: 'blocked'; requested: BrowserId; reason: string };
probeBrowser(profile: BrowserProfile): Promise<BrowserAvailability>;

// T8: automation/runner/cross-browser-coverage.ts
type PairEvidence = {
  id: string; browser: BrowserId; operationId: string;
  outcome: 'passed' | 'flaky' | 'failed' | 'blocked' | 'skipped' | 'interrupted' | 'not-run';
  applicable: boolean; artifact: string; finishedAt: string;
};
type CoverageSummary = { expected: number; passed: number; missing: RunPair[];
  unresolved: RunPair[]; complete: boolean };
summarizeCoverage(expected: readonly RunPair[], evidence: readonly PairEvidence[]): CoverageSummary;
```

`CatalogItem`, `SelectionOptions`, `AccountNumber` импортировать из существующих модулей; `only: 'all'` нормализовать до отсутствия `only`, не расширять ProductKind до третьего реального типа теста. `accountCounts` — все выбранные ID, включая setup при его отдельном запуске. План не требует переписывать существующую внутреннюю модель результата: новые поля и проекция PairEvidence добавляются адаптером, чтение старых схем сохраняется.

## T0. Зафиксировать исходный контракт и точный объём

**Files:** Create `docs/automation/cross-browser/baseline.md`, `inventory.json`, `criteria-map.md`; Update handoff. Read `AGENTS.md`, `README.md`, `START.md`, каталог, существующие планы и отчёты.

**Interfaces:** Consumes действующий checkout и источники ручных критериев; Produces `inventory.json` со схемой `{revision, productCount, cases:[{id,file,role,registryRowId,sourceSha256,accounts,fixturePaths}], manualWithoutAutomation:[]}`. Для нерешённых ручных строк хранить UUID, ссылку и причину; не изобретать им SM/RG ID.

- [x] Получить рабочий checkout `coverage/web-pc-campaign`, прочитать инструкции, выполнить `git status --short` и `git rev-parse HEAD`; записать SHA и чужие изменения. Создать отдельную рабочую ветку `feat/cross-browser-playwright` по принятому workflow, не перезаписывая существующую одноимённую ветку.
- [x] Сверить отличие от `8f5d0f6c3a1b123e6b0fbd14973b845ea20bc247`; прочитать изменённые Runner/criteria до переноса решений. Если архитектура существенно изменилась — обновить эту часть плана с причиной, сохранив согласованный объём.
- [x] Сформировать inventory из `webPcTests` и реальных файлов, прочитать связанные ручные строки и действующие критерии Juxt. Зафиксировать N и исходную матрицу; историческое 356 не копировать как актуальное число.
- [x] Выполнить `rg -n 'chromium|newCDPSession|connectOverCDP|accountStatePath|prepareAccounts|participant\(|clipboard|permissions|launch\(|waitForTimeout|test\.(skip|fixme)' tests automation playwright.config.ts`. Каждый существенный hit классифицировать: запуск / общая fixture / бизнес-контракт / осознанный service test. Не заменять все строки механически.
- [x] Снять базовые проверки: `bun --no-env-file run typecheck`, `bun --no-env-file run lint`, `R7_NO_DOTENV=1 bun --no-env-file test automation/checks`, `./run-tests --list`. Зафиксировать exit codes, имена упавших проверок и prerequisites; исторический зелёный отчёт не заменяет текущий baseline.
- [x] Spec-review исходного объёма: подтвердить связи, неизменяемые критерии, блокеры и точные рисковые fixtures; записать в `docs/automation/cross-browser/reviews.md`.
- [x] Коммитить только созданные документы: `git add docs/automation/cross-browser docs/superpowers` и `git commit -m "docs: record cross-browser baseline and execution plan"`; записать SHA и следующий шаг T1. Не включать `private/`.

## T1. Ввести единый реестр браузеров

**Files:** Create `automation/runner/browsers.ts`; Modify `automation/runner/selection.ts`; Test `automation/checks/cross-browser-registry.test.ts`.

**Interfaces:** Produces BrowserId, BrowserProfile, normalizeBrowsers, browserProfile из общего контракта. `coreBrowserIds` — readonly массив `['chrome','edge','firefox','webkit']`. Профиль Яндекса без пути получает заведомо несуществующий путь `/__r7_yandex_not_configured__/browser`, чтобы конфигурация могла перечислить тесты, но никогда не запустила Chromium вместо Яндекса.

- [x] Написать тест `canonical browser selection has no silent aliases`:

```ts
expect(normalizeBrowsers(undefined)).toEqual(['chrome']);
expect(normalizeBrowsers('all')).toEqual(['chrome','edge','firefox','webkit']);
expect(normalizeBrowsers('msedge,edge,firefox')).toEqual(['edge','firefox']);
expect(normalizeBrowsers('chromium')).toEqual(['chromium']);
expect(() => normalizeBrowsers('safari')).toThrow('Safari');
expect(() => normalizeBrowsers('chrome,')).toThrow();
expect(() => normalizeBrowsers('all,yandex')).toThrow();
expect(browserProfile('chrome', {})).toMatchObject({ engine:'chromium', channel:'chrome' });
expect(browserProfile('edge', {})).toMatchObject({ channel:'msedge' });
expect(browserProfile('yandex', {}).executablePath).toBe('/__r7_yandex_not_configured__/browser');
```

- [x] Запустить `R7_NO_DOTENV=1 bun --no-env-file test automation/checks/cross-browser-registry.test.ts`; ожидается FAIL из-за отсутствующего нового модуля/контракта.
- [x] Реализовать реестр и нормализацию. Пустая строка, неизвестный browser, `all` в CSV — ошибка. Алиас только `msedge → edge`. CSV дедуплицируется с сохранением порядка пользователя; `all` имеет фиксированный порядок.
- [x] Повторить команду теста и typecheck: PASS, без подмены branded профилей. Довести старые импорты `browserNames` до согласованного реестра, не изменяя пока фактические сценарии.
- [x] Выполнить независимые spec-review и code-review; закрыть замечания, записать отчёт.
- [x] `git add automation/runner/browsers.ts automation/runner/selection.ts automation/checks/cross-browser-registry.test.ts docs/automation/cross-browser/reviews.md` и `git commit -m "feat: define explicit browser profiles and aliases"`; обновить handoff.

## T2. Общая матрица Playwright и точный выбор Runner

**Files:** Create `automation/runner/planning.ts`; Modify `playwright.config.ts`, `automation/runner/run.ts`, `selection.ts`, `automation/checks/runner-selection.test.ts`; Test `automation/checks/cross-browser-planning.test.ts`. Setup fixture изменяется в T3, здесь фиксируется discovery-контракт.

**Interfaces:** Consumes T1; Produces RunPlan/makeRunPlan. `run.ts` реэкспортирует makeRunPlan для существующих потребителей. `verifyRequiredDiscovery(catalog: readonly ProductTest[]): void` находится в planning.ts. Все шесть профилей объявляются для discovery; каждый имеет `setup-<BrowserId>` с единственным SM-0000. Продуктовые проекты используют одинаковый testMatch для smoke и regress.

- [x] Написать `regress uses requested browsers only`, `setup is per selected browser`, `invalid filters fail before preparation`; расширить текущий fixture `runner-selection.test.ts`:

```ts
const rg = { id:'RG-0001', title:'RG-0001 Example', tags:['@regress','@accounts-3'],
  file:'regress/RG-0001-fixture.spec.ts', projects:['chrome','edge','firefox','webkit','yandex','chromium'] };
expect(makeRunPlan([rg], { browsers:['webkit','firefox'], only:'regress' })).toMatchObject({
  expected:[{id:'RG-0001',project:'webkit',file:rg.file},{id:'RG-0001',project:'firefox',file:rg.file}],
  browsers:['webkit','firefox'], setupProjects:['setup-webkit','setup-firefox'], additionalAccounts:[2,3]
});
expect(makeRunPlan([rg], {browsers:['webkit'],ids:['SM-0000']})).toMatchObject({
  expected:[], setupProjects:['setup-webkit'], browsers:['webkit']
});
```

В отдельном CLI subprocess-тесте проверить `--only all`, повтор `--only`, пустой CSV, неизвестный ID, неверный regex, `--ids` + `--grep`, пустую выборку: ошибки до вызова login; `--list` без env и бинарников работает в native dependencies environment.

- [x] Запустить `R7_NO_DOTENV=1 bun --no-env-file test automation/checks/cross-browser-planning.test.ts automation/checks/runner-selection.test.ts`; ожидается FAIL по старому принудительному Chromium и единственному setup.
- [x] Выделить чистое планирование, убрать ветку `@regress → ['chromium']`, сохранить sort/dedup/проверки каталога. Сначала сортируются выбранные case ID существующим правилом smoke перед regress, затем для каждого ID — browsers в нормализованном порядке. `expected` не меняется при блокировке среды.
- [x] Создать одинаковые product projects для всех профилей и setup-зависимости `setup-<id>`. Убрать прежнее использование Chrome storageState для всех проектов; путь получает project/browser, реализация T3. Direct Playwright и Runner должны выбирать один и тот же профиль, Runner по-прежнему запускает продукт с `--no-deps` после своей подготовки.
- [x] Обновить discovery: один логический SM-0000 представлен шестью setup projects и не считается шестью ручными кейсами; каждый product ID встречается один раз в каждом профиле. Отсутствующий/лишний зарегистрированный кейс — ошибка.
- [x] Проверить тесты, typecheck и локальный discovery. Для `--list --browsers all --only regress` ожидать ровно `count(regress) × 4`, без `chromium`; smoke/all аналогично.
- [x] Независимые spec-review и code-review, затем коммит **точного списка Files этой задачи**: `git commit -m "feat: plan selected cases across browser projects"`; обновить handoff.

## T3. Подготовка П1/П2/П3 в выбранном браузере

**Files:** Modify `automation/runner/accounts.ts`, `preparation.ts`, `session-lifetime.ts`, `run.ts`, `playwright.config.ts`, `tests/web-pc/setup/SM-0000-login.setup.ts`, `automation/catalog/web-pc.json`; Test `automation/checks/accounts-session.test.ts`, `runner-preparation.test.ts`, `runner-session-lifetime.test.ts`, new `cross-browser-accounts.test.ts`. Точные дополнительные call sites — из inventory T0, перечислить перед изменением в reviews.md.

**Interfaces:** `accountStatePath(account: AccountNumber, browser: BrowserId): string`; `prepareAccounts(accounts: readonly AccountNumber[], browser: BrowserId, signal: AbortSignal): Promise<void>` (адаптировать существующие callbacks без потери диагностики). `participant(browser: Browser, account: AccountNumber, options)` сохраняет Browser переданный тестовой fixture; options расширяется обязательным `browserId: BrowserId`. Preparation state ключуется `(browserId, account)`, expiry — существующим ресурсным контрактом, без изменения server-time.

- [x] Написать `state is bound to browser and account`, `role failure is browser scoped`, `renewal uses selected browser`. Ключевые assertions:

```ts
expect(accountStatePath(1,'webkit')).toMatch(/private\/auth\/webkit\/1\.json$/);
expect(accountStatePath(1,'chrome')).not.toBe(accountStatePath(1,'webkit'));
expect(accountStatePath(2,'webkit')).not.toBe(accountStatePath(1,'webkit'));
```

Через существующий injected ops fixture `runner-preparation.test.ts` смоделировать отказ П3 в Firefox: П1/П2 Firefox и все роли WebKit исполняются; только Firefox-пары `@accounts-3` blocked, у них 0 product attempts. Сменить baseURL/login: старый state отвергается; expired state WebKit обновляется WebKit launcher, не chromium. Пароли отсутствуют в диагностике.

- [x] Запустить `R7_NO_DOTENV=1 bun --no-env-file test automation/checks/cross-browser-accounts.test.ts automation/checks/runner-preparation.test.ts automation/checks/runner-session-lifetime.test.ts`; ожидается FAIL по неразделённым state/launch.
- [x] Передать BrowserId по всей цепочке setup → prepare → ensure/renew → participant. Реальный login и защищённая проверка сессии сохраняются. Метаданные привязки state не содержат пароль/токен; старые общие state не переносятся автоматически.
- [x] Сохранить ограниченные повторы подготовки, обработку AbortSignal и очистку контекстов. Проверить, что переключение браузеров не инвалидирует ранее подготовленную сессию незаметно: перед продуктовой парой действует существующий health-check/refresh.
- [x] Пересчитать SHA-256 setup и всех изменённых зарегистрированных файлов; обновить только соответствующие записи каталога. Проверить `bun --no-env-file run catalog-check`, typecheck и указанные тесты: PASS.
- [ ] На доступном стенде отдельно выполнить setup и выбранные кейсы с 1/2/3 участниками в четырёх профилях; точные ID брать из T0. Не выдавать synthetic tests за проверку корпоративного входа. При недоступном стенде сохранить blocker, не закрывать продуктовую приёмку.
- [x] Независимое ревью diff, ролей, state и cleanup; коммит точных изменённых файлов `fix: scope account preparation to selected browser`; handoff.


## T4. Проверяемые Docker/native среды и сведения о браузере

**Files:** Create `automation/runner/browser-environment.ts`, `browser-evidence.ts`; Modify `run-tests`, `docker/runner/Dockerfile`, `docker/runner/entrypoint.sh`, `docker-compose.yml`, `automation/runner/run.ts`; Test `automation/checks/cross-browser-environment.test.ts`; Create `docs/automation/cross-browser/environments.md`.

**Interfaces:** Consumes BrowserProfile; Produces BrowserEvidence/BrowserAvailability/probeBrowser. `probeBrowsers(ids: readonly BrowserId[]): Promise<BrowserAvailability[]>` сохраняет порядок и не прекращает остальные проверки при отказе одного профиля. Launch используется только с явно выбранными engine/channel/path. `run-tests --runtime native|docker` удаляет runtime-флаг и передаёт остальные аргументы без переинтерпретации кавычек.

- [x] Написать `missing channel never falls back`, `wrapper preserves argument boundaries`, `list does not launch browsers`. Mock launch для Chrome возвращает отсутствие канала: результат blocked, вызовов default Chromium — 0. Аргумент grep с пробелами/скобками доходит одним argv. `--list` не вызывает probe/login. Некорректный runtime даёт error до Docker/Bun запуска.
- [x] Запустить `R7_NO_DOTENV=1 bun --no-env-file test automation/checks/cross-browser-environment.test.ts`; ожидается FAIL из-за отсутствия preflight/runtime-контракта.
- [x] Реализовать preflight наличия и версии; BrowserEvidence формируется из реально запущенного процесса и среды, не только из названия проекта. Для Chrome/Edge проверять branded channel/исполняемый файл; одного userAgent недостаточно. Не выводить секреты и полный личный путь executable в публичный отчёт.
- [x] Установить Chrome/Edge в образе через CLI закреплённой версии Playwright; проверить совместимость на Linux amd64. Playwright package/image должны совпадать. Native launcher использует тот же Runner, env-loader, result paths и межпроцессный lock на том же `private/runs`; при невозможности эквивалентного lock native заблокирован до исправления.
- [x] Добавить `--check-env`; отсутствие бинарника отражается как blocked и ненулевой exit, без входа в продукт. В обычном запуске сохранить все requested пары, выполнить доступные профили, вернуть incomplete/nonzero при недоступных.
- [x] Выполнить unit tests, typecheck, сборку образа из известной редакции, `./run-tests --check-env --browsers all`, native preflight на целевом хосте. Записать OS/arch/runtime/emulation/version и точные команды в environments.md. Не объявлять непроверенные ARM/Linux/macOS комбинации поддержанными.
- [x] Независимое ревью launcher, locks и отсутствие fallback; коммит `feat: verify browser runtime before product runs`; handoff.


## T5. Перенести сценарии без ослабления ручных критериев

**Files:** Create `docs/automation/cross-browser/adaptation-batches.md`; Modify конкретные `tests/web-pc/fixtures/...`, `.spec.ts` и `automation/catalog/web-pc.json` из inventory; Test соответствующие существующие contract checks, new `automation/checks/cross-browser-fixtures.test.ts`.

**Interfaces:** Consumes T0 inventory, общий Browser/BrowserContext Playwright, T1–T4. Produces общие сценарии с прежними ID/ожиданиями и документированным списком совместимости. Эта задача — повторяемый цикл по партиям с отдельным ревью/коммитом каждой партии; не один огромный diff.

- [x] Разбить audit hits на партии по общей fixture: login/participants, clipboard, native picker/upload/download, popup/editors, calls/media, остальные DOM-сценарии. Каждая партия содержит точные файлы, case ID, ручные UUID/критерии, затронутые браузеры, preconditions, команду и reviewer. Размер — один совместно проверяемый helper или группа тесно связанных кейсов.
- [ ] Для первой и каждой следующей партии записать наблюдаемое несоответствие/риск и добавить contract test, который способен отличить правильное действие от ложного успеха. Для `negative assertion rejects missing control` в synthetic fixture удалить целевой control и проверить rejection, затем восстановить control и проверить предусмотренный сценарий. Использовать реальное имя существующего helper из inventory, не создавать тест только на наличие строки в исходнике.
- [ ] Запустить конкретный новый contract test: ожидается FAIL по исходному дефекту; сохранить команду/вывод. Если текущая реализация уже корректна во всех профилях, не менять её ради TDD; записать подтверждённую переносимость и перейти к следующей партии.
- [ ] Исправить минимальный общий helper/сценарий. Не создавать копии `*-firefox.spec.ts`/`*-webkit.spec.ts`; для различий API оставить общий наблюдаемый результат. Не заменять browser-only операции API-подменой бизнес-результата.
- [ ] Проверить contract test на подходящих движках, пересчитать sourceSha256 изменённых specs/setup, выполнить catalog-check/typecheck/lint. Выполнить каждый затронутый продуктовый ID в четырёх основных браузерах с `--local`, сохранив попытки и cleanup. Сначала маленькая партия, затем расширение, чтобы не тратить полный прогон на один системный дефект.
- [ ] Spec-review сверяет все авторские пункты и реальные доказательства; code-review проверяет locators/waits/isolation/cleanup/переносимость. Блокер или баг продукта сохраняется отдельным результатом, не «лечится» ослаблением assert.
- [ ] Коммит только файлов партии с сообщением `fix: preserve <fixture> contract across browsers`; записать SHA, матрицу и оставшиеся партии. Повторить цикл до учёта всех зарегистрированных сценариев.

### Фактические партии T5

- [x] DOM-NAV: SM-0001..SM-0009, шесть общих specs усилены; точные пути, области UI, десять различных цифровых клавиш и фактическое закрытие окна. 200 контрактов в четырёх профилях, каталог7/typecheck/lint0. Два независимых spec/code-review после fix1 закрыли четыре Important; full6ffa2e9a, delta019d4454. Коммит — SDD task-5-dom-navigation-commit.json.
- [ ] DOM-NAV: 36 продуктовых пар на принятой редакции. Исходный SM-0001 на2c — только историческое наблюдение и runtime proof; требуется новый образ/допуск/прогон. У П1 наблюдался отключённый dialer; критерий не ослаблен.

- [x] CLIP-INVITE: минимальная общая правка UTF-8, доказательные negative/positive контракты в четырёх профилях macOS и Linux, отдельные spec/code-review, коммит исходников.
- [ ] CLIP-INVITE: 40 продуктовых пар; разрешение занять аккаунты получено, требуется подтверждённая среда редакции партии и проверка владельца lock перед реальным прогоном.
- [x] NATIVE-ATTACH / NATIVE-AVATAR-DIALOG / NATIVE-AVATAR-FILTER: общий helper и 11 specs; GTK-контракты Chrome/Edge/Firefox, документированный отказ WebKit; независимые spec/code-review после трёх раундов исправлений; исходники сохранены в `c031e10`.
- [ ] Native picker: 44 продуктовые пары. Сохраняются ограничение OS-диалога WebKit Linux, неподтверждённый продуктовый способ делегирования динамического input и проверка фактической эксклюзивности аккаунтов перед запуском. Разрешение пользователя получено.
- [x] Native picker: точная область и исследование среды сохранены; исходники приняты, продуктовая приёмка отдельно остаётся открытой.
- [x] Media: 9 specs переведены на общую fixture с наследованием проекта; фактические workers и native capture проверены в четырёх Linux-профилях. RG-0136 требует исходное видео, RG-0142 отклоняет отсутствие control. Независимые spec/code-review приняты после двух раундов; исходники сохранены в `446eab6`.
- [ ] Media: 36 продуктовых пар, включая RG-0066 для приёмки T3.
- [x] CLIP-MESSAGE / CLIP-DESCRIPTION: RG-0193 и RG-0264, настоящие copy/paste в четырёх Linux-профилях; независимые spec/code-review приняты после трёх раундов, коммит `529e7bf`.
- [ ] CLIP-MESSAGE / CLIP-DESCRIPTION: восемь продуктовых пар, нужны проверка владельца lock и актуальная среда; разрешение занять аккаунты получено.
- [x] OFFICE-WORD-VIEW / OFFICE-SLIDE: RG-0241, RG-0242 и RG-0292; нативный copy/paste в четырёх Linux-профилях, независимые spec/code-review после одного содержательного исправления и механической правки EOF. 12 синтетических контрактов прошли, коммит `c5297e7`.
- [ ] OFFICE-WORD-VIEW / OFFICE-SLIDE: 12 продуктовых пар; нужны проверка владельца lock, актуальный образ и проверка сохранения/повторного открытия на реальном Office. Разрешение занять аккаунты получено.
- [x] DOM-MESSAGE-REACTION: SM-0119, RG-0190/0191/0192; исходные helpers проходят контракты четырёх профилей, изменён только файл проверок. Независимые spec/code-review приняты после двух исправлений отрицательных контролей RG-0192, коммит `ad2ed86`.
- [ ] DOM-MESSAGE-REACTION: 16 продуктовых пар остаются `not-run`.

Остальные первичные партии и непроверенные части CALL-REACTIONS сохраняют статусы в `docs/automation/cross-browser/adaptation-batches.md`; глобальные пункты цикла выше не означают, что все партии уже завершены.

## T6. Исследовать и ограничить Яндекс

**Files:** Modify `automation/runner/browsers.ts`, `browser-environment.ts`; Test `automation/checks/cross-browser-yandex.test.ts`; Create `docs/automation/cross-browser/yandex-spike.md` и `automation/catalog/yandex-compatibility.json`.

**Interfaces:** `YandexCompatibility = {status:'compatible'|'incompatible'|'blocked'; os:string; osVersion:string; arch:string; browserVersion:string; playwrightVersion:string; evidence:string[]}`. Этот файл — результат исследования, не фиктивная гарантия. `checkYandexCompatibility(actual: BrowserEvidence, records: readonly YandexCompatibility[]): boolean` принимает только точное проверенное сочетание пяти полей с status compatible; неизвестные или отсутствующие значения не разрешают запуск. Отдельный `osVersion` закреплён в подготовленном T6 scope для проверки точной версии ОС. Первичный spike использует отдельный документированный экспериментальный запуск, его результат не публикуется как принятое покрытие.

- [x] Написать `unverified yandex is blocked`: запись compatible версии A не разрешает версию B/другую ОС; records=[] даёт false; неверный путь не вызывает запуск Chrome; `all` по-прежнему исключает Яндекс.
- [x] Запустить `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-yandex.test.ts`; содержательный RED — 2 pass / 14 fail, сохранён в task-6-report.md.
- [x] Реализовать gate для штатного Runner. Для исследования добавить `--experimental-yandex` только вместе с явным `--browsers yandex --local`; режим допускает ещё не проверенную версию, записывает experimental=true, но никогда не обходит проверку идентичности исполняемого файла. Сочетание с публикацией отклоняется. В README основной интерфейс не обещает работу неподтверждённой версии.
- [ ] Провести spike на фактически доступном официальном бинарнике: запуск/закрытие, вход 1/2/3 ролей, репрезентативные ID для popup, файлов, clipboard, media/native picker. Записать точные ID, версии, команды и два последовательных прогона. Недоступные возможности/среда дают blocked, доказанная несовместимость — incompatible; отсутствие ошибок в launch не означает compatible всего набора.
- [ ] Сформировать compatibility record только по фактам. Для полного покрытия запустить весь набор Яндекса; незавершённые пары остаются в матрице и не объявляются поддержанными. При incompatible/blocked закрыть именно исследование с отчётом и оставить поддержку открытой; Selenium автоматически не добавлять.
- [x] Независимое ревью исходников и имеющихся диагностических фактов/ограничений; тесты/typecheck; коммит `06fffff0e3dfc23f76abc45f3764c8cc86acaba6` — `feat: gate experimental Yandex runs by verified environment`; handoff разделяет принятый gate и заблокированный продуктовый spike/full coverage. Два продуктовых пункта выше остаются открытыми.

### Подготовка T6, отдельно от продуктовой совместимости

- [x] Официальный Yandex stable 26.11.1.1112-1: подпись InRelease, SHA пакета и изолированная установка проверены; отдельный image cc1945b2 прошёл T4 identity/launch/close. Default image c3 не менялся. Сборка содержит source80a, совместимость продукта не подтверждена.
- [x] Локальная UA-проба показала, что desktop preset скрывает YaBrowser и подставляет Windows/Chrome. Команды и факты сохранены в SDD `task-6-yandex-ua-probe-report.md`.
- [x] В T6 исправить общее неявное переопределение User-Agent, сохранив native UA и desktop viewport/input defaults; проверить и независимо принять вместе с gate. Product spike и compatible record остаются открытыми.

Исходники T6 приняты двумя независимыми Astra reviewers после двух раундов исправлений. Итоговый full patch `25f67c9077e8f2a8b1628f22728b801ed155aca9fc85dd610c5c6425847b1b36`: 18 путей; последний GREEN T6 + environment 34 pass / 296 assertions, typecheck 0; независимый code-review повторил три регрессии, 3 pass / 11 assertions. До исправлений сохранены RED для TS2345, отказа/таймаута close и повреждённого JSON. Ранее смежные проверки 66 pass + 5 Media skip. Команды и ограничения — task-6-report.md, gates — task-6-spec-rereview-2.md и task-6-code-rereview-2.md. Source commit `06fffff` сохранён отдельно от продуктового spike; каталог остаётся `[]`, совместимость не установлена.

## T7. Честная публикация браузеров и старых результатов

### Последовательные партии реализации

Разбиение сохраняет требования T7. Каждая партия проходит собственные spec/code-review и scoped commit; это не закрывает внешнюю приёмку T7.

- [ ] T7A: привязанные к фазе/попытке факты живого браузерного процесса и исполненного исходника. Отдельно подтверждать процесс, SHA и происхождение редакции. Проверить реальным изолированным Playwright, включая retry и дополнительный headed browser; старый publisher пока эти факты не потребляет.
- [x] T7A1: процесс и корреляция попыток приняты независимыми spec/code-review после одного раунда исправлений; коммит `96ecf4cda00846369c2a2db86ec0c82abf5015a6`. Source/revision пока unknown, существующие исходы и publisher не меняются. Итоговый patch `3177c087cdd23b5f3ec102a904fb427da6d0a991f17bb0b7c74bee3aff4a163f`, 12 source путей; точные команды — task-7a1-report.md. В исправлении macOS 6 pass/1 skip, Linux 6 pass/1 skip, Runner/env/T6 38 pass; typecheck 0. Независимые проверки: spec 5 pass/2 skip/111 assertions и 7 collector cases, code 5 pass/2 skip/92 assertions. Rosetta сохраняет guest-main-unverified; native Linux положительно не проверен. Minor по реальному таймауту OS helper передан финальному ревью.
- [x] T7A2: реализована диагностика границ и явно зафиксирован блокер доказательства. В fix1 удалён небезопасный Bun onLoad: независимые ревью доказали подмену повторно загружаемых байтов A вместо B. Закреплённый Bun 1.4.4 не даёт проверенного прозрачного fallback для позднего invalid UTF-8. Сохранены штатная загрузка, `source-loader-unavailable` без `observedSha256`, диагностика каталога/границ фазы, независимые process/revision. RED 0 pass/3 fail/24; постоянный native source/Runner GREEN 16 pass/1 Docker-only skip/548; направленный Docker 4 pass/107 включает require/import/query × valid/invalid/missing и реальный Chromium. После стираемой test-only аннотации typecheck 0 и collector 1 pass/23. Оба независимых scoped re-review приняли full patch `9b3f4f17f16db91a618327c3d5e5ee8a962a379cfa7354baa1fdb1f0c6af1a7f`, 8 source путей; коммит `31339928a9f3c62fb4b2627e96388a2a3c6a0381`. Это не подтверждает исполненные байты и не закрывает T7A; доверенная сборка остаётся отдельной задачей T8. Первоначальное Docker-зависание сохранено, причина не установлена.
- [x] T7B: самодостаточный result v2, безопасный legacy reader, общая строгая классификация/локальные отчёты и переходные барьеры publisher/кампании приняты независимыми spec/code-review после двух раундов. Восемь исходных замечаний и новая early-CLI redaction регрессия закрыты. Full patch `04018f50899bfb316974411a076333eca5b55286d8e10f57a899aa5b0d7ce97d`, 15 source путей; коммит `fe99c7dc24f109f885a30ff207ff38b1ced08a58`. После fix1 target25/service128/neighbors77 и typecheck прошли; после узкого fix2 campaign/redaction98 и typecheck прошли, независимый code-review повторил4 CLI/30 assertions, spec-review3 CLI. Команды/RED в task-7b-report.md. V2 публикация отложена до C1; кампания до C2. Legacy сохраняет историю/байты/квитанции без текущих галочек/дат/Git outcome writes. Actual source/revision остаются unknown/null.
- [ ] T7C: единый publisher/кампания, частичные обновления, защита истории/сторонних правок, полный readback и аддитивная миграция. Фактическая миграция и продуктовый replay имеют отдельные проверки ниже.
- [x] T7C1: standalone publisher/реестр/receipt и normal/resume; кампания сохраняет барьер v2 и отдельную legacy-привязку точно прочитанных bytes/hashes. Отдельные spec/code-review и commit. Принят после двух независимых review rounds: full8d3f0f27…, 13 путей; исходные8 и новые2 замечания закрыты, affected133/type0; source/runtime proof и продуктовая приёмка отдельно. Коммит `7b4c9a89e403dd8f1158258aaeb9a01f4a4046e6`; handoff/SDD task-7c1-commit.json.
- [x] T7C2: строгие v2 переходы кампании и snapshot через принятый C1, затем снять только кампанийный временный барьер. Legacy не становится основанием новых Git code/close/push. Принят независимыми spec/code-review после двух раундов: исходные8 и новые2 замечания закрыты, full783f5df7… (9 путей), finalaffected210/type0; независимые code6/38 и spec3/20. Коммит `43a2c3410a28fe844ac559e399e39aaf2528c81e`; handoff/SDD task-7c2-commit.json. Фактическая миграция и live acceptance остаются самостоятельными шагами.

Границы и зависимости записаны в SDD `task-7-batch-seams.md`; детали observer — `task-7-process-evidence-design.md`. Частный адаптер привязан к установленному Playwright 1.64.1 и при неизвестном API/образе даёт unknown. Предварительная проверка среды не доказывает исполнение попытки. Синтетические overlays не подтверждают исходный SHA образа как редакцию исполняемого кода.

**Files:** Modify `automation/runner/run-result.ts`, `juxt-run.ts`, `publish-run.ts`, `journal-document.ts`; Test existing `automation/checks/juxt-publication.test.ts`, new `cross-browser-publication.test.ts`; Create `docs/automation/cross-browser/juxt-migration.md`.

**Interfaces:** Consumes BrowserId/BrowserEvidence и существующие RunResult/RunUpdate. Добавить schemaVersion нового результата и безопасный reader старых схем. `registryBrowserColumn(id: BrowserId): 'Chrome'|'Edge'|'Firefox'|'WebKit'|'Yandex'|'Chromium'`. `browserCheckbox(outcome: PairEvidence['outcome'], applicable: boolean): boolean | undefined`: true только applicable passed; false applicable failed/flaky; undefined для blocked/skipped/interrupted/not-run либо неактуального результата. Поля результата, не выбранные этим прогоном, не обновляются.

- [x] Написать `legacy webkit never updates Safari`, `partial run preserves previous facts`, `publication replay is idempotent`, `stale report cannot overwrite newer result`:

```ts
expect(registryBrowserColumn('webkit')).toBe('WebKit');
expect(registryBrowserColumn('chromium')).toBe('Chromium');
expect(browserCheckbox('passed',true)).toBe(true);
expect(browserCheckbox('flaky',true)).toBe(false);
expect(browserCheckbox('blocked',true)).toBeUndefined();
expect(browserCheckbox('passed',false)).toBeUndefined();
```

На existing Juxt mock проверить: старый v1 webkit report не мутирует Safari; старый Chromium не подтверждает branded Chrome; частичный run не меняет дату невыполненной пары; повтор operationId не дублирует журнал; сторонняя правка даёт conflict, а не перезапись. Reader старого result сохраняет фактические попытки.

- [x] Запустить `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-publication.test.ts ./automation/checks/juxt-publication.test.ts`; ожидается FAIL по прежнему mapping/отсутствующим новым полям. Адресные RED C1 entry0/2, schema0/1 и registry0/1, последующие GREEN и независимое ревью сохранены в task-7c1-report.md; C2 добавил campaign/snapshot RED0/4 и два review fix rounds.
- [x] Добавить browser evidence в план/результат/HTML/журнал; actual browser берётся из T4. Раздельно показывать запуск продукта и публикацию; partial/blocked не теряются из expected. Сохранять существующие redaction, PNG, cleanup и resume-защиту. Приняты B/C1/C2; отсутствие source/revision proof остаётся явным unknown и не даёт продуктового зачёта.
- [x] Подготовить миграционный diff схемы Juxt: прочитанные UUID/типы, добавляемые WebKit/Chromium, сохранённые колонки, отчёт legacy данных. Ни одной операции переименования Safari или массового обнуления. Не подставлять выдуманные field UUID; получить их после создания и readback. При недоступной схеме оставить локальные результаты, публикацию blocked. Подготовка и независимое ревью сохранены в `docs/automation/cross-browser/juxt-migration.md` и SDD `task-7-migration-diff-review.md`. Применение двух пустых колонок и независимый readback выполнены 30.11 20:44 UTC; ниже остаётся открытой продуктовая публикация/replay.
- [ ] Применить подготовленную аддитивную миграцию в рамках согласованной реализации, перечитать её, проверить один фактический адресный прогон с публикацией. Убедиться, что Git code общий, WebKit затронул только свою колонку, Safari сохранён. Зафиксировать operationId, before/after и ссылку на журнал без секретов.
- [ ] Повторить публикацию того же сохранённого результата; проверить отсутствие дубликатов и регрессий. Проверить все service tests публикации/результатов, typecheck и независимое ревью миграции/истории. Коммит `fix: publish browser evidence without Safari or Chrome mislabeling`; handoff.

Миграция 30.11 в 20:44 UTC: добавлены только WebKit/Chromium; полные before/after 357 строк 3282 и 367 строк 3288 совпали. Адресный продуктовый WebKit и повтор публикации ещё не выполнялись, поэтому соответствующие чекбоксы выше остаются открытыми.

## T8. Подтвердить полную матрицу и оформить рабочие команды

**Files:** Create `automation/runner/cross-browser-coverage.ts`, `automation/checks/cross-browser-coverage.test.ts`, `docs/automation/cross-browser/acceptance.md`, `matrix.csv`; Modify `README.md`, `START.md`; Update handoff/reviews.

**Interfaces:** Consumes T2 RunPair и проекцию существующих результатов в PairEvidence; Produces CoverageSummary. CSV: `case_id,browser,status,source_sha256,code_revision,os,arch,browser_version,operation_id,artifact,review,blocker`. Не вручную рисовать pass: каждая запись привязана к сохранённому результату. `applicable` вычисляется сравнением сценария, исполняемых зависимостей, конфигурации и среды с проверяемой редакцией; не доверять флагу из непроверенного внешнего файла.

После выявленного в T7A2 ограничения Bun loader подтверждение native-исходника выполняется тремя последовательными партиями. Граница доверия — принятые локальные Git/OS/host helper, закреплённый Bun и frozen install. Вывод из неизменяемого образа хранится отдельно от непосредственно наблюдённых байтов; сам факт сборки не подтверждает попытку. Точный scope и интерфейсы — SDD `task-8-native-implementation-scope.md`, брифы партий и handoff.

- [x] T8N1: buildhost — точная связь Git/archive/lock/deps/pinned Bun, полный manifest и read-only UDRO, отдельный store вне writable data, атомарная квитанция и собственная уборка. Независимые spec/code-review приняты после fix1: 4 замечания закрыты, 16 host pass и отдельная реальная candidate-сборка1pass/5799entries. Full patch ea90ff2d…; коммит `00701f5d920b133ae9a8e77e958aac2d2b111f36`; handoff/SDD task-8-native-build-commit.json. Candidate2eb4103c… не является итоговой канонической runtime-сборкой.
- [x] T8N2: штатный wrapper/Runner/stock CLI из свежего read-only подключения, bundled Bun, изоляция env/cache, прежние роли/сессии/lock и host-привязка реальных процессов приняты после двух независимых раундов. Пять исходных Important и одна регрессия закрыты; full90708d31… (9 source путей), final host32 + actual native2/0skip, TS/Bun неизменны после fix1 16pass/type0. Source unknown и confirmed revision null сохранены до N3. Коммит `f15d8d735a63cab057ce05074a54d089990233fc`; handoff/SDD task-8-native-launch-commit.json.
- [x] T8N3: native per-attempt source/revision, строгий nativeExecution/reader и общий accessor приняты независимыми spec/code-review после fix1. Три reader-дефекта закрыты; full461a5e84… (16 путей), affected172/type0 и fresh normal native1/0skip, producer/host/cache неизменны после actual3/0skip с warmed A/B/C и retry. Сохранены legacy/direct и unknown при потере host. Коммит `2c7eb4cc5698553f7aec4464326e63a39f81ef69`; receipt — handoff/SDD task-8-native-attempt-commit.json. Канонический input audit/admission/build перед реальными продуктовыми парами остаётся отдельной runtime-проверкой.

- [x] Написать `coverage requires every current pair`: для двух кейсов × двух браузеров expected=4; один pass даёт passed=1, missing=3, complete=false; duplicate evidence не увеличивает счётчик; flaky/blocked/not-applicable pass не дают complete. Более поздний fail той же пары имеет приоритет над прежним pass. Две записи с одинаковым временем и противоречивым исходом — unresolved, не произвольный зелёный выбор.
- [x] Запустить `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-coverage.test.ts`; ожидается FAIL по отсутствию агрегатора.
- [x] Реализовать summarizeCoverage с выбором актуальной записи из нормализованной хронологии результатов. `finishedAt` (ISO UTC) читать из результата; для interrupted/not-run использовать время завершения/фиксации самой операции, не придумывать время продуктовой попытки. Полнота требует отсутствие missing/unresolved и passed===expected; expected=0 не признаётся полной продуктовой приёмкой.
Coverage pure batch accepted: source patch `af3a3321…`, RED missing module, GREEN20/45, typecheck0, companion274pass/5declared opt-in skips/0fail. Separate spec/code gates approved. Trusted archive/time/target projection and real matrix export remain mandatory; scope: SDD `task-8-coverage-projection-preflight.md`. Commit receipt: `task-8-coverage-commit.json`.

- [ ] Выполнить полный набор service checks, typecheck, lint, catalog-check. Зафиксировать коммит и собрать из него образ; сохранить revision/digest. Изменения после сборки требуют новой сборки; не подписывать dirty image SHA чистого checkout.
- [ ] Получить точный основной план `./run-tests --list --browsers all`, выполнить `./run-tests --check-env --browsers all`, затем `./run-tests --browsers all --local` на выделенных аккаунтах. Замерить время подготовки, каждого браузера, повторов и публикации. Для RG-0179 сохранить очередь/readyAfter и вернуться обычным запуском после готовности, не ждать два часа в worker.
- [ ] Сверить N × 4 пар и setup отдельно. Адресные исправления проходят T5 и новый соответствующий прогон; матрица сохраняет редакции и не переносит устаревшие pass. Общая fixture/config меняется — повторяются все затронутые пары, определяется по inventory; при неизвестном влиянии повторить основную матрицу.
- [ ] Опубликовать только подтверждённые сохранённые факты, сверить Juxt readback и даты, отдельно от успешности сценариев. Недоступные/упавшие пары перечислить как частичную сдачу с точным продолжением. Яндекс отражается отдельной матрицей/статусом, Safari — вне текущего покрытия.
- [ ] Обновить README/START целевыми командами из spec, фактически проверенными runtime/OS, новым default Chrome и сохранённым `chromium` diagnostic. Добавить экспериментальную команду spike, объяснение `all`, smoke/regress, журналов, старых результатов и команды продолжения публикации. Не обещать inline-плеер Juxt.
- [ ] Независимый reviewer запускает документированный малый набор и проверяет whole-branch diff, все R1–R12, незакрытые замечания, полноту и отсутствие выдуманных галочек. Коммит `docs: record verified cross-browser commands and acceptance`; сохранить итоговый handoff. Мерж/публикацию кода выполнять по действующему workflow репозитория и имеющимся полномочиям, не считать частью уже выполненной подготовки документов.

## Definition of Done задачи и проекта

Для задачи: необходимые тесты прошли; фактические проверки записаны; spec-review и code-review закрыты; коммит/patch доступен; чекбоксы и handoff совпадают с фактами. Блокер не закрывается галочкой; у него есть причина и следующий шаг.

Для проекта отдельно указать: (1) инфраструктура ready/partial; (2) основная продуктовая матрица complete/partial; (3) Yandex spike compatible/incompatible/blocked и отдельное full coverage; (4) Juxt publication confirmed/blocked; (5) независимое ревью accepted/open. Успех одного пункта не превращает остальные в успех.

## Самопроверка плана автором

- [x] Покрытие спецификации: R1/R5 → T0,T5; R2/R3 → T1,T2; R4 → T3; R6/R9 → T4; R7 → T6; R8 → T7; R10 → protocol/handoff; R11/R12 → T8.
- [x] Пять Review Focus имеют конкретные проверки в T2–T8.
- [x] Основные интерфейсы, пути и CLI согласованы; неопределённые продуктовые пути раскрываются обязательной инвентаризацией до изменения.
- [x] Сохранены старые критерии, история публикаций, blocked/expiry и защита авторских данных.
- [x] План содержит проверяемые шаги и тестовые контракты, а не полную реализацию.
- [x] Документ не заявляет, что кроссбраузерная реализация, прогоны, независимое ревью кода или публикация уже выполнены.

Независимое ревью реализации начинается при исполнении. Предпочтённый пользователем процесс SDD сохранён; менять его на исполнение без независимых gate нельзя незаметно.
