# R7 cross-browser: состояние и передача агенту

Обновлено: 30 ноября 2026, МСК. Это рабочий журнал, следующий исполнитель обновляет его после каждого законченного шага и перед остановкой.

## Читать сначала

1. Действующие AGENTS.md реального checkout.
2. [Спецификация](../specs/2026-11-30-r7-cross-browser.md).
3. [План](../plans/2026-11-30-r7-cross-browser.md).
4. Этот файл, затем `docs/automation/cross-browser/baseline.md`, `inventory.json`, `reviews.md` и `matrix.csv`, когда они будут созданы.

## Текущая точка остановки

| Поле | Факт |
|---|---|
| Этап | T2 принят; следующий шаг T3 — браузерные сессии П1/П2/П3 |
| Архитектура | Согласованы TypeScript + Playwright; Chrome/Edge/Firefox/WebKit; Yandex spike; Selenium только отдельным будущим решением |
| Репозиторий | `https://github.com/tivan-test/R7-Autotests4.0` |
| Исходная ветка | `coverage/web-pc-campaign` |
| Прочитанный HEAD | `8f5d0f6c3a1b123e6b0fbd14973b845ea20bc247` |
| Локальный checkout | `/Users/t1/R7/R7-Autotests4.0/.superpowers/worktrees/web-pc-01` |
| Ветка реализации | `feat/cross-browser-playwright` |
| Коммит реализации | T0 `4a2915e`; T1 `1bc2e12`; T2 `26e845b` |
| Изменённый продуктовый код | Реестр browsers.ts и совместимый реэкспорт selection.ts; продуктовые сценарии не менялись |
| Продуктовые прогоны этой работы | Не выполнялись |
| Изменения Juxt этой работы | Не выполнялись |
| Независимое ревью реализации | T0 baseline/data ACCEPT; продуктовый код ещё не написан |
| Следующий точный шаг | T3: после T2 commit дать GO исполнителю по task-3-scope.md, начать с RED контрактов browser/account state |
| Блокеры выполнения | Product environment/accounts ещё не проверены; native service checks показывают clipboard-сбой, итог ожидается |

Не переносить старый гибридный дизайн из `outputs/r7-cross-browser-design.md`: он заменён текущей спецификацией. Не считать исторические Chrome/Safari галочки подтверждением branded Chrome/real Safari. Не принимать исторические числа кейсов за текущий каталог.

## Трекер задач

| Задача | Реализация | Spec-review | Code-review | Доказательство/коммит |
|---|---|---|---|---|
| T0 Baseline, inventory, критерии | done | accepted | n/a: документы | `4a2915e`; reviews.md |
| T1 Реестр браузеров | done | accepted | accepted | `1bc2e12`; reviews.md |
| T2 Projects и выбор пар | done | accepted | accepted | `26e845b`; reviews.md |
| T3 Аккаунты и сессии | not-started | not-started | not-started | — |
| T4 Среды и preflight | not-started | not-started | not-started | — |
| T5 Партии адаптации сценариев | not-started | not-started | not-started | — |
| T6 Яндекс spike / gate | not-started | not-started | not-started | — |
| T7 Juxt и история результатов | not-started | not-started | not-started | — |
| T8 Полная матрица и документация | not-started | not-started | not-started | — |

Допустимые статусы: not-started, in-progress, blocked, awaiting-review, done. У T5 вести отдельную строку на каждую партию. У T6 разделять завершение исследования и подтверждение полной совместимости. `done` допускается только при выполненных условиях соответствующей задачи.

## Шаблон checkpoint — заполнить до остановки

```text
Обновлено (ISO timestamp + timezone):
Агент / session reference:
Реальный путь checkout:
Ветка / HEAD / remote:
Задача / шаг / партия:
Последний завершённый чекбокс:
Последний коммит:
Незакоммиченные файлы и назначение каждого:
Сохранённый patch (если коммит недоступен):
Spec-review: reviewer / reviewed SHA / findings / resolution:
Code-review: reviewer / reviewed SHA / findings / resolution:
Последняя команда / cwd / exit code:
operationId / result.json / report / image digest:
Запущенный процесс / PID или session handle / lock owner:
Состояние П1/П2/П3: только готовность, без логинов/паролей/state:
Незавершённые собственные объекты / квитанции cleanup:
Expiry receipt / readyAfter / способ продолжения:
Публикация: not-requested / pending / confirmed / conflict + receipt:
Блокер: наблюдение, влияние, что снимет блокировку:
Следующая точная команда или действие:
Какие проверки после последнего изменения нужно повторить:
```

## Журнал прогонов

Пока записей нет. Добавлять каждую попытку с реальными значениями, включая провалы подготовки.

| Время | operationId | SHA / image | Команда | Браузеры/версии | Пар план/факт | Итог | Артефакт | Juxt readback |
|---|---|---|---|---|---|---|---|---|

Полные результаты хранить в предусмотренных Runner каталогах `private/runs/`; в этот файл не копировать секреты и storageState. Для передачи между машинами обеспечить доступ к приватным артефактам разрешённым способом, иначе указать evidence unavailable. Отсутствующий артефакт нельзя заменить воспоминанием агента.

## Протокол продолжения

1. Прочитать последний checkpoint и проверить фактические HEAD/status, процессы, lock и результаты. Нельзя автоматически повторять команду, которая могла ещё работать. Не завершать неизвестные процессы и не удалять lock без установления владельца.
2. Сверить запланированную редакцию с checkout. Чужие изменения сохранить. Проверить доступность артефактов последней операции и фактическое состояние публикации.
3. Если остановились на ревью — продолжить ревью того же diff. Изменённый после ревью код проверяется заново в затронутой области.
4. Если остановились на выполнении — прочитать result/checkpoint. Новый продуктовый запуск получает новый operationId; `--resume-publication` продолжает только публикацию и не исполняет сценарии.
5. Если истечение приглашения ещё не наступило — сохранить receipt/volume и readyAfter, выполнять независимые задачи; не подделывать время и не держать worker в ожидании.
6. Продолжить первый открытый шаг с удовлетворёнными зависимостями. После действия обновить чекбокс, доказательство и этот журнал. Пройденные проверки без новых изменений повторять только при обоснованной необходимости.

## Готовый запрос для следующего Codex

> Работай в R7-Autotests4.0. Сначала прочитай AGENTS.md, `docs/superpowers/specs/2026-11-30-r7-cross-browser.md`, `docs/superpowers/plans/2026-11-30-r7-cross-browser.md` и этот handoff. Реализуй согласованный вариант TypeScript + Playwright по первому открытому шагу. Сохраняй общие сценарии и ручные критерии. Веди чекбоксы, matrix, коммиты и checkpoint; выполняй независимые spec-review и code-review. Не выдавай наличие кода за успешный браузерный прогон. WebKit не отмечай как Safari, Chromium как Chrome. Яндекс сначала исследуй; Selenium без отдельного решения не добавляй. До остановки запиши точное продолжение и доступные артефакты. Если задача заблокирована, укажи факт и продолжай только независимые разрешённые шаги.

## Итоговые статусы при будущей сдаче

- [ ] Infrastructure accepted — проверки Runner и среды подтверждены.
- [ ] Core product coverage complete — все актуальные N × 4 пары прошли, нет скрытых пропусков.
- [ ] Yandex investigation completed — исход и проверенная среда документированы.
- [ ] Yandex full coverage confirmed — отдельный пункт, не обязателен для сдачи основных четырёх профилей.
- [ ] Juxt publication verified — фактическая публикация перечитана, история сохранена.
- [ ] Independent final review accepted — замечания закрыты или явно оставлены как ограничения частичной сдачи.

При любом незакрытом обязательном пункте итог обозначается partial с конкретными условиями продолжения.

## Active checkpoint (supersedes initial preparation table)

- Checkout: `/Users/t1/R7/R7-Autotests4.0/.superpowers/worktrees/web-pc-01`.
- Branch: `feat/cross-browser-playwright`; HEAD: `8f5d0f6c3a1b123e6b0fbd14973b845ea20bc247` (same as spec).
- T0 in progress: checkout/instructions/status verified, documents copied. No implementation, tests, reviews or commits yet.
- Initial tracked diff empty; 429 untracked status entries from previous campaign, preserved.
- No AGENTS.md found in checkout or checked ancestors; user-provided instructions apply.
- User briefly stopped and then explicitly resumed.
- Opus/Sonnet unavailable; replacement model question pending. No agents dispatched.
- Next: T0 inventory, manual criteria, risk audit and baseline checks.

## Model and live-data update

User explicitly authorized available GPT model selection: Sol for routine implementation, Astra high for substantive independent review. Prior model question is resolved. Juxt access also resolved: live schemas and all 367 manual / 357 registry rows read; no mutations. Inventory: 356 products (110 smoke, 246 regress), one setup, 11 manual rows without registered product source, no hash/UUID/link/account/criteria-drift issues. All new cross-browser product pairs remain not-run.

Baseline session 95916 finished exit 1: 279 pass / 4 skip / 2 fail / 1 error (285 tests, 31 files). Names: invited address clipboard copy timeout; document name confirmation/date. Logs saved. Astra T0 review and read-only Sol diagnosis running; no product processes. Initial matrix has 1424 not-run rows.

## T0 closeout 2026-11-30T11:06:38.671747+00:00

T0 accepted by independent Astra high after one correction round (2 substantive findings and CSV LF minor closed). All T0 requirements/check outputs recorded in baseline.md, inventory.json, criteria-map.md, risk-audit.md, reviews.md and matrix.csv. Commit subject: `docs: record cross-browser baseline and execution plan`; SHA is recorded by the next checkpoint after commit. No product changes or Juxt writes. T1 implementer `/root/t1_implementation` (Sol high) has read-only preparation complete; next action send GO after successful T0 commit. No test processes left running. Baseline failures remain for T5, no fabricated pass.

T1 started after T0 commit `4a2915e`. Agent `/root/t1_implementation`, model gpt-6.2-sol high; report `.superpowers/sdd/2026-11-30-r7-cross-browser/task-1-report.md`. Controller owns docs. Await implementation report, then separate independent spec-review and code-review before T1 commit.

## T1 closeout

Spec-review accepted after one wording correction; independent code-review approved, no blocker. Registry tests 3 pass / 19 assertions, typecheck/lint pass. Full current-checkout suite 282 pass, 4 skip, 2 fail, 1 error, same T0 clipboard/shared-browser failures. No product/browser launch evidence claimed. Temporary legacy project bridge documented for T2/T7 migration. Commit subject `feat: define explicit browser profiles and aliases`. Next implementer `/root/t2_implementation` (Sol high), read-only scope analysis pending GO.

T2 GO sent, BASE `1bc2e12`, agent `/root/t2_implementation` (Sol high). Extra minimal approved integration files: preparation.ts, run-result.ts, run-attempt-diagnostics.test.ts, catalog-growth.test.ts. Report task-2-report.md in SDD workspace. No product runs or publication allowed until corresponding readiness steps; local synthetic checks only. Host inventory saved privately: macOS 15.7.7 arm64, Chrome/Edge app metadata present, standard Yandex.app absent; no launch/identity/compatibility evidence. Docker daemon linux/aarch64.

## Active checkpoint 2026-11-30T11:17:06.559158+00:00

HEAD `1bc2e12`. T2 RED recorded by `/root/t2_implementation`: 2 pass / 8 fail across two files; expected old Chromium forcing, setup-only rejection and CLI filtering defects. Agent is implementing exact scoped changes and isolating invalid CLI tests from private run history. One self-created local incomplete receipt from RED had no login/product/publication and is being removed only by its creating test; no other run history touched. `/root/t3_implementation` is read-only, preparing exact T3 call sites against stable HEAD; it has no permission to edit or run tests until T2 closes. Controller owns plan/handoff/reviews. Next: await task-2-report.md and test results, independent spec-review then code-review, fix findings, commit T2. Do not treat current uncommitted T2 files as reviewed.

## T2 review checkpoint 2026-11-30T11:22:35.966249+00:00

Uncommitted T2 code stable at report task-2-report.md; review diff task-2-review.diff versus 1bc2e12. Focused GREEN 10 pass / 464 assertions, typecheck 0. Actual source CLI --list with empty environment and absent binary store: all 1424 product + 4 setup, regress 984 + 4, smoke 440 + 4; no Chromium in core all. Alias order and two-browser setup-only verified. Full service suite session 66737 still running under implementer ownership. `/root/t2_spec_review` (Astra high) reviewing; separate code review follows. `/root/t3_implementation` completed read-only scope task-3-scope.md and is idle awaiting GO. No product or Juxt changes. Next: collect suite/spec report, fix and re-review findings, independent code review, T2 commit.

## T2 closeout 2026-11-30T11:39:33.158992+00:00

T2 accepted by independent spec and code reviewers after fixes for ordered --list and outside-plan setup role. Supported Playwright default flag now makes direct default Chrome; wildcard internal discovery still checks all six profiles and unexpected projects. Full service run before scoped fixes: 290 pass / 4 skip / 2 fail / 1 error (same baseline failures). Final scoped covering checks 44 pass / 800 assertions, typecheck 0, native lists and real no-browser synthetic worker checks pass. Product login, binary identity and publication remain unverified future stages. T3 scope is ready at task-3-scope.md; actual product pair order must remain RunPlan.expected, browser-scoped live health required after switching, single expiry receipt contract preserved. No active test processes.

T2 committed as `26e845b`. The doc aggregation added an extra trailing blank line noted by diff --check; removed in this documentation-only checkpoint. No executable change after accepted reviews. Next implementation: T3, with actual product acceptance deferred until T4 runtime/lock readiness if unavailable.
