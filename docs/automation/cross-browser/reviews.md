# Cross-browser independent reviews

## T0 — baseline and data

Reviewer: `/root/t0_review`, GPT-6.2 Astra, high reasoning; independent of controller preparation and Sol corrective edits.

# Независимое ревью T0

Проверена документация относительно исходной редакции `8f5d0f6c3a1b123e6b0fbd14973b845ea20bc247`. SHA-256 рассмотренного `task-0-review-final.diff` равен `4ce9fbd2d24000130b733faf210fc7cefb2ec94f7bb4f0284961e05e24cac363`. Spec-review и качество данных требуют исправлений по пунктам 1–2. Ревью продуктового кода неприменимо. Коммит, запись результата в reviews.md и синхронизация handoff относятся к закрытию T0 контроллером.

1. **Существенно, требование T0.** `docs/automation/cross-browser/inventory.json:27809` и аналогичные десять полей, `criteria-map.md:371`. Одиннадцать причин повторяют отсутствие зарегистрированного UUID. Каждой строке нужен её известный ресурс или наблюдение, например отдельный П1 с пустой историей, управляемый профиль с запросом прав ОС, доверенный нативный мобильный сеанс. В прочитанных строках 3288 есть обратная связь по UUID. Подтверждение кампании находится в `docs/automation/reports/web-pc-01/summary.md:51` и следующих десяти строках. Указать происхождение и дату свидетельства, сохранить UUID и отсутствие выданного ID.
2. **Существенно, точность области влияния.** `docs/automation/cross-browser/risk-audit.md:42`–48. Список «Affected registered cases» описывает статические импорты из файлов сценариев. Например, строка 46 исключает SM-0001, хотя обычный Runner строит его план в `automation/runner/run.ts:133`; аналогично конфигурация Playwright применяется глобально. Указать область выполнения инфраструктурных компонентов отдельно от статических импортов, чтобы изменение планирования/подготовки не сузило повторный запуск. В строке 115 отнести SM-0000 к подготовке. Термин «transitive local dependencies» в `baseline.md:15` стоит уточнить как локальные TS-импорты: импортированный `automation/catalog/web-pc.json` в перечень 133 хешей не входит.
3. **Мало, формат поставки.** `docs/automation/cross-browser/matrix.csv:1` и все строки данных используют CRLF. Штатная проверка `git diff --cached --check` сообщает 1 425 строк с trailing whitespace. Сохранить CSV с LF, значения строк оставить прежними.

Проверено независимо без запуска набора тестов:

- В каталоге и на диске 357 уникальных файлов и строк реестра. 356 продуктовых UUID из заголовков соответствуют 356 строкам документа 3288 и его ссылкам на точные строки 3282. У всех сценариев совпали файловые SHA-256, теги числа аккаунтов и значения в ручной таблице. Для всех шести зафиксированных полей автора совпали хеш и значения со снимком 26 ноября. Для пяти ручных строк указан допустимый вид `auto`, каталог и реестр назначают четыре regress и один smoke. Это допускает существующий coordinator.
- Независимый обход дерева синтаксиса TypeScript подтвердил полное совпадение транзитивных локальных TS-импортов у всех 357 файлов. Совпали 133 хеша, включая 112 fixtures. Проверены реальные вызовы native picker/CDP, CDP рисования, Clipboard, истечения приглашения и старые идентификаторы публикации.
- Проверено точное декартово произведение 356 × chrome/edge/firefox/webkit, 1 424 уникальные пары. Каждая имеет исходный хеш сценария и статус not-run. Поля версии браузера, операции и артефакта пустые. SM-0000 исключён.
- Независимо прочитан итог checks-unrestricted.log. 279 pass, 4 skip, 2 fail и 1 error. Таймаут копирования адреса и отказ создания контекста во время проверки имени документа указаны в логе. Эти сервисные результаты допускают фиксацию исходного состояния. Они не подтверждают готовность инфраструктуры или продуктовые прогоны. Docker --list относится к предыдущему образу. Контроллер дополнительно сообщил о native discovery текущих исходников с 357 файлами и кодом 0.

## Повторное ревью исправлений

Проверена поправка `task-0-fix.diff` с SHA-256 `319b8c70e6fca2e99797af1cb79ee452550f07aec21f7d6d5cc89f5677987101`.

1. **ADDRESSED.** Для всех 11 ручных UUID сверены описания условий с обратной связью Juxt и строками 51–61 отчёта кампании. Каждый UUID ведёт к своей строке, дата чтения и исторический характер наблюдений обозначены. В inventory изменились только 11 значений reason. Идентификаторы и связи сохранены.
2. **ADDRESSED.** В risk-audit добавлена применимость общих компонентов при исполнении. Конфигурация, Runner, подготовка аккаунтов, публикация, условное истечение RG-0179 и setup разобраны отдельно от статических импортов. Исходные 294 совпадения на 112 путях сохранены. После переноса двух строк setup к оркестрации получены 64 бизнес-совпадения и 30 совпадений оркестрации. В baseline уточнены шесть полей ручных сценариев и граница 133 хешей TS-зависимостей.
3. **ADDRESSED.** Новые байты матрицы равны исходным после единственной замены CRLF на LF; 1 424 уникальные пары сохранены. Проверка правок через git diff --check прошла.

Проверен итог native discovery в list-current-source.log, 357 тестов в 357 файлах. Предыдущий Docker-образ имеет другую редакцию. Контроллеру переданы необязательные редакционные правки для устранения временных формулировок о диагностике Docker и разделения перечисления в baseline.md:15.

**Итоговый spec verdict — ACCEPT. Качество данных и документов T0 — ACCEPT.** Исходный объём и фактический красный результат сервисного набора зафиксированы. Готовность кроссбраузерной инфраструктуры остаётся открытой, продуктовые статусы всех 1 424 пар остаются not-run. Ревью продуктового кода неприменимо; команды продуктового прогона при ревью не выполнялись.

## T0 correction evidence

# T0 review fixes

Baseline revision `8f5d0f6c3a1b123e6b0fbd14973b845ea20bc247`.

## Manual scenarios

`inventory.json` and `criteria-map.md` record the observed blockers and required resources for all 11 manual scenarios. Each description was checked against the row's saved Juxt 3288 feedback (`flex1n2pcs6mw9u3c10`, read at `2026-11-30T10:56:20.118Z`) and its line in the campaign summary. The notes describe historical observations. There was no new reproduction.

| Manual UUID | Feedback publication | Campaign summary line |
|---|---|---|
| `8e926d05-252e-4c3e-b6ea-459cf6084a72` | Juxt 3446 | 55 |
| `66693913-06ca-49e3-bfbc-d0da2857a68a` | Juxt 3503 | 57 |
| `5200e6b6-2fa9-44de-93de-b187b387b7ae` | Juxt 3500 | 59 |
| `15862504-a64c-4873-adbc-b3fbcede6c10` | Juxt 3500 | 60 |
| `e5ef275e-7217-4c88-bec2-48a20b30e3b8` | Juxt 3503 | 58 |
| `1247ca33-b2e1-4bbf-a1af-22e224fec941` | Juxt 3500 | 61 |
| `5d1031bf-0d3b-4649-9078-c6204620772c` | Juxt 3470 | 51 |
| `0c1759fd-4987-42b7-9145-5325ceef6106` | Juxt 3470 | 52 |
| `b96ddfee-910c-4d91-bb51-53c256ff7071` | Juxt 3456 | 56 |
| `3ae42bd9-ccc2-4f53-ac9b-ce0c53353380` | Juxt 3470 | 53 |
| `6605e75c-d7b0-4988-a462-915decd9bbbf` | Juxt 3470 | 54 |

Source references resolved for 11/11 rows, and the two documents use the same specific reasons. Reversing only the 11 reason string substitutions restored `inventory.json` byte for byte to the original indexed copy, preserving UUIDs, row links and all other data. The manual rows have no test IDs.

## Criteria scope and risk audit

All six author fields match the committed manual snapshot for 356 mapped rows. The manual kind is `auto` in both snapshots for RG-0059, RG-0062, RG-0063, RG-0064 and SM-0100. The criteria map records that those catalog roles are regress or smoke.

`risk-audit.md` documents runtime scope separately from static fixture imports. Runtime scope covers global Runner orchestration, Playwright config, publication and login setup, with P1 serving all product cases and setup and P2/P3 determined by `@accounts-N`. Expiry preparation is conditional on RG-0179. The audit now classifies the two SM-0000 hits as launch/orchestration, yielding 64 business-contract and 30 launch/orchestration hits. The audit check preserved the hit paths and line numbers for all 112 file rows, matched every static fixture list to inventory, and verified a runtime scope entry for each launch/orchestration file.

## Matrix and Git checks

`matrix.csv` now uses LF. Normalizing the original indexed bytes reproduced the worktree file exactly. CSV parsing confirmed 1,424 unique rows, the complete set of 356 product cases across Chrome, Edge, Firefox and WebKit, with zero setup cases.

`git diff --check` passed for the four changed documents. Their four Git index blob IDs matched the original values after validation. The changes are ready for the controller's staging and commit.

## T1 — explicit browser registry

BASE `4a2915e`; implementation `/root/t1_implementation` (Sol high), independent spec `/root/t1_spec_review` (Sol high), independent code `/root/t1_code_review` (Sol medium).

# T1. Реестр браузеров

База задачи `4a2915e`. Изменения готовы к независимому spec-review и code-review. Коммит ожидает решений обоих ревью.

## Объём

- `automation/runner/browsers.ts` задаёт канонические `BrowserId` и `BrowserProfile`, фиксированный порядок четырёх основных профилей, нормализацию CSV и параметры запуска. `msedge` нормализуется в `edge`. `chromium` остаётся отдельным диагностическим профилем. Отсутствующий или пустой `R7_YANDEX_EXECUTABLE` даёт `/__r7_yandex_not_configured__/browser`, а непустой путь передаётся явно.
- `automation/runner/selection.ts` временно реэкспортирует `legacyBrowserProjectIds` как `browserNames`. Старые имена `chromium`, `firefox`, `webkit`, `msedge` нужны действующему discovery, Runner и потребителям сохранённых отчётов. Канонический `BrowserId` не включает `msedge`. Подключение новых проектов к CLI и discovery входит в T2.
- `automation/checks/cross-browser-registry.test.ts` проверяет обязательные случаи нормализации, порядок CSV, неизвестный идентификатор, профили шести браузеров и явно заданный путь Яндекса.

## Проверки

| Проверка | Результат |
|---|---|
| RED `R7_NO_DOTENV=1 bun --no-env-file test automation/checks/cross-browser-registry.test.ts` | Exit 1. Bun сообщил `Cannot find module '../runner/browsers'`, как ожидалось до добавления модуля. |
| GREEN та же команда | Exit 0. 3 passed, 19 assertions. |
| `bun --no-env-file run typecheck` | Exit 0. |
| `bun --no-env-file run lint` | Exit 0. |
| `git diff --check HEAD` | Exit 0. Новые файлы также проверены через `git diff --no-index --check` без диагностик пробелов. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks` | Exit 1. 282 passed, 4 skipped, 2 failed, 1 error. 288 тестов в 32 файлах, 195,87 с. Относительно T0 добавились три успешных теста реестра. |

Повторились оба сбоя T0 в `automation/checks/assertion-contracts.test.ts`. `the invited address must come from the current clipboard copy` превысил таймаут 60 с. Следующий `the document name comes from the confirmation description and preserves the formatted date` получил ошибку создания контекста Chromium. Затем Bun сообщил ошибку закрытия контекста. Те же четыре проверки GTK/native пропущены на macOS. Проверки discovery, Runner, отчётов и публикации прошли на локальных fixtures.

## Раунд исправления spec-review

Сообщение для `--browsers safari` теперь явно говорит, что сборка Playwright WebKit и настоящий Safari являются разными продуктами. Проверка Safari требует это объяснение. Точный diff относительно первой версии, переданной на ревью, сохранён в `task-1-fix.diff`.

| Проверка после замечания | Результат |
|---|---|
| RED `R7_NO_DOTENV=1 bun --no-env-file test automation/checks/cross-browser-registry.test.ts` | Exit 1. 2 passed, 1 failed. Старое сообщение не содержало требуемого объяснения. |
| GREEN та же команда | Exit 0. 3 passed, 19 assertions. |
| `bun --no-env-file run typecheck` | Exit 0. |

Полный набор проверок уже прошёл проверки реестра к моменту исправления этой формулировки. Для исправленной версии отдельно выполнены тесты реестра и typecheck.

Продуктовые прогоны и обращения к Juxt в T1 отсутствуют. Подтверждение работы браузеров в целевой среде относится к следующих этапам.

# T1. Независимое ревью спецификации

**Вердикт — требуется одно исправление.** Сверен `task-1-review.diff` относительно `4a2915e` с brief T1, общим контрактом плана и разделами 3–5 спецификации.

- `automation/runner/browsers.ts:41` сообщает, что Safari недоступен, и называет сборку Playwright WebKit. Раздел 3 спецификации (`docs/superpowers/specs/2026-11-30-r7-cross-browser.md:63`) требует прямо объяснить, почему выбор WebKit не даёт прогона в настоящем Safari. В текущем сообщении это остаётся подразумеваемым. Уточнить различие в сообщении и усилить проверку в `automation/checks/cross-browser-registry.test.ts:11`, которая сейчас проверяет только слово Safari.
- `automation/runner/browsers.ts:1` и `:30` соответствуют контракту выбора. Значение по умолчанию — Chrome, `all` возвращает четыре основных профиля в фиксированном порядке, CSV устраняет повторы после подстановки `msedge → edge` и сохраняет порядок первого вхождения. Пустое значение или элемент, неизвестное имя и `all` внутри CSV отклоняются. Диагностический Chromium доступен явно.
- `automation/runner/browsers.ts:3`, `:17` и `:50` сохраняют канонический тип из шести значений. Chrome и Edge имеют свои каналы, Firefox и WebKit — свои движки. Яндекс экспериментальный и получает заданный путь либо точный sentinel `/__r7_yandex_not_configured__/browser`. Тесты проверяют параметры всех профилей и обе ветви выбора пути.
- Переходный список в `automation/runner/browsers.ts:15` и его реэкспорт в `automation/runner/selection.ts:3` соответствуют границе T1/T2. Проверены потребители `automation/runner/run.ts:61`, `:121`, `:317` и текущие проекты начиная с `playwright.config.ts:28`. Runner пока использует этот список для discovery, разбора CLI и чтения сохранённых идентификаторов. Список сохраняет прежние имена проектов, а канонический тип держит `msedge` вне допустимых идентификаторов. T2 отвечает за канонические проекты, CLI и discovery.
- По отчёту реализации RED упал на отсутствующем модуле, GREEN дал 3 теста и 19 assertions, typecheck и lint завершились успешно. Общий suite на момент чтения отчёта ещё выполнялся. Проверки не перезапускались. Фактические запуски браузеров, включая discovery профиля Яндекса, относятся к следующим этапам.

## Раунд исправления 1

- **ADDRESSED.** Сообщение в `automation/runner/browsers.ts:41` прямо различает сборку Playwright WebKit и настоящий Safari. Тест в `automation/checks/cross-browser-registry.test.ts:11` требует именно это пояснение. Других изменений в diff раунда нет.
- По отчёту реализации, усиленный тест подтвердил регрессию на исходном сообщении (2 passed, 1 failed). После исправления прошли все 3 теста реестра с 19 assertions и typecheck. Полный набор до исправления сообщения дал 282 passed, 4 skipped, 2 failed, 1 error. Относительно T0 добавились три успешных теста, повторились те же два сбоя и ошибка закрытия контекста. Проверки в рамках ревью не перезапускались.
- **Итоговый вердикт по спецификации T1 — соответствует.** Открытых замечаний по спецификации нет.

# T1. Независимое ревью качества кода

**Вердикт — одобрено.** Критических, существенных и блокирующих замечаний нет. Проверены три файла относительно `4a2915e`. Хеши файлов совпали с переданным diff после исправления сообщения о Safari.

- `automation/runner/browsers.ts:1`, `:17`, `:26`, `:30` — реестр использует фиксированную последовательность Chrome, Edge, Firefox, WebKit. Нормализация возвращает отдельный массив, проверяет только собственные ключи таблицы и сохраняет порядок первого появления после преобразования `msedge` в `edge`. Пустые элементы, смешанный `all`, Safari и неизвестные имена дают ошибки.
- `automation/runner/browsers.ts:17`, `:50` — каждый вызов строит отдельный профиль. Chrome и Edge получают собственные каналы, у диагностического Chromium свой профиль. Для Яндекса задаётся путь из среды либо согласованный путь-заглушка, который исключает запуск встроенного Chromium при отсутствии настройки.
- `automation/runner/browsers.ts:14`, `automation/runner/selection.ts:3` — переходный реэкспорт сохраняет тип, порядок и значения прежних имён проектов. Сверены discovery и разбор CLI в `automation/runner/run.ts:61`, `:121`, перечень проектов в `playwright.config.ts:28`, обработка результатов и публикация. `msedge` остаётся историческим именем проекта и входным алиасом, канонический идентификатор — `edge`.
- **Мелкое замечание к покрытию.** В `automation/checks/cross-browser-registry.test.ts:8` канонический `edge` идёт сразу после `msedge`. Такое ожидание выполнится и при ошибочной реализации, которая пропускает `msedge`. Вариант `msedge,firefox,edge` с тем же ожидаемым массивом проверит преобразование, порядок первого появления и удаление дубликата одной строкой. Реализация проходит этот случай по результатам чтения кода. Замечание не блокирует T1.

По отчёту реализации после последней правки прошли три теста реестра и typecheck. Lint прошёл до правки текста сообщения. Полный прогон до неё дал 282 успешных теста, 4 пропуска, 2 сбоя и 1 ошибку. В сравнении с базовым прогоном T0 добавились три успешных теста реестра, повторились таймаут clipboard, сбой Word после потери общего контекста Chromium и ошибка закрытия контекста. Результаты сверены по отчётам. В рамках ревью команды тестирования не запускались.


Minor test-strengthening suggestion is carried to T2: alias-first CSV with an intervening browser should prove msedge normalization/order independently of later edge. Current implementation accepted; T2 CLI tests will cover actual integration.

## T2 — projects, planning and ordered discovery

BASE `1bc2e12`; implementer `/root/t2_implementation` (Sol high), independent spec `/root/t2_spec_review` (Astra high), independent code `/root/t2_code_review` (Astra high). Two fix rounds closed; no open findings.

# T2. Матрица Playwright и выбор Runner

База T2 — `1bc2e12`. До правок согласованы четыре файла сверх исходного списка задачи.

- `automation/runner/preparation.ts` читает `RunPlan.accountCounts` как Record.
- `automation/runner/run-result.ts` читает результаты отдельных setup-проектов и поддерживает прежний формат входных данных.
- `automation/checks/run-attempt-diagnostics.test.ts` использует шесть setup и шесть продуктовых проектов в локальном fixture.
- `automation/checks/catalog-growth.test.ts` проверяет выбранный профиль regress и сохраняет проверки каталога, UUID и отпечатков.

Подтверждение browser-scoped сессий относится к T3, проверка установленных браузеров — к T4, публикация канонических результатов — к T7. Продуктовые запуски и публикация не входят в T2.

## Изменения, переданные на ревью

- `automation/runner/planning.ts` вычисляет произведение отсортированных ID на нормализованный список браузеров, определяет setup-проекты и число участников. `run.ts` реэкспортирует прежнюю точку входа `makeRunPlan`. Поле `setupFile` сохранено для старых потребителей.
- Прямой Playwright и Runner используют одинаковые профили. Все шесть продуктовых проектов имеют одинаковый отбор файлов smoke/regress, у каждого своя зависимость setup и путь primary state `private/auth/<browser>/1.json`. Фаза продукта Runner использует `--no-deps` после отдельной подготовки.
- Discovery сверяет fingerprint и UUID исходников, ID, файл, вид теста и полный состав проектов. Discovery возвращает 356 продуктовых ID отдельно от шести вариантов одного SM-0000. Старые отчёты с проектом `setup` остаются читаемы.
- `--only all` объединяет smoke и regress. Повторы `--only`, конфликт `--ids` с исходным `--only all` или grep, ошибки фильтров и пустая выборка отвергаются до подготовки. `msedge,firefox,edge` становится `edge,firefox`.

## Проверки

| Команда | Результат |
|---|---|
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-planning.test.ts ./automation/checks/runner-selection.test.ts` (RED) | Exit 1, 2 pass / 8 fail. Старый Runner принудительно выбрал Chromium, отвергал отдельный WebKit setup и `--only all`, принимал повтор `--only` до проверки конфигурации, а Playwright обнаруживал прежнюю матрицу. Лог `task-2-red.log`. |
| Та же команда (GREEN) | Exit 0, 10 pass / 464 assertions. Лог `task-2-green.log`. |
| `bun --no-env-file run typecheck` | Exit 0. Лог `task-2-typecheck.log`. |
| `git diff --check HEAD -- <8 изменённых отслеживаемых файлов>` и проверка пробелов двух новых файлов | Диагностик нет. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks` | Exit 1. 290 pass / 4 skip / 2 fail / 1 error, 296 тестов в 33 файлах, 203,26 с. Лог `task-2-service.log`. |

В полном наборе прошли discovery, проверка синтетических фаз setup и продукта, диагностика попыток, проверка сохранения UUID и защита отпечатков исходников. Повторились сбои T0/T1 из `automation/checks/assertion-contracts.test.ts`. Проверка `the invited address must come from the current clipboard copy` получила таймаут 60 с, а `the document name comes from the confirmation description and preserves the formatted date` завершилась ошибкой Chromium при создании контекста. Bun также сообщил ошибку закрытия контекста. Те же четыре проверки GTK/native пропущены на macOS. Относительно T1 добавились восемь успешно прошедших проверок.

На RED повтор `--only` дошёл до проверки отсутствующего логина П1. До входа, браузера и продукта выполнение не дошло. Из checkout удалён только созданный этим тестом неполный результат `private/runs/run/2026-11-30T11-15-58-567Z_6a936ca3-879b-4e97-97cc-83d938701d14`, наличие остальных результатов не менялось. Финальная регрессия CLI изолирована в каталоге `mkdtemp` и проверяет отсутствие каталога прогонов, включая сценарий неверного regex.

Первый GREEN обнаружил расхождение диагностик временной копии с симлинком каталога сценариев. Fixture теперь копирует только `tests/web-pc`, зависимости остаются симлинком. Второй GREEN показал, что Bun сообщает `Invalid regular expression`, и проверка теперь соотносится с этим фактическим сообщением. Логи сохранены в `task-2-green-fixture-failure.log` и `task-2-green-assertion-failure.log`.

Для каждого набора запущена команда `env -i "PATH=$PATH" R7_NO_DOTENV=1 PLAYWRIGHT_BROWSERS_PATH=/__r7_browser_binaries_unavailable__ bun --no-env-file automation/runner/run.ts --list --browsers all --only <набор>`. Каждая завершилась с кодом 0. Проверены точное множество ID × {chrome, edge, firefox, webkit}, отсутствие дубликатов и ровно одна запись SM-0000 на каждый выбранный профиль.

| Набор | Продуктовые пары | Setup |
|---|---:|---:|
| regress | 246 × 4 = 984 | 4 |
| smoke | 110 × 4 = 440 | 4 |
| all | 356 × 4 = 1424 | 4 |

В отдельных реальных CLI-проверках `--only all --browsers msedge,firefox,edge` выбрал Edge, затем Firefox и оба вида кейсов. `--ids SM-0000 --browsers webkit,yandex` перечислил `setup-webkit` и `setup-yandex`. Эти проверки подтверждают discovery, без запуска браузеров. Логи полного discovery — `task-2-list-regress.log`, `task-2-list-smoke.log`, `task-2-list-all.log`.

Код передан на независимые spec-review и code-review. Коммит делает контроллер после обоих ревью.

## Исправление после независимого ревью спецификации

Playwright группировал строки `--list` по порядку проектов из конфигурации. Runner теперь получает результат того же выбранного discovery в JSON, сверяет все пары с планом, затем выводит setup-проекты в порядке выбора и продуктовые пары в порядке ID × браузеры. Отображение сохраняет имена, файлы, позиции, заголовки и отдельный итоговый счётчик. Начальная сверка полного каталога, а также фазы и отчёты продуктового запуска работают прежним способом. Точный diff относительно кода первого ревью сохранён в `task-2-fix.diff`, проверен через `git apply --reverse --check`.

| Команда | Результат |
|---|---|
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-planning.test.ts -t 'prints the full plan'` (RED) | Exit 1. CLI вернул те же шесть пар в порядке Edge, затем WebKit, с regress перед smoke внутри каждого проекта. Лог `task-2-order-red.log`. |
| Та же команда (GREEN) | Exit 0. Setup WebKit, setup Edge, SM-0001 в WebKit и Edge, RG-0050 в WebKit и Edge. Лог `task-2-order-green.log`. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-planning.test.ts ./automation/checks/runner-selection.test.ts ./automation/checks/catalog-growth.test.ts ./automation/checks/run-attempt-diagnostics.test.ts` | Exit 0. 37 pass / 776 assertions, 31,26 с. Лог `task-2-order-focused.log`. |
| `bun --no-env-file run typecheck` | Exit 0. Лог `task-2-order-typecheck.log`. |

Снова выполнены все три native CLI-листинга в пустом окружении с отсутствующим каталогом бинарников. По каждой строке подтверждены setup в порядке chrome, edge, firefox, webkit, затем ID в порядке smoke и regress с тем же порядком браузеров. Число продуктовых пар прежнее: 984 regress, 440 smoke, 1424 all. Каждый листинг содержит четыре setup-пары. Логи `task-2-order-list-regress.log`, `task-2-order-list-smoke.log` и `task-2-order-list-all.log`. Новый полный сервисный прогон после точечного исправления не запущен.

## Исправления после независимого ревью кода

- Прямой Playwright без `--project` выбирает Chrome и его зависимость `setup-chrome`. Согласованное с контроллером решение использует штатное поле `TestProject.default` закреплённого Playwright 1.64.1. Поле и поведение зависимостей описаны в `node_modules/playwright/types/test.d.ts:139–170`. В `node_modules/playwright/lib/runner/index.js:2136–2138` фильтр без списка имён учитывает это поле. Все двенадцать определений присутствуют при загрузке конфига в CLI и воркере. Внутренний discovery Runner явно запрашивает `--project=*`, поэтому видит все шесть профилей и по-прежнему отвергает лишние проекты.
- У фактической попытки SM-0000 роль определяется известным setup-проектом, включая исторический `setup`. Принадлежность плану определяется отдельно. Для незапланированного `setup-edge` сохранены признак `outsidePlan`, первая неудачная попытка и успешный повтор.
- Точный diff относительно кода первого code-review сохранён в `task-2-code-fix.diff`. `git apply --reverse --check` и проверка пробелов прошли.

| Команда | Результат |
|---|---|
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-planning.test.ts -t 'direct Playwright'` (RED) | Exit 1, два ожидаемых сбоя. Прямой список и фактический синтетический запуск без `--project` охватили все 12 проектов. Лог `task-2-direct-red.log`. |
| Та же команда (GREEN) | Exit 0, 2 pass / 8 assertions. Прямой CLI и воркеры выполнили ровно setup и синтетический кейс Chrome по умолчанию, затем ровно setup и синтетический кейс Chromium по явному выбору. Сценарии-функции не используют браузерные fixture. Лог `task-2-direct-green.log`. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/run-attempt-diagnostics.test.ts -t 'observed setup projects'` (RED) | Exit 1, лишнему `setup-edge` присвоена роль `product`. Лог `task-2-setup-role-red.log`. |
| Та же команда (GREEN) | Exit 0, 1 pass / 4 assertions. Проверены канонический и исторический setup вне плана, обе попытки Edge и отсутствие продуктовых ID. Лог `task-2-setup-role-green.log`. |
| Прямой вызов `loadProductCatalog()` в чистом окружении без бинарников | Exit 0, 356 продуктовых ID, 2136 пар, шесть setup. Лог `task-2-code-discovery.log`. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-planning.test.ts ./automation/checks/runner-selection.test.ts ./automation/checks/catalog-growth.test.ts ./automation/checks/run-attempt-diagnostics.test.ts ./automation/checks/runner-redaction.test.ts` | Exit 0, 44 pass / 800 assertions, 33,08 с. Лог `task-2-code-focused.log`. |
| `bun --no-env-file run typecheck` | Exit 0. Лог `task-2-code-typecheck.log`. |

Полный сервисный набор после этой правки не повторялся. В настоящих продуктовых сценариях браузеры не запускались, операции Juxt не выполнялись.

# T2 · Независимое ревью спецификации

**Вердикт — требуются изменения.** База `1bc2e12`, проверен незакоммиченный diff T2 и соответствующие исходники. Одно замечание средней важности относится к отображению плана.

## Замечание

**P2 · `automation/runner/run.ts:102` и `automation/runner/run.ts:319`. Команда `--list` показывает строки в порядке, отличном от плана выполнения.** При `--list --ids SM-0001,RG-0050 --browsers webkit,edge` заголовок правильно указывает WebKit, Edge и SM-0001, RG-0050. Затем стандартный Playwright reporter печатает setup-edge, RG-0050/edge, SM-0001/edge, setup-webkit, RG-0050/webkit, SM-0001/webkit. Команда воспроизведена из этого checkout с пустым окружением, PATH, R7_NO_DOTENV=1 и заведомо отсутствующим каталогом бинарников. Код выхода 0. По плану подготовка идёт в порядке WebKit, Edge, затем SM-0001 в WebKit и Edge, затем RG-0050 в тех же браузерах. Пользователь команды просмотра плана получает правильный состав и неправильную очерёдность. Вывод должен следовать `plan.setupProjects` и `plan.expected`; CLI-тест должен сравнивать полный массив строк для двух ID и обратного порядка профилей.

## Подтверждено

- `automation/runner/planning.ts:62` и `automation/runner/selection.ts:49` формируют точное произведение отсортированных ID на выбранные браузеры. Устраняются повторные ID и браузеры, regress не подменяет выбор Chromium. `automation/runner/preparation.ts:77` последовательно обходит этот массив. Настройки `playwright.config.ts:16` и `automation/runner/run.ts:317` сохраняют один worker, один retry и отдельную продуктовую фазу с `--no-deps`.
- По каждой строке трёх сохранённых листингов независимо сверены ID и браузеры с действующим `automation/catalog/web-pc.json`. Мультимножества совпали в точности. Smoke — 440 продуктовых пар, regress — 984, all — 1424. В каждом листинге присутствуют ровно четыре setup-пары единственного SM-0000 для chrome, edge, firefox, webkit.
- `playwright.config.ts:30`, `automation/runner/run.ts:28` и `automation/runner/planning.ts:27` регистрируют шесть полных пар проектов, проверяют уникальность, состав, привязку к файлам и роль. Проверки SHA-256, UUID и файлов остались в `verifyProductFiles`. В конфигурации каждого продуктового проекта указан собственный путь primary state, движок и channel либо executable path соответствуют профилю.
- `automation/runner/run.ts:70` и `automation/runner/run.ts:91` проверяют фильтры до создания каталога результатов и подготовки. Согласованные отрицательные CLI-примеры есть в `automation/checks/cross-browser-planning.test.ts:81`. Сохранённый лог целевых тестов содержит 10 pass и 464 assertions.
- `automation/runner/planning.ts:66` возвращает Record, для отдельного setup хранит SM-0000 с одним аккаунтом. Чтение количества и проверка RG-0179 в `automation/runner/preparation.ts:61` согласованы с этой формой.
- Синтетическая проверка `buildRunResult` в памяти подтвердила сохранение первой ошибки и успешного повтора для четырёх пар в двух профилях, включая два setup. Для исторического плана без `setupProjects` сохранены обе попытки у `setup` и `msedge`. Роль setup, flaky и привязка к проекту корректны, записей вне плана нет.

## Границы проверки

В ревью проверены планирование, discovery, CLI и локальная модель результатов. Полный сервисный прогон ведётся контроллером отдельно. Браузерная авторизация П1/П2/П3 и изоляция ошибок относятся к T3. Проверка бинарников и фактического запуска относится к T4, публикация канонических результатов — к T7. Проверки продукта и Juxt не проводились.

## Повторное ревью исправления

**Итоговый вердикт — T2 соответствует спецификации. Замечание P2 закрыто.**

Проверен `task-2-fix.diff` относительно исходной ревизии ревью. `git apply --reverse --check` завершился с кодом 0. В `automation/runner/run.ts:85` Runner сверяет количество и уникальность полученных пар, а также проект, файл и ID каждой строки. После сверки вывод строится в порядке `setupProjects`, затем `expected`. Режим JSON используется при выбранном discovery. Настройки продуктовой фазы сохранены.

Независимый повтор исходной команды `--list --ids SM-0001,RG-0050 --browsers webkit,edge` без учётных данных и бинарников вернул код 0 и все шесть строк в ожидаемом порядке с именами файлов и позициями. Каждый из трёх сохранённых полных листингов сопоставлен позиционно с ожидаемой последовательностью из текущего манифеста. Совпали 1428 строк для all, 988 для regress и 444 для smoke, включая четыре строки setup в начале каждого списка. Регрессия проверяет полный порядок в `automation/checks/cross-browser-planning.test.ts:125`.

В сохранённом логе после исправления 37 целевых тестов прошли, 776 assertions. Полный прогон до исправления показал 290 pass, 4 skip, 2 fail и 1 error с известными симптомами T0. После изменения форматирования полный набор не запускался. Новых замечаний к исправлению нет. Приёмка по спецификации охватывает T2, проверка реального продукта и публикации предстоит в последующих задачах.

## Проверка правок после code-review

**Итоговый вердикт по окончательной редакции — T2 соответствует спецификации. Открытых замечаний нет.**

Проверен `task-2-code-fix.diff`, обратная проверка применения прошла. В пустом окружении, с отсутствующим каталогом бинарников, независимо вызван `loadProductCatalog()`. Получено 356 продуктовых ID, у каждого подтверждены все шесть различных профилей. Проверка шести setup-проектов отработала внутри того же вызова. Для выборки RG-0050 и SM-0001 с WebKit и Edge подтверждены порядок setup и точная последовательность из четырёх продуктовых пар. Прямой Playwright `--list` для SM-0001 без выбора проекта отдельно вернул ровно setup-chrome и chrome. Полный discovery Runner через `--project=*` охватывает также дополнительные объявления, что сохраняет проверку ошибочно добавленных проектов.

В модели результата известные канонические и исторические setup-проекты сохраняют роль setup у SM-0000 даже вне плана. Несовпадение с планом продолжает отмечаться в отчёте, попытки и повторы остаются привязанными к фактическому проекту. В журнале целевых проверок 44 pass, 800 assertions. Повторная проверка охватывает только правки code-review; продукт и Juxt не запускались.

# T2. Независимое ревью кода

**Вердикт — требуется одно исправление P2.** Проверен T2 относительно `1bc2e12`, включая исправление порядка листинга.

**P2 · `automation/runner/run-result.ts:246` — дополнительный фактически выполненный setup получает роль продукта.** Роль зависит от принадлежности проекта к выбранным `setupProjects`. На синтетическом отчёте с запланированным `setup-chrome` и двумя фактическими записями SM-0000 результат сохранил `setup-chrome` с ролью `setup`, а `setup-edge` с ролью `product` и `outsidePlan: true`. В локальном отчёте такой вход в аккаунт обозначается как продуктовая проверка. Принадлежность к плану уже хранится отдельно. Для определения роли следует учитывать ID и известный проект setup, в том числе исторический `setup`. Добавить проверку, что у незапрошенного setup сохраняются роль, попытки и признак выхода за план.

Первоначальное замечание о профиле по умолчанию прямого Playwright отозвано после сверки области действия. В разделе 5 спецификации (строки 79–104) все команды используют `./run-tests`; Chrome и Docker заданы совместно для этой точки входа. План T2 (строки 165 и 185) требует регистрации шести профилей для discovery и совпадения профиля при выборе через Playwright и Runner. Выбор `--project=edge` и `--browsers edge` ведёт к одной конфигурации проекта. Прямой `playwright test --list SM-0001-chats-section.spec.ts` без проекта показал все шесть профилей, Runner без флага браузера — только Chrome. README и START описывают запуск через Runner. В документации прямой диагностики достаточно указать явный `--project=<id>` и поведение Playwright при его отсутствии. Дополнительная обработка аргументов в конфигурации T2 не требуется.

Проверка основного пути подтвердила, что Runner нормализует фильтры до подготовки, сохраняет порядок ID × браузеры и использует точный список файлов. Проверки файлов, отпечатков и UUID выполняются до Playwright discovery. Планирование и подготовка согласованы по форме `accountCounts`. Продуктовая фаза использует `--no-deps`, один worker и один retry. Сбор результатов сохраняет первую неудачную попытку и успешный повтор. Старому плану без `setupProjects` соответствует исторический проект `setup`, а идентификатор `msedge` остаётся читаемым.

Для проверки замечаний выполнены два локальных листинга и одно построение результата в памяти. В сохранённом логе после исправления порядка прошли 37 целевых тестов, также прошёл typecheck. Полный сервисный прогон повторно не выполнялся. Работа со стендом, браузерными сессиями и публикацией находится за пределами этого ревью.

## Повторное ревью исправлений

**Итоговый вердикт — PASS. Замечание P2 закрыто.** Проверен точный diff `task-2-code-fix.diff`; `git apply --reverse --check` подтвердил его соответствие worktree.

В `automation/runner/run-result.ts:246` роль SM-0000 теперь определяется именем известного setup-проекта. Проверка охватывает исторический `setup` и все шесть канонических имён. Отдельный регрессионный тест проверяет роль, `outsidePlan`, сообщение первой ошибки, успешный повтор и пустой список исполненных продуктовых ID.

Согласованное улучшение в `playwright.config.ts:40` использует штатное поле `TestProject.default` закреплённого Playwright. Выбор по умолчанию включает Chrome и его зависимость. При явном выборе доступны остальные проекты. В `automation/runner/run.ts:30` Runner передаёт wildcard аргументом дочернего процесса, и установленный Playwright сопоставляет его со всеми объявленными проектами. Прямой листинг и отдельный синтетический worker-тест проверяют выбор по умолчанию и явный Chromium. По сохранённому логу полный внутренний discovery вернул 356 продуктовых ID, 2136 пар и шесть setup.

По сохранённым результатам исправления прошли 44 целевых теста в пяти файлах (800 assertions) и typecheck. Дополнительных замечаний к этому diff нет. Полный сервисный набор после исправления не повторялся.

## T3: согласованные границы и первый spec-review

Карта дополнительных call sites была подготовлена до GO и сохранена в `task-3-scope.md` рабочего SDD-каталога. В постоянный reviews.md она перенесена во время первого ревью; требование плана о предварительном размещении именно здесь выполнено с опозданием. Все перечисленные изменения были заранее разрешены контроллером.

| Файл | Вызов и область |
|---|---|
| `automation/runner/expiry.ts:6–24` | `prepareExpiration` запускает Chromium, открывает П1 через `participant` и передаёт Browser в lookup, staging и cleanup. Явно передать BrowserId всем трём путям и использовать общий запуск по профилю. |
| `tests/web-pc/fixtures/group-links/expiry-state.ts:129,275,369,376` | Lookup, staging и cleanup получают BrowserId от Runner и передают в `withPair`. Продуктовый `withPreparedExpiration` может взять BrowserId из своего TestInfo и передать в `withThree`. Продуктовый вход RG-0179 остаётся прежним. |
| `tests/web-pc/fixtures/call-history/owned-history-call.ts:7–8,109–110` | Подготовка П2 в `withHistoryActors`. `withHistoryCall` уже принимает TestInfo. По inventory используется SM-0092, SM-0093, RG-0075, RG-0076. |
| `tests/web-pc/fixtures/calls-and-stickers/call.ts:23–29` | Общий П2 в `withPair`. В Playwright использовать каноническое имя product-проекта. Так сохраняются сигнатуры продуктовых вызовов. Вызовы из expiry Runner передают BrowserId явно. |
| `tests/web-pc/fixtures/group-permissions/group-access.ts:8–10` | Общий П3 в `withThree`. Для П2 и П3 использовать один BrowserId этого проекта. |
| `tests/web-pc/fixtures/conferences/revisions/c31b6507b8b801bc/session.ts:20–25,57–59` | П3 через `withGuests`, П2 через `withPair`. `withMeeting` уже принимает TestInfo. Зарегистрированные RG-0066, RG-0067, RG-0068 и RG-0136 импортируют именно эту ревизию. |
| `tests/web-pc/fixtures/conferences/session.ts:24` и `tests/web-pc/fixtures/conferences/revisions/dabcb26def6cf44a/session.ts:24` | Тот же прямой вызов П3 требует обязательный BrowserId для typecheck. В inventory нет зарегистрированных импортёров. Изменение ограничить аргументом участника. |
| `automation/runner/run-result.ts:219–221,248–250,277–281,356` | T2 добавляет проекты setup. Для T3 сопоставить blocked с парой ID–project и показывать профиль у факта подготовки. Сохранить чтение старого формата. |
| `automation/checks/fresh-peer-session.test.ts:14,16,18,24,37,40,42,69,106` | Прямые вызовы изменённых prepare/save. Сохранить проверку повторного использования, принудительного входа, атомарной записи, abort и маскировки. |
| `automation/checks/run-attempt-diagnostics.test.ts:39,70–72` | Фиктивный subprocess setup пишет прежний `private/auth/user1.json`. Использовать привязанный private state выбранного профиля в обоих путях. Уточнить после принятия T2, так как файл меняется. |
| `automation/runner/selection.ts` | Использовать добавленные T2 канонические имена продуктовых и setup-проектов для строгого разбора TestInfo. При необходимости добавить общий узкий helper разрешения профиля. |

`tests/web-pc/fixtures/group-links/revisions/f5882206f04bc486/expiry-state.ts` вызывает общий `withPair` и `withThree`, но не содержит прямого `participant` и не импортируется текущими зарегистрированными тестами или Runner. Совместимая сигнатура общих wrappers позволяет сохранить этот файл. Фикстуры нативного выбора, создающие контекст из уже открытой страницы, относятся к отдельному аудиту переносимости.

Независимый spec-review: `/root/t3_spec_review`, gpt-6.2-astra high, diff относительно `e935edd`. Обнаружено одно важное замечание: URL/avatar matcher timeout имеет тип Error, поэтому не приводил к предусмотренному same-profile renewal. Fix round1 выполняется. Продуктовая приёмка открыта отдельно: корпоративный вход и SM-0001/SM-0107/RG-0066 в четырёх профилях ещё не выполнены.

### T3: итог реализации и проверок

### Отчёт исполнителя

База `e935edd`. Запланированный порядок продуктовых пар сохраняется. Setup и подготовка ролей запускаются при первом обращении к профилю, в отдельных фазах. Setup-only проходит выбранные профили в порядке CLI. Для каждой пары контролируется запас срока cookie; при возвращении в профиль нужные роли дополнительно открывают контакты в выбранном браузере и ждут подтверждения защищённого запроса. Роли, которые не использовались при первом возвращении, проходят probe при первом последующем использовании. При отозванной сессии происходит ограниченный повторный вход в том же профиле.

Состояние П1/П2/П3 сохраняется атомарно с правами 0600 в `private/auth/<browser>/<account>.json`. Версионированный хеш привязан к профилю, номеру роли, origin и логину. В файле используется штатная форма Playwright с дополнительным полем привязки. Локальный тест передаёт связанный файл закреплённому Playwright через штатный `storageState` и проверяет восстановленную cookie. `participant` отдельно отвергает state другого браузера, роли, стенда или логина и файлы без привязки до открытия контекста. Параметры контекста передаются явно и не подменяют проверенный state. Старые `userN.json` не мигрируют. В метаданных привязки и сообщениях нет паролей или сессионных токенов.

Отказ подготовки блокирует только ожидаемые пары данного профиля и требуемой роли. Результат setup и его вложения записываются под именем setup-проекта. Ресурс RG-0179 проверяется перед каждой доступной парой после готовности ролей с исходной квитанцией, блокировкой и временем стенда. Завершённая проверка расходует квитанцию по прежнему контракту. Следующий профиль может сохранить новый срок готовности и потребовать следующего запуска.

#### Файлы реализации

- Runner и Playwright: `automation/runner/accounts.ts`, `expiry.ts`, `preparation.ts`, `run-result.ts`, `run.ts`, `selection.ts`, `session-lifetime.ts`, `playwright.config.ts`.
- Активные вызовы участников: `tests/web-pc/fixtures/call-history/owned-history-call.ts`, `calls-and-stickers/call.ts`, `conferences/revisions/c31b6507b8b801bc/session.ts`, `group-links/expiry-state.ts`, `group-permissions/group-access.ts` под общим каталогом fixtures.
- Только для совместимости с обязательным параметром при typecheck: `tests/web-pc/fixtures/conferences/session.ts`, `tests/web-pc/fixtures/conferences/revisions/dabcb26def6cf44a/session.ts`. Они не являются зависимостями зарегистрированных сценариев по инвентарю.
- Зарегистрированный файл: `tests/web-pc/setup/SM-0000-login.setup.ts`. В `automation/catalog/web-pc.json` пересчитан только SHA-256 setup. Остальные сценарии и их критерии в diff отсутствуют.
- Проверки в `automation/checks/`: `accounts-session.test.ts`, `cross-browser-accounts.test.ts`, `fresh-peer-session.test.ts`, `run-attempt-diagnostics.test.ts`, `runner-preparation.test.ts`, `runner-session-lifetime.test.ts`.

#### Проверки

| Проверка | Исход |
|---|---|
| RED, `task-3-red.log` | Exit 1. Старый координатор не делает живую проверку по профилю, не изолирует П3 по профилю и не имеет API проверки привязки state. Bare Bun filter дополнительно подхватил одноимённые архивные файлы. |
| Пять целевых файлов, `task-3-focused.log` | Exit 0. 27 pass, 0 fail, 128 assertions. В том числе эмуляция отзыва Firefox/WebKit при сохранившемся сроке cookie, порядок попыток, привязка и штатная загрузка, очистка и маскировка. WebKit launcher в тесте выбора замокан, Chromium не вызывается. |
| `bun --no-env-file run catalog-check`, `task-3-catalog.log` | Exit 0. 5 местных тестов и 10 одноимённых архивных из-за bare Bun filter. |
| Typecheck и lint, `task-3-typecheck.log`, `task-3-lint.log` | Exit 0. |
| `git diff --check` | Exit 0. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks`, `task-3-service.log` | Exit 1. 302 pass, 4 skip, 1 fail. Ожидание диагностики исправлено в раунде 1. |

#### Продуктовая приёмка

Продуктовый стенд и Juxt в T3 не запускались. Для приёмки нужны подтверждённые runtime и контроль параллельного запуска из T4. Затем требуется SM-0000 и репрезентативные SM-0001, SM-0107 и RG-0066 в Chrome, Edge, Firefox и WebKit. Это включает реальную проверку корпоративного входа, раздельных ролей и поведения сервера при смене браузера. Для RG-0179 дополнительно нужна приватная квитанция и наступивший срок ресурса. При ограничении сервера на одну активную сессию возможны дополнительные входы между продуктами; долгие серии и нагрузка пока не измерялись.

#### Раунд исправлений 1

До исправления полный сервисный набор (`R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks`, `task-3-service.log`) завершился с exit 1, 302 pass, 4 skip, 1 fail, 3327 assertions, 307 тестов в 34 файлах, 200,47 с. Единственное падение — точное сравнение старой диагностической формы в `run-attempt-diagnostics.test.ts`: новый ожидаемый объект содержит канонический `browserId: 'chromium'`. Две известные проверки clipboard/Word прошли в этом запуске. Их прежняя нестабильность остаётся открытой.

После защищённого GET со статусом 200 проверка URL и аватара теперь возвращает неподтверждённую сессию, когда истекает время ожидания UI. Это разрешает одну обычную попытку свежего входа в выбранном браузере. Таймауты защищённого probe обрабатываются до сериализации состояния. Ошибки запуска браузера, открытия контекста, записи состояния и отмена продолжают передаваться как ошибки соответствующих операций. Отдельно исправлено точное ожидание browser-scoped диагностики.

| Проверка | Исход |
|---|---|
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/accounts-session.test.ts -t 'contacts response without'` | RED, exit 1, 1 fail. При GET 200 и отсутствующем аватаре старая проверка отклоняла Promise до обновления сессии, `task-3-fix1-red.log`. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/accounts-session.test.ts ./automation/checks/cross-browser-accounts.test.ts ./automation/checks/runner-session-lifetime.test.ts ./automation/checks/runner-preparation.test.ts ./automation/checks/fresh-peer-session.test.ts` | GREEN, exit 0. 28 pass, 0 fail, 130 assertions, 17,94 с, `task-3-fix1-green.log`. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/run-attempt-diagnostics.test.ts` | Exit 0. 4 pass, 0 fail, 218 assertions, 18,62 с, `task-3-diagnostics.log`. |
| `bun --no-env-file run typecheck` и `git diff --check` | Exit 0, `task-3-fix1-typecheck.log`. |

Для повторного ревью — точечный `task-3-fix1.diff` из трёх файлов относительно первоначального review diff. Полный актуальный diff — `task-3-review-final.diff`. Сервисный набор целиком после точечных исправлений отдельно не повторялся.

#### Раунд исправлений 2

Проверка URL теперь ждёт фиксации навигации (`waitUntil: 'commit'`). Защищённый GET и видимость аватара остаются обязательными. Синтетическая страница использует реальный Chromium, возвращает GET 200, показывает аватар и держит изображение незагруженным до выхода из проверки. Перед исправлением готовность ошибочно становилась false через 5 с. После исправления проверка успешна до `document.readyState === 'complete'`.

Если Playwright-фаза setup была вызвана и вернула false, Runner блокирует её зависимые продуктовые пары. Самому setup оставляет исход Playwright. Синтетика подтверждает `missing` для отсутствующего Firefox setup, `skipped` для пропуска с `workerIndex: -1`, ноль попыток продукта Firefox и успешные setup и продукт WebKit в обеих ситуациях. Отказ настройки до запуска по-прежнему записывает `blocked` для самого setup.

| Проверка | Исход |
|---|---|
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/accounts-session.test.ts -t 'unrelated image'` | RED, exit 1. 1 fail, получено false вместо true через 5,21 с. Лог `task-3-fix2-red.log`. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/accounts-session.test.ts` | GREEN, exit 0. 6 pass, 0 fail, 19 assertions, 14,25 с. Тест медленного изображения прошёл за 189 мс. Лог `task-3-fix2-green.log`. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/runner-preparation.test.ts -t 'launched setup without'` | RED, exit 1. 1 fail. Для отсутствующей попытки получен `blocked` вместо `missing`. Лог `task-3-fix2-setup-red.log`. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/runner-preparation.test.ts ./automation/checks/run-attempt-diagnostics.test.ts` | GREEN, exit 0. 18 pass, 0 fail, 292 assertions, 18,46 с. Лог `task-3-fix2-setup-green.log`. |
| `bun --no-env-file run typecheck` и `git diff --check` | Exit 0 после обоих изменений. Лог `task-3-fix2-typecheck.log`. |

Точечный diff к предыдущему снимку — `task-3-fix2.diff`, полный актуальный diff — `task-3-review-final-fix2.diff`. Полный сервисный набор отдельно не повторялся.

### T3 · Независимое ревью соответствия спецификации

**Вердикт по коду — нужны исправления.** В diff от `e935edd` один случай неподтверждённой сессии пропускает предусмотренное повторное получение сессии. Продуктовая приёмка открыта отдельно.

#### Важное замечание

1. При возврате в браузер успешный ответ защищённого списка контактов ещё требует подтверждения URL и видимости аватара. Обе проверки используют Playwright expect (`automation/runner/accounts.ts:23–29`). По таймауту этих проверок `probePreparedSession` пробрасывает исключение, так как распознаёт только имя `TimeoutError` (`automation/runner/accounts.ts:182–188`). Из-за этого управление минует вызов `renew` в `automation/runner/session-lifetime.ts:27–29`, а координатор блокирует оставшиеся пары с затронутой ролью. Согласованный контракт (`task-3-scope.md:35`) требует одной попытки свежего входа в том же профиле. В отдельной офлайн-проверке закреплённого Playwright открыл `/contacts` с искусственным GET 200 и без аватара через настоящий `openPreparedSession`. Результат после одного GET — исключение с `name === 'Error'` и сообщением `expect(locator).toBeVisible() failed`. Предлагаю явно возвращать неподтверждённую готовность для таймаутов UI внутри проверки, сохранив отдельную обработку прерывания, ошибок запуска браузера и записи state. Нужна регрессия на этот путь до одного вызова renewal.

#### Перед коммитом и передачей

- В `task-3-brief.md:3` дополнительные call sites требуется перечислить в `docs/automation/cross-browser/reviews.md` до правок. Рабочая карта со списком уже есть в `task-3-scope.md:5–20`. В общем журнале, заканчивающемся разделом T2 (`reviews.md:255–261`), список T3 отсутствует. При переносе результатов добавить карту в постоянный журнал, указав фактическую последовательность.

#### Что подтверждено по коду

- Путь и метаданные привязаны к браузеру, роли, каноническому origin и логину (`automation/runner/accounts.ts:15–17,128–155`, `automation/runner/env.ts:19–23`). Привязка вычисляется без пароля или токена. Setup начинает с пустого state и вызывает исходный корпоративный вход (`tests/web-pc/setup/SM-0000-login.setup.ts:6–11`). Локальный `shasum -a 256` для единственного изменённого зарегистрированного файла совпал с каталогом (`automation/catalog/web-pc.json:4–8`). Diff сохраняет ID, UUID и проверки ручных сценариев.
- Координатор последовательно обходит `plan.expected`, готовит браузер при первом использовании, сохраняет причины по паре и проверяет роли при возвращении. Число раундов контроля срока ограничено тремя (`automation/runner/preparation.ts:41–45,60–67,82–102,106–149,169`). Синтетический тест отражает отказ П3 Firefox, порядок пар и нулевые попытки для соответствующих блокировок (`automation/checks/runner-preparation.test.ts:122–155`). Результаты setup сопоставляются по конкретному проекту (`automation/runner/run-result.ts:218–225,246–249,274–284`).
- Launcher читает engine/channel/executablePath выбранного профиля, освобождает браузер и обрабатывает abort (`automation/runner/accounts.ts:159–173`). Участники используют переданный Browser и связанный state, закрывают контекст при отказе (`accounts.ts:247–258`). В активных путях П2/П3 передаётся проект TestInfo, в том числе в общей паре, тройке и ревизии конференций (`tests/web-pc/fixtures/calls-and-stickers/call.ts:24–31`, `tests/web-pc/fixtures/group-permissions/group-access.ts:10–22`, `tests/web-pc/fixtures/conferences/revisions/c31b6507b8b801bc/session.ts:22–39,61`).
- Подготовка RG-0179 выполняется для конкретной пары после проверки ролей. Отложенный ресурс сохраняет readyAfter и блокирует эту пару. При готовности повторно контролируется резерв ролей (`automation/runner/preparation.ts:149–169`). Адаптер сохраняет блокировку квитанции, lookup, staging, серверное время и cleanup собственной группы (`automation/runner/expiry.ts:7–25`, `tests/web-pc/fixtures/group-links/expiry-state.ts:339–344,371–375,396–399`).

#### Границы доказательств

В сохранённом журнале целевых проверок 27 pass и 0 fail (`task-3-focused.log:40–41`). Полный сервисный набор параллельно выполняет контроллер. Реальная проверка SM-0000, SM-0001, SM-0107 и RG-0066 во всех четырёх профилях ожидает готовности T4 и подтверждения исключительного использования аккаунтов. RG-0179 требует серверного срока и квитанции. Корпоративный стенд и Juxt в этом ревью не использовались. Проверка качества кода идёт отдельным этапом.

#### Повторное ревью, раунд 1

**Вердикт — исходное замечание закрыто, требуется одно исправление в изменённом ожидании URL.**

- При успешном GET и отсутствующем аватаре таймаут UI возвращает false. Для такого вывода координатор вызывает один renewal выбранного профиля. В регрессии использованы настоящие Chromium, Playwright и функция проверки контактов (`automation/runner/accounts.ts:27–34`, `automation/checks/accounts-session.test.ts:130–151`, `automation/runner/session-lifetime.ts:27–30`). Отмена проверяется после probe и до записи. Запуск браузера, создание контекста и сохранение state вынесены за пределы перехвата таймаута готовности (`automation/runner/accounts.ts:163–175,181–197`). Сравнение диагностического факта теперь включает профиль, роль, этап и причину (`automation/checks/run-attempt-diagnostics.test.ts:250–255`).
- **Важное новое замечание.** В `automation/runner/accounts.ts:28` вызов `page.waitForURL(..., { timeout: 5000 })` по умолчанию ждёт также событие load. Из-за этого полностью видимые контакты с подтверждённым ответом сервера признаются неподготовленными, если вспомогательный ресурс загружается дольше пяти секунд. Проверка вызывается и во время свежего входа (`accounts.ts:122–123`), что способно заблокировать рабочий профиль. В адресной офлайн-проверке открыл настоящим Chromium локально перехваченную страницу с видимым аватаром, успешным GET и картинкой с задержкой 6,2 с. Штатный `openPreparedSession` вернул `{"ready":false,"received":1,"visible":true,"contacts":"/contacts"}`. Для проверки перехода можно явно использовать `waitUntil: 'commit'`. Регрессия должна подтверждать, что достаточно текущего URL, видимого аватара и завершённого защищённого запроса при медленной картинке.
- Постоянный журнал содержит карту call sites и фактические сроки её размещения (`docs/automation/cross-browser/reviews.md:285–301`). В сохранённых логах раунда 28 целевых и 4 диагностических теста прошли, 130 и 218 assertions соответственно (`task-3-fix1-green.log:41–43`, `task-3-diagnostics.log:9–11`). Полный набор до исправления имел одно падение диагностического ожидания. Продуктовая приёмка ожидает T4 и подтверждения эксклюзивного использования аккаунтов.

#### Повторное ревью, раунд 2

**Итоговый вердикт по реализации T3 — соответствует спецификации. Оба замечания к проверке готовности закрыты.**

В `automation/runner/accounts.ts:28–29` ожидание URL использует `waitUntil: 'commit'`. Для успешной готовности остаются обязательными окончание защищённого GET со статусом 200, URL контактов и видимый аватар. Офлайн-регрессия удерживает запрос изображения до конца проверки и подтверждает готовность контактов при ещё загружающемся документе (`automation/checks/accounts-session.test.ts:152–183`). В логе тест прошёл за 189 мс, все шесть проверок файла прошли (`task-3-fix2-green.log:9–13`).

В `automation/runner/preparation.ts:78–85` явная блокировка самого setup сохраняется при отказе конфигурации до запуска. После вызова setup координатор блокирует только зависимые продуктовые пары профиля. Две синтетические сборки отчёта проверяют статусы missing и skipped для setup Firefox, ноль попыток продукта Firefox и успешные попытки WebKit (`automation/checks/runner-preparation.test.ts:209–244`). В журнале подготовки и диагностики все 18 проверок прошли (`task-3-fix2-setup-green.log:17,25–27`). Новых замечаний к точечному diff нет.

Продуктовая проверка корпоративного входа и ролей в четырёх профилях ожидает T4 и подтверждения выделенного окна для аккаунтов. Проверка полного сервисного набора после второго раунда на момент ревью отсутствует.

### T3. Независимое ревью качества

**Вердикт для task-3-review-final.diff относительно e935edd — нужны исправления.** По исходному снимку найдено одно дополнительное расхождение в учёте результата setup. Независимое ревью спецификации отдельно ведёт исправление ожидания URL в `automation/runner/accounts.ts:28`.

#### Important

- `automation/runner/preparation.ts:85` записывает причину блокировки самого SM-0000 после запуска его Playwright-фазы. Валидный JSON с пустыми suites или без выполненной попытки ожидаемого setup возвращает false в `automation/runner/run.ts:201–203`. В результате `automation/runner/run-result.ts:278–287` записывает для setup «blocked · Подготовка SM-0000 не прошла» и скрывает фактическое отсутствие результата либо пропуск без worker. Для инженера, расследующего отчёт, это разные причины. Убрать присвоение blocked для самого setup после вызова, сохранить блокировку зависимых продуктовых пар и сохранить причину на `preparation.ts:78` при отказе конфигурации до запуска. В синтетической проверке нужны missing для setup без попытки, blocked с нулём попыток для зависимого продукта и независимый результат другого профиля.

#### Что подтверждено по коду

- `automation/runner/preparation.ts:108–165` обрабатывает пары последовательно. Состояние ролей принадлежит профилю. При возврате сначала проверяются необходимые роли; остальные сохраняют требование проверки до следующего использования. `automation/runner/session-lifetime.ts:26–32` ограничивает обновление одной попыткой и перечитывает резерв. Тесты независимости отказа П3 и отзыва сессии с действующей cookie находятся в `automation/checks/runner-preparation.test.ts:122,170`.
- `automation/runner/accounts.ts:131–163` проверяет хеш браузера, роли, origin и логина и заменяет файл атомарно после сериализации и проверки отмены. В `accounts.ts:250–265` участник использует переданный Browser, явно передаёт проверенный state и закрывает контекст при ошибке. `tests/web-pc/setup/SM-0000-login.setup.ts:7–11` выполняет исходный корпоративный вход перед сохранением.
- `automation/runner/expiry.ts:9–25` сохраняет блокировку квитанции, проверку времени стенда и обработчики lookup, stage и cleanup. `tests/web-pc/fixtures/group-links/expiry-state.ts:131,277,371,399` доставляет выбранный профиль участникам каждой операции. `automation/catalog/web-pc.json:7` меняет SHA-256 setup и сохраняет UUID.

#### Проверенные контракты и границы

Сверены границы функций, разрезанные diff: детекция защищённого запроса и обработка false в `accounts.ts:22–42,121–124`, передача окружения в продуктовую фазу в `run.ts:226–234`. Для риска потери различия между отсутствующей попыткой и блокировкой проверены `run-result.ts:65–78,248–255,274–295` и существующие ожидания случаев повреждённого JSON, SIGINT и отсутствующей конфигурации в `automation/checks/run-attempt-diagnostics.test.ts:220–230,250–255`. Пустой корректный отчёт и повреждённый отчёт проходят разные пути Runner.

Тесты повторно не запускались. В отчёте исполнителя полный сервисный прогон предшествует раунду исправлений. После него зарегистрированы 28 целевых и 4 диагностических прохода. Реальная приёмка корпоративного входа, ролей и независимости браузеров остаётся открытой до готовности T4 и согласования монопольного доступа к аккаунтам.

#### Повторное ревью раунда 2

**Итоговый вердикт качества T3 — одобрено.** Проверен `task-3-fix2.diff` к рассмотренному снимку. В `automation/runner/preparation.ts:83–86` после вызова Playwright Runner блокирует только зависимые продукты профиля. Для отказа конфигурации до запуска сохраняется отдельная причина для setup (`preparation.ts:78`). Регрессия `automation/checks/runner-preparation.test.ts:209` проверяет Firefox setup со статусами missing и skipped, ноль попыток зависимого продукта и независимый результат WebKit.

В `automation/runner/accounts.ts:28–30` ожидание фиксации URL сохраняет проверки защищённого ответа и видимости аватара. Тест `automation/checks/accounts-session.test.ts:152` удерживает запрос изображения открытым и проверяет готовность до завершения загрузки документа. Новых замечаний по точечному diff нет. В отчёте исполнителя для этого раунда зафиксированы 6 и 18 прошедших проверок и успешный typecheck. Реальная продуктовая приёмка остаётся открытой.

Контроллер после round2: `bun --no-env-file run lint` и `git diff --check` — exit 0. Независимые spec/code-review приняли финальную редакцию; продуктовая приёмка T3 остаётся открытой.

## T4: реализация, проверки и независимые ревью исходников

Дополнительные к brief пути заранее согласованы в SDD scope: `run-lock.ts`, узкие изменения `env.ts`, synthetic `run-attempt-diagnostics.test.ts`; round2 включил `run-result.ts` для единого provenance. `process.ts` не менялся. Docker из точного коммита — отдельная незавершённая контрольная точка.

### T4. Реализация для независимого ревью

База — принятый T3 `f4fe7a4487337bd3df277db9406821011068549b`. Рабочий diff без коммита — `task-4-source.diff`. Приватные результаты, ранее существовавшие snapshots и документы этапа в diff не входят.

- `run-tests` сохраняет argv границы, обрабатывает runtime, сохраняет Docker по умолчанию и использует общий Bun Runner в native. Отсутствующие приватные env-файлы не запрещают Docker list/check-env. Compose запрашивает linux/amd64, Dockerfile использует branded install CLI из Playwright 1.64.1 при неизменных зависимостях.
- Runtime guard реализован в `automation/runner/run-lock.ts` и вызывается напрямую координатором для изменяющих состояние операций, включая resume. У обеих сред один guard в физическом `private/runs`. В Docker сохранён старый Linux flock fd 9 до `exec bun`. Смешанный запуск старого и нового Runner на одном каталоге не поддерживается; продуктовая приёмка обеих новых сред ждёт нового image/cutover и эксклюзивности аккаунтов. Оставленный SIGKILL или изменённый владелец требуют ручной проверки; автоматического снятия нет. Native RG-0179 сохраняет старый отдельный контракт ресурса.
- Проба запускает Playwright `launchServer` на loopback и связывает активный дочерний PID, наблюдавшийся executable и версию подключённого процесса. Chrome/Edge дополнительно сверяются с системным bundle или dpkg. WebKit указывает revision сборки Playwright и версию API, без трактовки как Safari. Сырой stderr Playwright, полный executable path и auth/Juxt окружение в evidence не передаются. Для Yandex неподтверждённый путь запрещён до запуска; продукт остаётся заблокирован до T6 даже при наблюдении приложения.
- В production `main` всегда запускается с real `probeBrowsers`. Явный внутренний dependency argument используется только synthetic test harness. Штатный `--check-env` до каталога, входа и publisher. `--list` до любой пробы. Обычный прогон сохраняет первоначальный план в `plan.json`, наблюдения в `browserEnvironment`/`browserAvailability`, формирует только runnable view для координатора и пишет blocked по ожидаемым парам из исходного плана. Поля постоянной схемы результата/отчётов относятся к T7.
- Narrow env additions читают токен из `.env.juxt` только когда native действительно публикует, и защищают переданный Yandex path в общих диагностических строках. Существующий synthetic `run-attempt-diagnostics.test.ts` использует fixture entrypoint в изолированной копии, содержит запрос Firefox+Chromium с blocked Firefox, полный сохранённый план и отсутствие Firefox фаз. Проверяет удаление guard после завершения и сигналов.

#### Проверки

- RED от `R7_NO_DOTENV=1 bun --no-env-file test automation/checks/cross-browser-environment.test.ts` — 0 pass / 6 fail до реализации. Первая проверка показывает реальное ошибочное направление полного argv в Docker. Остальные ловят отсутствие интерфейсов. Лог `task-4-red.log`.
- Ранняя GREEN версия — 6 pass, typecheck 0, lint 0. Изолированный focused — 34 pass / 0 fail в `task-4-focused-exact.log`; typecheck 0. Повтор после fix1 описан ниже. Бывший тестовый вызов без `./` также подобрал две архивные локальные копии теста, обе падают из-за отсутствующего у старых копий dotenv. Текущий checkout в этом логе имел 4 pass. Изолированный финальный запуск указан в `task-4-attempt-diagnostics-exact.log`.
- Тест реального guard macOS ↔ Docker на временном bind — обе стороны одновременно не вошли, exit 75 на конкурентах, после освобождения exit 0, неизменённая запись владельца, 0700/0600, host UID mapping правильный. Известный старый ARM image использован только для исполнения нового TS helper на временном mount с `--network none --pull never`. Лог `task-4-guard-host-docker.log`. Несовместимость legacy flock проверялась отдельно и зафиксирована в `task-4-scope.md`.
- Native preflight observation с scrubbed env — macOS 15.7.7 arm64, Playwright 1.64.1, Chrome 159.0.8154.34, Edge 158.0.4370.45, Firefox 157.0 r1555. У WebKit не было pinned файла. Exit 1. `codeRevision` null, наблюдение до коммита. Лог `task-4-native-preflight.log`. Контроллер одобрил установку только pinned WebKit в локальный кэш. CLI скачал WebKit 27.2 r2370 с кодом 0; отдельный WebKit и все четыре профиля после установки завершились с кодом 0.
- Docker amd64 image из точного коммита, preflight, build revision/digest и `environments.md` — следующий checkpoint по GO контроллера после независимого ревью. Браузерные пробы не входят в продукт и не используют auth/Juxt.

#### Round 1 после spec review

Снимок исходного diff — `task-4-before-fix1.diff`, узкий diff исправлений — `task-4-fix1.diff`, текущий полный source diff — `task-4-source.diff`. `docs/automation/cross-browser/environments.md` отдельно готов для doc review.

1. `--list` и `--check-env` в обоих runtime сохраняют argv, очищают известные account/Juxt/stand переменные и Docker диагностике задают только `--env-file /dev/null`. Обычный Docker вызов продолжает передавать прежние приватные файлы. Тест использует fake envfiles/credentials и не затрагивает настоящие.
2. Самодекларированных `Info.plist` данных для произвольного macOS Yandex файла недостаточно. До независимого подтверждения издателя профиль blocked до запуска. Тест создаёт локальный подставной bundle; launch не вызывается.
3. Native RG-0179 блокируется с причиной «Блокировка квитанции» до импорта подготовки, даже если локально настроен обычный внешний путь. Искусственный прогон содержит RG-0179 и SM-0001, сохраняет результат второй пары и ноль попыток первой. Docker receipt contract сохранён.
4. Native `emulation: null` до наблюдения отдельного источника. Docker сравнивает нормализованную daemon arch и process arch, возвращает null при неизвестном daemon.

Финальные точные `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-environment.test.ts ./automation/checks/run-attempt-diagnostics.test.ts` — 14 pass / 0 fail, 318 проверок, `task-4-fix1-green-final.log`. `bun --no-env-file run typecheck`, `bun --no-env-file run lint`, POSIX syntax и `git diff --check` — 0. Нативный `--check-env --browsers all` после fix1 — 4 available, exit 0, `codeRevision:null`, `emulation:null`, `task-4-fix1-native-all.log`. Нет продуктового входа и Juxt.

Фактический временный entrypoint сохранил Bun fd 9 с записью FLOCK в `/proc/self/fdinfo/9`. SIGTERM вернул 143, после него независимый flock вернул 0. Legacy flock при удержании также мог дать 0 в том же и в другом контейнере (device 43 inode 54) либо при разных devices 43/46 на inode 40. Удержание дескриптора доказано, универсальное исключение legacy не заявляется. Новый атомарный guard удержался в обе стороны macOS↔Docker и отдельно между двумя Docker-контейнерами на разных bind-проекциях одной папки (device 43 inode 46): contender 75, после SIGTERM 0, owner не изменился. Логи `task-4-legacy-fd-retention.log`, `task-4-guard-docker-docker.log`; временные каталоги и контейнеры удалены.

#### Round 2 после code review

Снимок перед исправлениями — `task-4-before-fix2.diff`, ограниченный diff — `task-4-fix2.diff`, полный снимок после — `task-4-after-fix2.diff`. В расширенный scope вошли `run-result.ts` и метаданные в существующем Dockerfile. `process.ts` не менялся.

1. Native принимает только полный SHA реального чистого Git checkout. Runner сверяет физический корень Git с ROOT, проверяет статус включая untracked и повторно сверяет HEAD. Git-подпроцесс не наследует `GIT_DIR` и переменные подмены index/checkout. В Docker SHA читается из `/etc/r7-runner-build-revision`, записанного из build arg в образе. Команда приёмки по-прежнему строит этот образ из `git archive` указанной редакции. При отсутствии подтверждённых метаданных сохраняется null. Значение runtime вычисляется один раз для операции и передаётся пробам, плану, фазам и builder результата.
2. Один lifecycle с AbortSignal охватывает первый discovery, вторую выборку `--list`, preflight и phases. Проверка отмены после обоих вызовов discovery блокирует переход к следующей операции даже при exit 0 дочернего Playwright. Родитель сохраняет SIGTERM → 143 и SIGINT → 130. Механизм мягкой остановки дочернего Playwright через SIGINT сохраняет существующее поведение. Guard приобретается только перед изменяющими состояние ветвями.

RED двух узких регрессий — 2 fail, поддельный native SHA и продолжение обычного запуска после отмены во время первой выборки. Final exact tests `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-environment.test.ts ./automation/checks/run-attempt-diagnostics.test.ts` — 15 pass, 0 fail, 331 проверка. Синтетическая проверка покрывает оба сигнала и обе выборки, отсутствие обработки плана/попыток после отмены и единообразный provenance в JSON. Planning suite — 9 pass, 0 fail. Typecheck, shell syntax и `git diff --check` — 0.

Проверка штатного native `./run-tests --runtime native --list --ids SM-0000 --browsers edge` без сигналов — код 0, одна setup-пара. При реальном сигнале этому же процессу после появления дочернего Playwright discovery — SIGTERM 143 и SIGINT 130, stdout/stderr пусты. Независимая sandbox Git-проверка возвращает собственный HEAD для чистого дерева и null при незакоммиченном файле, даже с унаследованными fabricated SHA и GIT_DIR. Лог `task-4-fix2-cli-proof.log`.

Повтор native `--check-env --browsers all` с подставленным SHA из 40 нулей — 4 available, exit 0, у каждого наблюдения и среды codeRevision null. Лог `task-4-fix2-native-all.log`. Продуктовый вход, Juxt и сборка Docker по-прежнему не выполнялись. Непроверенные пользовательские snapshots сохранены.

### Spec compliance — ❌ нужны исправления

Ревью исходного diff T4 от f4fe7a4487337bd3df277db9406821011068549b. Проверка исходного кода и приёмка сборки имеют разные контрольные точки.

#### Подтверждено

- Для Chrome и Edge явно передаются `channel` и engine. Путь и принадлежность пакету или macOS bundle проверяются до выдачи результата. WebKit идентифицируется как Playwright WebKit с ревизией. Ошибка одной пробы даёт blocked, следующие браузеры обрабатываются по порядку. См. `automation/runner/browser-environment.ts:49,86,160,190,200`.
- В `automation/runner/run.ts:170,188,191,204` режимы list и check-env отделены от выполнения и публикации. Частично выполненный прогон сохраняет полный план и выделяет доступные пары в отдельный план исполнения. Сквозной synthetic тест проверяет заблокированные setup и продукт, доступный продукт, состав фаз и incomplete. См. `automation/runner/run.ts:151,226,268,337`, `automation/checks/run-attempt-diagnostics.test.ts:158`.
- Позиционные параметры передаются через `"$@"`. Неверное и повторное значение runtime обрабатывается до вызова Bun/Docker. См. `run-tests:19,35,44,60`, `automation/checks/cross-browser-environment.test.ts:16`. Параметры Playwright сохраняют `workers: 1` и `retries: 1` в `playwright.config.ts:16,19`.
- Guard использует атомарный mkdir, проверяет владельца перед release и оставляет несогласованное состояние для ручной проверки. Реальное встречное удержание на bind и повторный захват после освобождения подтверждены `task-4-guard-host-docker.log:91`. Старый Linux flock вызывается до exec в `docker/runner/entrypoint.sh:5–11`. Межмашинная эксклюзивность и переход со старого образа остаются обязательными условиями продуктового запуска.

#### Important

1. **Docker preflight получает приватные credentials.** В `run-tests:51–59` Compose для `--check-env` читает оба приватных env-файла, если они существуют. В `docker-compose.yml:13–24` токен Juxt, учётные данные и имена попадают в конфигурацию контейнера, в том числе через уже экспортированные host-переменные. Чистое окружение дочернего браузера в `automation/runner/browser-environment.ts:157–165` не защищает эту границу. Более того, ошибка разбора постороннего файла способна сорвать preflight. Нужен credential-free Docker-путь для preflight, сохраняющий выбор браузеров, путь Yandex и argv. Для регрессии достаточно временных env-файлов с синтетическими значениями и экспортированного sentinel, без доступа к настоящим секретам.
2. **Проверка Yandex до старта на macOS принимает самодекларацию приложения.** `automation/runner/browser-environment.ts:56–68,148–160` принимает произвольный пользовательский путь и сверяет поля Info.plist рядом с ним. Принадлежность переданного бинарника издателю этим не подтверждается. Выполнение начинается до последующих проверок. По `task-4-scope.md:61` неподтверждённый executable должен блокироваться именно до запуска. Для T4 достаточно возвращать blocked для Yandex на macOS до появления проверяемого основания для запуска, либо использовать подтверждённую identity подписи приложения; продуктовая квалификация остаётся отдельной задачей T6.
3. **Native может начать RG-0179 без подтверждённой совместимости квитанции.** В `automation/runner/run.ts:307–315` подготовка вызывается одинаково в native и Docker. Проверка вызываемой функции `automation/runner/expiry.ts:9–17` и `tests/web-pc/fixtures/group-links/expiry-state.ts:24–47` показывает, что доступного локального каталога 0700 и успешного локального flock достаточно, чтобы открыть аккаунт и начать подготовку. Совместимость с Docker-квитанцией или её lock эта проверка не устанавливает. Риск касается явно заданного внешнего пути на машине с flock; отсутствие ресурса на обычной macOS уже приводит к ошибке. До подтверждения ресурса scope требует парный blocker (`task-4-scope.md:28`). Достаточно блокировать подготовку этой пары в native, сохраняя другие пары runnable.
4. **Native объявляет отсутствие эмуляции без наблюдения.** В `automation/runner/browser-evidence.ts:46–55` literal false ставится при любом native-запуске, включая x64 Bun на Apple Silicon под Rosetta. `process.arch` характеризует процесс. Это может дать ложное утверждение о проверенном сочетании ОС, архитектуры и runtime. При невозможности подтвердить режим нужно использовать уже предусмотренный null; на Apple Silicon можно отдельно наблюдать режим процесса. См. требование `task-4-scope.md:62`.

#### Границы проверки

- По сохранённым логам `task-4-focused-exact.log:73–76` — 34 pass, `task-4-attempt-diagnostics-exact.log:9–12` — 4 pass. `task-4-native-all.log:15,39,63,87` фиксирует доступность всех четырёх профилей после установки WebKit, `codeRevision` в этом precommit-наблюдении null (`task-4-native-all.log:10`). Тесты и продукт повторно не запускались.
- ⚠️ На момент просмотра `task-4-docker-legacy-fd.log:2–4` содержит AssertionError. Исходник сохраняет вызов flock, но доказательство фактического удержания fd в Bun после exec нужно получить из завершившегося эксперимента.
- ⚠️ Сборка чистого amd64-образа из точного SHA, Docker preflight, его архитектура/эмуляция и `docs/automation/cross-browser/environments.md` отнесены контроллером к следующей контрольной точке. Вывод о готовности инфраструктуры или о продуктовом покрытии из этого ревью не следует.

**Качество в пределах проверенных контрактов — нужны исправления.**

#### Итог повторного spec review — ✅ исправления исходного кода одобрены

Все четыре Important первого раунда закрыты в `task-4-fix1.diff`. В изменённых фрагментах новых блокирующих расхождений не обнаружено.

- Обёртка снимает известные переменные стенда, аккаунтов и Juxt в обоих диагностических режимах до запуска Bun либо Docker. Compose получает в этих режимах только `--env-file /dev/null`. Обычный запуск сохраняет прежние env-файлы и параметры. См. `run-tests:11,47,62` и synthetic-проверку обеих веток в `automation/checks/cross-browser-environment.test.ts:41`.
- Проверка macOS Yandex останавливает неподтверждённое приложение до launch даже при наличии ожидаемых полей Info.plist. См. `automation/runner/browser-environment.ts:61,154,161` и `automation/checks/cross-browser-environment.test.ts:101`.
- Подготовка RG-0179 возвращает в native парный blocker перед импортом модуля, работающего с квитанцией. Для соседнего SM-0001 synthetic-прогон проверяет passed, для RG-0179 — blocked без попыток. См. `automation/runner/run.ts:307` и `automation/checks/run-attempt-diagnostics.test.ts:170`.
- Native сохраняет неизвестный признак эмуляции, Docker при известной архитектуре daemon сравнивает её с архитектурой процесса. См. `automation/runner/browser-evidence.ts:46–55`, `task-4-fix1-native-all.log:8`.

Результат изолированного набора — 14 pass, 0 fail, 318 assertions (`task-4-fix1-green-final.log:49–51`). В последнем native preflight четыре available, до фиксации редакции (`task-4-fix1-native-all.log:10,15,39,63,87`). В ходе ревью запусков не выполнялось.

Контрольная точка legacy fd закрыта отдельным экспериментом: после exec в Bun дескриптор 9 с FLOCK сохранялся, но конкурент мог получить 0 даже при одинаковых видимых device/inode (`task-4-legacy-fd-retention.log:2–7`). Для новой атомарной блокировки проверены macOS↔Docker и Docker↔Docker, в том числе отказ конкурента с 75 и успешный захват после release (`task-4-guard-host-docker.log:91`, `task-4-guard-docker-docker.log:41–44`). Гайд требует вывести старые Runner из эксплуатации и подтвердить эксклюзивность аккаунтов перед продуктовой проверкой любой новой среды (`docs/automation/cross-browser/environments.md:53–57`).

⚠️ Окончательная приёмка T4 всё ещё требует сборки Linux amd64 из точного коммита, фиксации image ID/SHA и фактических результатов Docker preflight в `docs/automation/cross-browser/environments.md:33–47`. Гайд на этом контрольном этапе корректно помечает Docker как ожидающий проверки.

#### Точечное ревью второго раунда — ✅ исходный код T4 одобрен

- Native берёт HEAD из физического корня текущего checkout, передаёт Git только PATH, HOME и LC_ALL, проверяет рабочее дерево с untracked-файлами и повторно читает HEAD. Неподтверждённая ревизия даёт null. Docker читает файл, записанный при сборке из build arg. См. `automation/runner/browser-evidence.ts:47–68` и `docker/runner/Dockerfile:13–15`. Проверка независимой чистой и изменённой копии зафиксирована в `task-4-fix2-cli-proof.log:3–4`.
- Один снимок среды передаётся всем пробам операции. Сохранённый план, фазы и итоговый JSON берут одинаковую ревизию из него. Проверен единственный вызов builder результата в рабочем Runner. См. `automation/runner/run.ts:182,238,272,278,351`, `automation/runner/run-result.ts:320`, `automation/runner/browser-environment.ts:184,204`. В текущем native preflight четыре профиля доступны и среда вместе с каждой пробой имеет null (`task-4-fix2-native-all.log:10–96`).
- Обе операции discovery используют общий AbortSignal и после возврата ребёнка проверяют отмену до следующего действия. Диагностические ветви завершаются перед guard и подготовкой аккаунтов. См. `automation/runner/run.ts:31–36,126–155,180–186,195–214`. Реальный штатный native CLI вернул 143 при SIGTERM и 130 при SIGINT во время первого discovery (`task-4-fix2-cli-proof.log:1–2`).
- По сохранённым логам прошли 15 адресных тестов с 331 проверкой и 9 тестов планирования (`task-4-fix2-green.log:50–52`, `task-4-fix2-planning.log:14–16`). Повторных запусков при ревью не было.

В пределах `task-4-fix2.diff` новых расхождений с ранее принятым контрактом нет. Для инфраструктурной приёмки по-прежнему нужны сборка из git archive точного SHA и Docker preflight, связывающий файлы образа, image ID, архитектуру и фактические версии браузеров. Запись build arg в файл сама по себе эту связь не доказывает.

### T4 — независимое ревью кода

**Вердикт по исходникам — нужны исправления.** База `f4fe7a4487337bd3df277db9406821011068549b`. Проверена полная версия diff после первого раунда исправлений. Сборка Docker из зафиксированного SHA и её preflight остаются отдельной инфраструктурной приёмкой.

#### Замечания, блокирующие приёмку кода

1. **Important — native может приписать результаты посторонней редакции.** `automation/runner/browser-evidence.ts:51` и `:56` принимают любой SHA-образный `R7_BUILD_REVISION` из окружения native. При обычном запуске из checkout переменная может относиться к предыдущей сборке, в том числе при локальных незакоммиченных изменениях. План сохраняет это значение в `automation/runner/run.ts:228`, а фазы и результат независимо читают ту же переменную в `automation/runner/run.ts:262` и `automation/runner/run-result.ts:316`. В изолированном вызове чистой функции `browserRuntime({ R7_RUNNER_RUNTIME: 'native', R7_BUILD_REVISION: '0'.repeat(40) })` на этом checkout получен SHA из сорока нулей. Это нарушает требование verified revision из `task-4-scope.md:62`. Использовать единый источник provenance для плана, наблюдений, фаз и результата. Для native подтверждать SHA выполняемого чистого дерева либо оставлять null при отсутствии доказательства. Для Docker сохранить build metadata из точного архива.
2. **Important — SIGTERM теряется на этапе discovery.** `automation/runner/run.ts:188` вызывает `loadProductCatalog` до установки обработчиков Runner, а вторая выборка `--list` в `automation/runner/run.ts:194` тоже не получает общий сигнал. В `automation/runner/process.ts:25` и `:32` временный обработчик передаёт дочернему процессу SIGINT при обоих сигналах. `loadProductCatalog` трактует остановку как ошибку чтения каталога. Фокусная проверка на штатном `./run-tests --runtime native --list --ids SM-0000 --browsers edge` в очищенном окружении: SIGTERM после появления первого дочернего процесса, exit **1** и «Playwright не смог получить каталог» вместо **143**. Обычный прогон проходит ту же первую выборку. Если дочерняя команда успеет вернуть успешный результат, дальнейшее выполнение также не увидит отмену. Охватить discovery и обе ветви общим сигналом, передать его дочерним вызовам, проверять до перехода к следующим операциям. Guard нужен по-прежнему только для операций, изменяющих состояние. Добавить регрессию на отмену во время discovery.

#### Что подтверждено в коде

- `automation/runner/browser-environment.ts:155` задаёт явные параметры выбора браузера и loopback. `:164`–`:191` связывают живой процесс с версией и ожидаемой установкой и дожидаются закрытия сессии. Контракт `BrowserServer.process/close/kill` сверен с установленным Playwright 1.64.1.
- `automation/runner/run.ts:268`–`:275` сохраняет исходный план и фильтрует только представление для исполнения. `automation/runner/run-result.ts:218` и `:294` учитывают исходные пары и дают incomplete для blocked. Изолированный тест проверяет сохранение успешного результата второго браузера рядом с заблокированным в `automation/checks/run-attempt-diagnostics.test.ts:159`.
- `automation/runner/run-lock.ts:15` создаёт guard атомарно, `:29`–`:35` проверяют владельца при снятии. Docker сохраняет fd 9 до exec в `docker/runner/entrypoint.sh:5`. Ограничения старого flock, ручное восстановление и требования к переключению описаны в `docs/automation/cross-browser/environments.md`.

Полные наборы тестов повторно не запускались. Две фокусные проверки выше не обращались к продукту или Juxt, не выполняли вход и не меняли index или HEAD.

#### Раунд 2 — исходники одобрены

Оба блокирующих замечания закрыты. В узком diff второго раунда дополнительных дефектов, препятствующих приёмке кода, не выявлено.

1. `automation/runner/browser-evidence.ts:47` определяет native SHA по HEAD и состоянию фактического корня checkout с очищенным окружением Git. Docker читает маркер, записанный при сборке в `docker/runner/Dockerfile:14`. План, наблюдения, фазы и единственный штатный вызов `buildRunResult` используют одно значение операции (`automation/runner/run.ts:238`, `:272`, `:279`, `:351`). В сохранённом `task-4-fix2-cli-proof.log` отдельный чистый checkout дал собственный HEAD, а checkout с незакоммиченным файлом и посторонним SHA дал null.
2. `automation/runner/run.ts:179` устанавливает обработчики до discovery. И первая выборка (`:34`), и вторая (`:203`) передают дочернему процессу сигнал и проверяют отмену после его выхода. Guard приобретается перед обычным запуском или публикацией. Сохранённая проверка штатного launcher подтверждает exit 143 для SIGTERM и 130 для SIGINT, а `automation/checks/run-attempt-diagnostics.test.ts:133` проверяет остановку до создания каталога результатов.

Граница этого решения — ревью кода. Docker amd64 из зафиксированного SHA и наблюдение доступности браузеров в нём требуют отдельной проверки. При повторном ревью наборы тестов и продукт не запускались.

## T4: независимая приёмка фактических сред

### T4. Приёмка сред из точной редакции

Редакция `80a20692c7e1ba8824940c42b7bec9e282080dae`. Изменения продуктового кода после этого коммита для проверки не использовались.

#### Docker

Точная сборка завершилась с кодом 0. Docker CLI работал с очищенным окружением PATH/HOME. Compose-проект `r7-t4-80a2069`, image `r7-t4-80a2069-runner:latest`. Build cli session 81013, лог `task-4-docker-build-80a2069.log`.

```sh
git archive --format=tar 80a20692c7e1ba8824940c42b7bec9e282080dae |
  docker build --platform linux/amd64 --progress plain \
    --file docker/runner/Dockerfile \
    --build-arg R7_BUILD_REVISION=80a20692c7e1ba8824940c42b7bec9e282080dae \
    --tag r7-t4-80a2069-runner -
```

Image ID и локальный RepoDigest `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756`, OS/arch `linux/amd64`. Image manifest `sha256:714c9c1a10b28d127f42f54930ed09cd2c2c86485b131a6bd523a6daba16993e`, config `sha256:ff8597ca178a4559f8ceb60673540b6df6a9b0651a0a978fa2317c1afe864131`. Внутри `/etc/r7-runner-build-revision` содержит тот же SHA, Bun 1.4.4, Playwright 1.64.1, Ubuntu 24.04 x86-64. Docker Desktop 29.9.2 daemon Linux/aarch64. Runner зафиксировал `arch:x64`, `daemonArch:arm64`, `emulation:true`. Лог `task-4-docker-metadata-80a2069.log`.

`./run-tests --check-env --browsers all` выполнялся скриптом и Compose из того же архива, в отдельном временном каталоге с пустыми mounts auth/runs/expiry и с scrubbed env, код 0. Все 4 результата имеют `available` и точный SHA. Точная команда из временной копии:

```sh
env -i PATH="$PATH" HOME="$HOME" R7_NO_DOTENV=1 \
  COMPOSE_PROJECT_NAME=r7-t4-80a2069 R7_EXPIRY_VOLUME="$PWD/isolated-expiry" \
  ./run-tests --check-env --browsers all
```

Успешно запущены Chrome 158.0.8127.88 (пакет 158.0.8127.88-1), Edge 158.0.4370.45 (пакет 158.0.4370.45-1), Playwright Firefox 157.0 r1555 и Playwright WebKit 27.2 r2370. Лог `task-4-docker-preflight-80a2069.log`.

Старый ARM-образ `sha256:f23687f70c1b264d24ee2fbaf7f212d34e3b603cae27f1c93fc90ca735ad4265` и его прежние tags подтверждены без изменений. Временная копия, один созданный контейнер `run --rm` и его пустая сеть удалены. Новый этапный образ сохранён, обычный tag web-pc-01-runner:latest не менялся. Лог удаления созданной временной пустой сети `task-4-docker-cleanup-80a2069.log`. В общие каталоги авторизации и результатов запуск не обращался.

#### Native

Чистый временный detached worktree точного коммита с существующими pinned packages через игнорируемое дерево `node_modules/`, без каталога `private`. Выполнено `env -i PATH="$PATH" HOME="$HOME" R7_NO_DOTENV=1 ./run-tests --runtime native --check-env --browsers all`, код 0. macOS 15.7.7 arm64, Bun 1.4.4, Playwright 1.64.1, `emulation:null`. Доступны Chrome 159.0.8154.34, Edge 158.0.4370.45, Playwright Firefox 157.0 r1555, Playwright WebKit 27.2 r2370. Среда и все 4 результата содержат точный SHA. Worktree удалён после выхода браузеров. Лог `task-4-native-exact-80a2069.log`.

Наблюдения добавлены в `docs/automation/cross-browser/environments.md`. Приёмка подтверждает запуск браузеров в пустых профилях. Доступ к тестовым аккаунтам, продуктовый cutover и проверка эксклюзивности остаются отдельными условиями. Продуктовых запусков и Juxt операций не было.

### Приёмка сред T4 — ✅ одобрено

Две проверенные среды относятся к коммиту `80a20692c7e1ba8824940c42b7bec9e282080dae`. В каждой Chrome, Edge, Firefox и Playwright WebKit получили `available`, оба preflight вернули 0.

| Профиль | Docker Linux amd64 | Native macOS arm64 |
|---|---|---|
| Google Chrome, канал chrome | 158.0.8127.88 | 159.0.8154.34 |
| Microsoft Edge, канал msedge | 158.0.4370.45 | 158.0.4370.45 |
| Playwright Firefox | 157.0 · firefox-1555 | 157.0 · firefox-1555 |
| Playwright WebKit | 27.2 · webkit-2370 | 27.2 · webkit-2370 |

**Docker.** Build log фиксирует передачу git archive указанного SHA в docker build для linux/amd64, запись того же SHA в `/etc/r7-runner-build-revision` и код 0 (`task-4-docker-build-80a2069.log:4,658,675`). Независимый docker image inspect для `r7-t4-80a2069-runner:latest` подтвердил linux/amd64. На этом Docker Desktop его `.Id` и digest в локальном `RepoDigests` равны `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756`. BuildKit идентифицирует это значение как digest manifest list; отдельные platform manifest и config указаны в `task-4-docker-build-80a2069.log:667–670`.

В образе зафиксированы Ubuntu 24.04, Bun 1.4.4, Playwright 1.64.1, штатные пакеты Chrome и Edge и полная ревизия (`task-4-docker-metadata-80a2069.log:3–12`). При запуске из Compose проекта этого же образа Runner наблюдал x64, daemon arm64 и эмуляцию. В каждом результате есть PID, executable, идентичность браузера, версия и тот же SHA (`task-4-docker-preflight-80a2069.log:1–110,118`). Отдельная проверка списков Docker не обнаружила контейнеров или сетей проекта приёмки после удаления временной сети.

**Native.** Лог фиксирует создание detached worktree нужного SHA, результат с macOS 15.7.7 arm64, `emulation:null` и Playwright 1.64.1, четыре браузерных процесса и код 0 (`task-4-native-exact-80a2069.log:1–14,19–110,115–116`). Чистая ревизия совпала в среде и во всех четырёх результатах. Независимо проверено отсутствие временного каталога checkout и регистрации этого worktree в Git.

**Предел результата.** Сведения и команды в `docs/automation/cross-browser/environments.md:29,41–65` согласуются с логами. Тег `web-pc-01-runner:latest` по независимому inspect всё ещё указывает на старый ARM-образ `sha256:f23687f70c1b264d24ee2fbaf7f212d34e3b603cae27f1c93fc90ca735ad4265`. Продуктовый запуск требует перехода на новый образ, вывода старых Runner и подтверждения эксклюзивности аккаунтов (`docs/automation/cross-browser/environments.md:74`). Приняты запуски браузеров в пустых профилях. Продуктовые результаты в этой приёмке отсутствуют.

После runtime-review контроллер проверил отсутствие локальных контейнеров/Runner/guard и переключил default Compose tag на тот же проверенный image ID. `docker compose --env-file /dev/null config --images runner` и `docker image inspect` подтвердили defaultTag `web-pc-01-runner`, Linux amd64 и ID `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756`; старый ID по-прежнему доступен. Дополнительного продуктового запуска не было.

## T5 CLIP-INVITE

Исходники и синтетический контракт приняты; продуктовая приёмка 40 пар открыта. Локальные подробные логи хранятся в git-ignored `.superpowers/sdd/2026-11-30-r7-cross-browser/`; ниже сохранены команды, результаты и независимые выводы.

### T5. CLIP-INVITE

База источников `80a20692c7e1ba8824940c42b7bec9e282080dae`. Текущий HEAD `07db067f00a30ac2de358c27defdcdf2a634d6b9` содержит документацию закрытия T4. [Scope, ручные строки и точные предусловия](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-scope.md). [Diff партии для ревью](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-review.diff), SHA-256 `798b504ca5e0dd22563b79f043b7d0abad2606158a56c9dde862368efec1a1c5`.

#### Требования и изменения

| Требование | Изменение и свидетельство |
|---|---|
| Доказать настоящий отрицательный результат | В локальном контексте проверка убирает настоящую кнопку копирования в inert template, подтверждает отсутствие именно кнопки и вызывает существующий `copyInvitationAddress` через обычный `await`. Успех отрицательного случая требует ошибки сравнения адреса, события trusted `insertFromPaste` с проверочной строкой и как минимум одной последующей наблюдаемой вставки той же строки. Тайм-аут до фактической вставки не даёт пройти этот контракт. |
| Восстановить пользовательское действие | Та же кнопка возвращается на страницу. Playwright нажимает её, приложение фикстуры копирует видимую ссылку, helper вставляет и возвращает точный адрес. Проверка отдельно сверяет значение из trusted события и проверяет через `withLocalEditor` вставку адреса на вторую строку. Все страницы и контексты закрываются после проверки. |
| Исправить только общую точку WebKit | Локальный редактор теперь объявляет UTF-8 непосредственно в своём HTML. В WebKit route-ответ с HTTP `charset=utf-8` без HTML metadata был прочитан в Windows-1251. Русское доступное имя текстового поля исказилось, поэтому исходный helper останавливался на `toHaveValue('')`. Нативные клавиши, разрешения, ожидания, тайм-ауты и очистка исходного helper сохранены. |
| Убрать ложноположительный путь Bun и проверить каскад | Старый Chromium-кейс с `.rejects` заменён проверкой через обычный `await` в multi-profile файле. Проверка DOCX по-прежнему выполняет прежнее сравнение имени из диалога. Отдельный прогон её полного файла и один Bun-процесс с clipboard перед DOCX завершились без ошибок. |
| Сопоставить партии с авторскими критериями | Карта содержит 64 партии, 110 smoke, 246 regress и точные ID, пути, UUID, ручные ссылки, строки карты и число ролей. При построении проверены SHA-256 шести авторских полей всех 356 строк по сохранённому срезу. Для CLIP-INVITE проверены 10 файлов каталога, 40 сочетаний сценарий–браузер и статус `not-run` у каждой продуктовой пары. |

Продуктовый вход SM-0109 использует активную ревизию `363307cce397a7b7` с `verifyClipboard: true`. В своём контексте П3 открывает фактически вставленный адрес и сверяет заголовок группы и отправленное сообщение. Ручные проверки полного текста, адреса, срока, добавочного номера, сохранения и отзыва ссылки привязаны к десяти исходным specs в [scope](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-scope.md). Их файлы и каталог сравнили побайтно с базой через Git. Проверка каталога сверила зарегистрированные SHA-256.

#### Фактические проверки

macOS 15.7.7 arm64, Bun 1.4.4 (38afee6c8), Playwright 1.64.1. Chrome и Edge запущены через реальные каналы `chrome` и `msedge`, Firefox и WebKit через соответствующие движки Playwright. [Версии проверенных T4 бинарников](../../../docs/automation/cross-browser/environments.md#macos-arm64) — Chrome 159.0.8154.34, Edge 158.0.4370.45, Firefox 157.0, WebKit 27.2. Запуски выполнены последовательно с очищенным окружением. В каждой команде ниже использовался префикс `env -i "HOME=$HOME" "PATH=$PATH" "TMPDIR=$TMPDIR" R7_NO_DOTENV=1`. Синтетические страницы открывали перехваченный `https://clipboard.invalid/` в пустых контекстах. Прочий сетевой трафик страницы блокировался.

| Проверка | Команда | Результат |
|---|---|---|
| Первичный новый контракт с исходным helper | `bun --no-env-file test ./automation/checks/cross-browser-fixtures.test.ts --test-name-pattern 'CLIP-INVITE'` | Код 1. Chrome, Edge и Firefox подтвердили stale и fresh за 5,75–6,67 с каждый. WebKit остановился в синтетическом источнике. [Лог](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-red.log) |
| Диагностика источника WebKit | Та же команда с шаблоном `'CLIP-INVITE webkit'` | Декодирование подписи кнопки как Windows-1251. Для чистого RED в контроле добавили HTML declaration UTF-8. [Диагностика](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-webkit-source-encoding.log) |
| RED реального helper | `bun --no-env-file test ./automation/checks/cross-browser-fixtures.test.ts --test-name-pattern 'CLIP-INVITE webkit'` | Код 1, 5,58 с. Кнопка находилась, удалялась и проверялась. Реальный helper завершился на отсутствии русской подписи редактора после 5-секундного ожидания. Тест отклонил эту ошибку вместо того, чтобы принять её как устаревшую ссылку. [Лог](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-webkit-red.log) |
| Точечный GREEN после UTF-8 | Та же команда WebKit | Код 0, 1/1 за 6,12 с. Отказ после настоящей устаревшей вставки и точная вставка после восстановления кнопки. [Лог](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-webkit-after-encoding.log) |
| Старый Bun matcher до удаления | `bun --no-env-file test ./automation/checks/assertion-contracts.test.ts --test-name-pattern 'the invited address must come from the current clipboard copy\|the document name comes from the confirmation description and preserves the formatted date'` | Код 0, 2/2 за 37,23 с. Старый Chromium clipboard занял 36,88 с, DOCX после него — 65,11 мс. В историческом baseline были тайм-аут 60 с, поздняя ошибка Playwright и каскадный отказ DOCX. [Лог повтора](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-legacy-bun.log), [baseline](../../../private/cross-browser/baseline/diagnosis.md) |
| Полный GREEN партии | `bun --no-env-file test ./automation/checks/cross-browser-fixtures.test.ts --test-name-pattern 'CLIP-INVITE'` | Код 0, 4/4, 44 assertions за 27,93 с. Проверки профилей заняли 4,86, 10,86, 6,15 и 5,95 с соответственно. [Лог](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-green.log) |
| Соседние служебные контракты | `bun --no-env-file test ./automation/checks/assertion-contracts.test.ts` | Код 0, 12/12 за 5,51 с. DOCX прошёл за 36,26 мс. [Лог](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-assertion-contracts.log) |
| Clipboard и DOCX в одном процессе | `bun --no-env-file test ./automation/checks/cross-browser-fixtures.test.ts ./automation/checks/assertion-contracts.test.ts --test-name-pattern 'CLIP-INVITE\|the document name comes from the confirmation description and preserves the formatted date'` | Код 0, 5/5 за 28,26 с. DOCX прошёл после всех четырёх clipboard-профилей за 105,53 мс. [Лог](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-clipboard-then-docx.log) |
| Каталог | `bun --no-env-file test ./automation/checks/catalog.test.ts`, тот же каталоговый check с явным путём | Код 0, 5/5. [Лог](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-catalog.log) |
| Типы и lint | `bun --no-env-file run typecheck` и `bun --no-env-file run lint` | Обе команды завершились с кодом 0. [Typecheck](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-typecheck.log), [lint](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-lint.log) |
| Карта и diff | Проверка точного порядка ID, продуктовой команды, UUID, путей и всех относительных ссылок в каждом из 64 разделов. `git diff --check` для двух изменённых путей и `git diff --no-index --check /dev/null <path>` для двух новых. | Карта и 40 статусов совпали с назначением. Git не сообщил об ошибках форматирования. |

#### Точные файлы поставки

- [native-clipboard-editor.ts](../../../tests/web-pc/fixtures/group-invitations/native-clipboard-editor.ts)
- [cross-browser-fixtures.test.ts](../../../automation/checks/cross-browser-fixtures.test.ts)
- [assertion-contracts.test.ts](../../../automation/checks/assertion-contracts.test.ts)
- [adaptation-batches.md](../../../docs/automation/cross-browser/adaptation-batches.md)

#### Оставшаяся приёмка

- Четыре синтетических результата получены на macOS. Linux Docker прошёл инфраструктурный preflight T4 и отдельный синтетический прогон, описанный ниже. Приёмка 40 продуктовых сочетаний ожидает выполнения. Продуктовый запуск требует подтверждения эксклюзивности аккаунтов и источника образа текущей партии. Начать с SM-0109 и RG-0163, затем выполнить всю партию по [карте](../../../docs/automation/cross-browser/adaptation-batches.md#clip-invite), сохраняя попытки и очистку.
- Прогон ограничен перечисленными файлами. Служебный набор целиком в этой партии не запускался. Остальные 63 партии находятся в `not-run`.
- Независимые spec-review и code-review, коммит, запись итоговых ревью и обновление продуктовых статусов выполняет контроллер после получения доказательств.

#### Синтетический повтор в Linux

Проверенный образ T4 `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756` запущен в режиме linux/amd64. Bun 1.4.4, /etc/r7-runner-build-revision содержит `80a20692c7e1ba8824940c42b7bec9e282080dae`. Три файла текущего незакоммиченного diff подключены только для чтения. Эта проверка относится к наложенной редакции CLIP-INVITE. Контейнер работал без сети, без каталогов авторизации, результатов или других приватных mounts. [Лог](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-linux-overlay.log).

```sh
set -o pipefail
docker run --rm --pull never --network none --platform linux/amd64 --init --shm-size 1g \
  --name r7-t5-clip-invite-synthetic --entrypoint /bin/sh --env R7_NO_DOTENV=1 \
  --mount "type=bind,src=$PWD/tests/web-pc/fixtures/group-invitations/native-clipboard-editor.ts,dst=/app/tests/web-pc/fixtures/group-invitations/native-clipboard-editor.ts,readonly" \
  --mount "type=bind,src=$PWD/automation/checks/cross-browser-fixtures.test.ts,dst=/app/automation/checks/cross-browser-fixtures.test.ts,readonly" \
  --mount "type=bind,src=$PWD/automation/checks/assertion-contracts.test.ts,dst=/app/automation/checks/assertion-contracts.test.ts,readonly" \
  sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756 \
  -ec 'printf "%s\n" "Synthetic Linux run with three readonly overlays from the current uncommitted CLIP-INVITE diff" && uname -m && bun --version && cat /etc/r7-runner-build-revision && exec bun --no-env-file test ./automation/checks/cross-browser-fixtures.test.ts ./automation/checks/assertion-contracts.test.ts --test-name-pattern "CLIP-INVITE|the document name comes from the confirmation description and preserves the formatted date"' \
  2>&1 | tee .superpowers/sdd/2026-11-30-r7-cross-browser/task-5-clip-invite-linux-overlay.log
```

Код 0, 5 прошли, 11 отфильтрованы, 0 ошибок, 45 assertions за 43,65 с. Chrome 8,97 с, Edge 9,59 с, Firefox 11,31 с, WebKit 11,94 с. DOCX прошёл после четырёх браузеров за 694,75 мс. Состояние контейнера во время прогона подтвердило `network=none`, `autoRemove=true` и три mount с `writable=false`. Контейнер автоматически удалён после выхода. 40 продуктовых сочетаний остаются `not-run`.

### CLIP-INVITE — независимое ревью соответствия требованиям

**Исходники и синтетический контракт одобрены. Продуктовая приёмка открыта.** В четырёх файлах представленного пакета не обнаружено расхождений со scope первой партии. Проверенный SHA-256 пакета — `798b504ca5e0dd22563b79f043b7d0abad2606158a56c9dde862368efec1a1c5`. Для T5 в целом остаются продуктовые прогоны, отдельное ревью качества кода и последующие партии. Основание — `task-5-brief.md:7–13`, `task-5-clip-invite-scope.md:7–17`.

#### Проверенные требования

- В карте 356 уникальных продуктовых кейсов распределены по 64 партиям. Независимая сверка с `task-5-assignment.json` подтвердила состав и порядок каждой партии, продуктовую команду, путь spec, обе UUID, адрес ручной строки, число аккаунтов и ссылку через номер строки карты критериев. Для 356 строк пересчитаны SHA-256 шести авторских полей локального снимка документа 3288, совпадение 356/356. Для десяти кейсов CLIP-INVITE исходные названия, предусловия, ожидаемые результаты и постусловия совпадают с карточками scope, тексты всех шагов воспроизведения найдены в общих spec. Для десяти файлов проверены обе привязки UUID, путь и фактический SHA-256 по каталогу. Пакет не содержит изменений в зарегистрированных specs, каталоге или матрице. См. `docs/automation/cross-browser/adaptation-batches.md:3–18,83–106`, `task-5-clip-invite-scope.md:19–109`, `docs/automation/cross-browser/criteria-map.md:6–12`.
- Учитывался риск ошибочно привязать SM-0109 к одноимённой неактивной фикстуре. В `tests/web-pc/smoke/SM-0109-third-user-joins-by-link.spec.ts:6,12,20–23` включён `verifyClipboard`, П3 открывает URL и сверяет название группы и отправленное сообщение. В активной редакции `tests/web-pc/fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message.ts:40,81–87` URL в этом режиме возвращает реальный `copyInvitationAddress`. Для RG-0163 исходное сравнение двух полных адресов, фактической вставки во вторую строку и срока в обеих панелях сохранено в `tests/web-pc/regress/RG-0163-membership-panel-copy-same-address.spec.ts:14–32`. Полный текст, номер, сроки и точное равенство URL остальных кейсов остаются в их прежних assertions. Связи с каждым spec перечислены в `docs/automation/cross-browser/adaptation-batches.md:97–106`.
- Для проверки риска ложноположительного отказа потребовалось дочитать тело helper, обрезанное контекстом diff. В `tests/web-pc/fixtures/group-invitations/native-clipboard-editor.ts:19–31,34–52` нативные клавиши копируют проверочную строку и вставляют в редактор. После действия реальное значение должно совпасть с ожидаемым адресом. Изменение ограничено HTML локального редактора, содержащим объявление UTF-8, строки 11–17. Сетевая подмена в новом тесте обслуживает синтетический origin. Продуктовый API для получения результата не используется.
- В `automation/checks/cross-browser-fixtures.test.ts:17–38,43–76` наблюдатель принимает только trusted `insertFromPaste` на textarea. Тест убирает настоящую кнопку из DOM, сверяет число совпадений и вызывает helper через обычный await. Требуются сообщение ошибки сравнения, первая вставка проверочной строки и хотя бы одна следующая вставка того же значения. После возврата той же кнопки тест сверяет результат helper и независимо зарегистрированное значение с видимым адресом. Отдельное действие подтверждает реальную вставку во вторую строку. Старый Bun matcher удалён, соседний DOCX-контракт сохранён, см. `task-5-clip-invite-review.diff:13–29`.
- Первичный RED относится к синтетическому источнику, где WebKit не находил элемент из-за кодировки (`task-5-clip-invite-red.log:10–25`, `task-5-clip-invite-webkit-source-encoding.log:4–17`). После исправления страницы источника отдельный RED обнаружил отсутствие textbox с русской подписью **в действующем helper**. Контракт отверг этот посторонний отказ вместо зачёта отрицательной проверки (`task-5-clip-invite-webkit-red.log:9–22`). После изменения локального редактора WebKit прошёл точечно, затем на macOS прошли Chrome, Edge, Firefox и WebKit, 44 assertions (`task-5-clip-invite-webkit-after-encoding.log:4–10`, `task-5-clip-invite-green.log:4–12`). Windows-1251 напрямую напечатана в логе источника. Для страницы helper причинная связь с декларацией HTML поддержана RED/GREEN, но отдельного измерения её document.characterSet в логе нет.
- Соседний DOCX прошёл после четырёх clipboard-контрактов в одном процессе, весь прежний файл после миграции прошёл 12/12, каталог 5/5 (`task-5-clip-invite-clipboard-then-docx.log:4–16`, `task-5-clip-invite-assertion-contracts.log:15–20`, `task-5-clip-invite-catalog.log:4–13`). Прежний matcher на текущем повторе тоже прошёл, запуск не воспроизвёл исторический каскад (`task-5-clip-invite-legacy-bun.log:4–11`). Для typecheck и lint сохранены команды, коды выхода 0 указаны исполнителем (`task-5-clip-invite-report.md:32`).

#### Границы решения

Независимая выборка в `docs/automation/cross-browser/matrix.csv` содержит ровно десять назначенных ID × четыре конкретных браузера, каждая из 40 пар имеет статус `not-run`. Свежая авторизация, роли и очистка в продуктовой среде для этой редакции пока не подтверждены. Linux Docker проходил preflight T4, журнал синтетического clipboard-контракта этой партии в Linux на момент ревью отсутствует. Для продуктовых запусков ожидаются подтверждение эксклюзивности аккаунтов и образ текущей партии. Очерёдность и команды заданы в `docs/automation/cross-browser/adaptation-batches.md:89–93` и `task-5-clip-invite-report.md:42–46`. Проверки выполнялись по сохранённому ручному снимку, текущее состояние удалённого Juxt не опрашивалось. Браузерные и служебные наборы в рамках ревью повторно не запускались.

#### Дополнение по Linux и окончательный вердикт по исходникам

**Принято.** Открытый на первоначальном ревью вопрос о Linux-контракте закрыт для проверенной конфигурации. Журнал Linux x86_64 с Bun 1.4.4 и базовой ревизией `80a2069` фиксирует четыре успешных clipboard-контракта подряд, затем успешный диагностический DOCX в том же процессе, всего 5/5, 45 assertions за 43,65 с. См. `task-5-clip-invite-linux-overlay.log:1–20`. Сохранённая команда в дополнении к `task-5-clip-invite-report.md` привязывает этот результат к образу T4 `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756` с тремя файлами партии, подключёнными только для чтения, без сети и mounts авторизации. Автоудаление задано командой, фактическое удаление отмечено исполнителем.

Обе последовательные правки `task-5-clip-invite-doc-final.diff` и `task-5-clip-invite-doc-status.diff` затрагивают только карту партий. В её текущих строках 18, 85 и 95 верно указаны среды, исполнение на образе T4 с наложенными файлами, принятое ревью исходников и открытая продуктовая приёмка. Независимое ревью кода одобрено с одним неблокирующим ограничением диагностики последней попытки poll (`task-5-clip-invite-code-review.md`, раздел «Замечания»). Все 40 продуктовых пар сохраняют статус `not-run`. Ссылка на раздел `reviews.md#t5-clip-invite` предусмотрена для сводки контроллера до коммита. При сверке дополнения тесты повторно не запускались.

### T5 CLIP-INVITE — code review

**Вердикт по коду: Approved.** Блокирующих замечаний нет. Проверен пакет `798b504ca5e0dd22563b79f043b7d0abad2606158a56c9dde862368efec1a1c5` между базой `80a2069` и контрольной точкой `07db067`.

#### Проверенные свойства

- `tests/web-pc/fixtures/group-invitations/native-clipboard-editor.ts:8–31` — HTML явно объявляет UTF-8 в дополнение к HTTP-заголовку. Русское доступное имя поля, выбор платформенной клавиши, ожидание изменения значения и закрытие вкладки в `finally` сохранены. Ханк обрывался внутри `withLocalEditor`, поэтому дополнительно прочитан остаток helper и `copyInvitationAddress` (`:19–52`).
- `automation/checks/cross-browser-fixtures.test.ts:17–31,44–64` — настоящая кнопка перенесена в инертный `template`. Синхронно проверяется её отсутствие, callback проходит без попытки кликнуть отсутствующий локатор. Контракт требует ошибку сравнения ожидаемого адреса и отдельное свидетельство native paste: trusted `insertFromPaste` сначала с `TEST_Буфер_…`, затем хотя бы ещё раз с той же строкой. Отказ при открытии редактора или вставке без наблюдаемого stale не удовлетворяет этим проверкам. Проверена обработка исключений в установленном Playwright `node_modules/playwright/lib/matchers/expect.js:13394–13411`, где выброшенная до дедлайна ошибка callback выходит из `expect.poll` без подмены сообщением внешнего сравнения.
- `automation/checks/cross-browser-fixtures.test.ts:66–82` — возвращается тот же DOM-узел кнопки. Клик по восстановленной кнопке даёт точный видимый адрес и в результате общего helper, и в trusted событии вставки. Прямой вызов `withLocalEditor` отдельно подтверждает точное двухстрочное значение. Контекст и браузер закрываются во вложенных `finally`, локальный редактор закрывается внутри helper.
- `automation/checks/cross-browser-fixtures.test.ts:10–16,32–38` — каждый профиль запускается в отдельном пустом контексте. Проверен mapping `automation/runner/browsers.ts:1,17–21,50–56` для риска запуска bundled Chromium вместо Chrome или Edge. `automation/checks/assertion-contracts.test.ts:194` сохраняет соседний DOCX-контракт после переноса прежнего clipboard-теста. Сохранённые логи показывают 4/4 синтетических профиля, 5/5 в одном процессе с DOCX, 12/12 в отдельном файле, 5/5 для каталога и успешные typecheck/lint. Повторных прогонов не было.

#### Замечания

- **Minor, диагностическое ограничение** — `tests/web-pc/fixtures/group-invitations/native-clipboard-editor.ts:46–50`, `automation/checks/cross-browser-fixtures.test.ts:60–64`. Если после успешно наблюдённой stale-вставки очередная попытка зависнет до внешнего дедлайна, Playwright может сформировать ошибку сравнения по последнему завершённому результату (`node_modules/playwright-core/lib/coreBundle.js:4754–4774`). Контракт по-прежнему требует фактическую семантическую ошибку и свежую вставку после восстановления. По этой ошибке нельзя отдельно диагностировать последний незавершённый retry.

#### Границы результата

- `docs/automation/cross-browser/adaptation-batches.md:88–95` — приёмка относится к синтетике macOS. Контракт Linux и все 40 продуктовых сочетаний остаются `not-run`. Зарегистрированные сценарии, каталог и матрица вне проверенного диффа. Соответствие авторским критериям проверено отдельным spec-review.

Minor диагностическое ограничение последнего незавершённого poll retry сохранено для финального whole-branch review. Оно не отменяет подтверждённую stale-вставку и положительный контроль; блокирующих замечаний нет.


## T5 — Native picker: принятые исходники, открытая продуктовая приёмка

Коммит исходников: `c031e109406ddd0673e2587f08d6b1999ef68ae9`.

Партии NATIVE-ATTACH, NATIVE-AVATAR-DIALOG и NATIVE-AVATAR-FILTER проверялись совместно из-за общего механизма запуска и управления системным окном. Это 11 сценариев: SM-0060/61/62/63/64/65/69/70 и RG-0267/0285/0287, всего 44 продуктовые пары. ID, ручные UUID, UUID реестра, авторские шаги и ожидаемые результаты сохранены; SHA-256 изменённых specs пересчитаны в каталоге. Область — 18 файлов из [точного списка](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-native-implementation-scope.md).

На базе `17f679f618eabefc2124ce0e9f350e13f18ff3fc` независимые Astra high приняли окончательный кандидат SHA-256 `29426667c002b32e69fe80ce2d61fd4a25b315a22422a65dbe9eadba306862fc`. После этого контроллер изменил только статусы трёх строк карты и документы приёмки. Исполнитель — `/root/t5_native_implementation`; spec-review — `/root/t5_native_spec_review`; code-review — `/root/t5_native_code_review`. Самопроверка исполнителя не заменяла эти два ревью.

### Что изменилось

- Все 11 сценариев передают канонический профиль текущего проекта. Общий helper запускает его engine/channel/executablePath в отдельной headed-сессии. Сняты прежние blanket skips для других движков; неизвестная возможность остаётся явной ошибкой.
- GTK-контроллер проверяет роль и тип окна, видимость и PID владельца с transient parent. Нажимаются настоящие кнопки Cancel/Open. Калибровка фильтра подтверждает PNG/TXT реальным выбором и доверенным change.
- Наблюдатель связывает открытие с конкретной командой, точным полем и окончательным исходом его click. Соседнее поле, независимый таймер, отменённое стандартное действие и неподтверждённый showPicker не дают успеха. После Cancel требуется единственное доверенное событие точного поля с пустым списком файлов. Перехватываемые методы вызывают исходные реализации; дескрипторы и слушатели восстанавливаются.
- Подготовка ограничена 30 секундами. Закрытие исходной страницы прерывает display, launchServer, connect и выполнение body. Освобождаются собственные Xvfb/DBus/browser и каталог, включая поздно полученный BrowserServer. Тесты проверяют реальные PID и сохранение родительского браузера.

### Проверки и исправления по независимому ревью

| Этап | Наблюдение / результат |
|---|---|
| Исходная партия | Chrome, Edge, Firefox — по 8 synthetic pass. Исторический helper ошибочно принимал отсутствие нажатия Cancel и окно чужого PID; новые контракты это отвергают. |
| Раунд 1 | Spec-review выявило инертную команду и соседний input от document listener. RED воспроизвёл ложный успех; после исправления новый контракт и 4 связанные проверки прошли в каждом из трёх GTK-профилей. |
| Раунд 2 | Code-review воспроизвело таймер на правильном avatar.file и задержанную очистку при закрытии source во время запуска. Пять новых RED; по 6 новых/связанных GREEN в Chrome, Edge, Firefox, ещё 5 Chrome. Startup cleanup принят обоими ревьюерами. |
| Раунд 3 | Spec-review воспроизвело preventDefault на file click с поздним showPicker. Три RED на прежнем коде; по 3 новых и 4 связанных pass в Chrome, Edge, Firefox, ещё 3 Chrome. Cached showPicker не обходит проверку отменённого события. |
| Остальные проверки | Catalog/history — 15 pass; DOM originalAvatar — 4/4; typecheck и lint — exit 0. В раунде 3 lifecycle, originalAvatar, specs и каталог не менялись, их результаты повторно не выдаются за новый прогон. |
| WebKit | Два положительных нативных контракта не прошли (`visible`/`folder`); последний адресный повтор `visible` — 1 fail, exit 1. Это ограничение, а не пропуск или успех. |

Полные команды, выходы и хеши файлов — [отчёт исполнителя](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-native-report.md). Последний раунд воспроизводился из корня checkout:

```sh
D=.superpowers/sdd/2026-11-30-r7-cross-browser
export R7_NO_DOTENV=1
python3 "$D/task-5-native-docker.py" before-fix3 chrome 'a prevented label activation|a canceled button or direct input'
for profile in chrome edge firefox; do
  python3 "$D/task-5-native-docker.py" checks "$profile" 'a prevented label activation|a canceled button or direct input'
  python3 "$D/task-5-native-docker.py" checks "$profile" 'a file action shows|a locator-only command|an independent timer'
done
python3 "$D/task-5-native-docker.py" checks chrome 'a real file Open|an absent trigger|an avatar file filter hides'
python3 "$D/task-5-native-docker.py" checks webkit 'a file action shows'
bun --no-env-file run typecheck
bun --no-env-file run lint
```

Каждая Linux-проба использовала точный образ T4 `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756` с read-only наложением перечисленных в логе исходников, `--network none --pull never`, без private/auth/runs. Встроенная редакция образа — `80a2069`; это доказательство указанного сочетания среды и наложенных исходников, а не свежей чистой сборки партии. Chrome 158.0.8127.88, Edge 158.0.4370.45, Firefox 157.0/r1555, WebKit 27.2/r2370, Playwright 1.64.1. Локальные raw-артефакты и скрипты доступны в SDD workspace; при переносе checkout без них доказательства нужно отдельно передать или отметить unavailable.

Итоговые независимые вердикты: [spec-review раунда 3 — ADDRESSED](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-native-spec-rereview-3.md), [code-review раунда 3 — Approved](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-native-code-rereview-3.md). [Code-review раунда 2](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-native-code-rereview-2.md) содержит отдельное подтверждение очистки процессов. Открытых Important/Critical в партии нет.

**Minor для обязательного итогового ревью ветки:** `R7_NATIVE_PROFILE=all` или CSV в native-picker.test.ts выбирает первый профиль. Все сохранённые команды явно указывают один профиль, поэтому их результаты это не искажает. Исправление или обоснованный итоговый статус должен определить whole-branch reviewer; замечание не отброшено.

### Ограничения и продолжение

Все 44 продуктовые пары остаются `not-run`, матрица не получила новых pass. В Linux WebKit штатный OS chooser не появился даже в отдельном опыте с работающим GTK portal. Требование реального окна сохранено; владелец — QA Runner, условие снятия — положительный native contract для точной среды. На macOS управление её системным диалогом пока не реализовано. Для динамического поля принимается обработчик точной команды/пункта меню; неизвестная делегация или отложенное открытие дают диагностический отказ до подтверждения реального продукта.

Перед продуктовым запуском нужны эксклюзивные П1/П2/П3, preflight и свежий образ нужной редакции. Начать с SM-0069/SM-0064, затем выполнить точные команды трёх партий из [карты](adaptation-batches.md#native-attach). Продуктовый успех, полнота 44 пар и публикация Juxt проверяются отдельно. Коммит этой партии закрывает исходники и синтетические контракты, не всю T5.


## T5 Media: исходники и синтетические контракты

Приняты 9 сценариев RG-0066–0068, RG-0118, RG-0136, RG-0137, RG-0140–0142. Общая worker fixture сохраняет канал и executablePath проекта. Chrome и Edge больше не заменяются bundled Chromium. Firefox использует подтверждённые тестовые устройства; WebKit получает штатные origin permissions. Общий захват требует точные живые треки и освобождает также поздние потоки.

Независимые spec-review (`/root/t5_media_spec_review`, Astra high) и code-review (`/root/t5_media_code_review`, Astra high) приняты. Исполнитель — `/root/t5_media_implementation`, Sol high. Spec-review выявил отсутствие исходного видео у RG-0136 и ложный успех RG-0142 без кнопки реакции; RED воспроизвёл оба случая, исправления приняты после round1. Code-review воспроизвёл отказ обычной macOS suite из-за безусловного Linux-контракта; round2 добавил явное включение. Открытых Critical/Important нет.

Финальный reviewed diff: 21 файл, SHA-256 `70fe75f2ba67a216040c138bcb6e3dc2dd0b18e7349ab6eed924895a657f962c`, BASE `c031e109406ddd0673e2587f08d6b1999ef68ae9`. Материалы в `.superpowers/sdd/2026-11-30-r7-cross-browser/`: `task-5-media-report.md`, `task-5-media-spec-rereview-1.md`, `task-5-media-code-review.md`, `task-5-media-code-rereview-2.md`, полный diff и дельты двух исправлений. Контроллер подтвердил reverse-check и сохранил SHA каждого файла перед обновлением статусов.

В исходном RED Chrome/Edge фактически запускали bundled Chromium. Итоговая команда `sh .superpowers/sdd/2026-11-30-r7-cross-browser/task-5-media-worker-after-fix2.sh green` дала 5 Bun pass, 38 assertions и 20/20 Playwright tests: четыре основных профиля и явно названный Chrome с explicit path. Проверены реальные процессы, три независимых контекста, отказ и восстановление capture, состояния live→ended, поздняя очистка и три состояния той же видеоплитки. Реакции — 13/13 в default контракте и по 5/5 в каждом core профиле; каталог 5/5, typecheck/lint/diff без ошибок. Discovery нашёл 36 продуктовых пар, не запуская их.

Среда: Linux amd64, эмуляция на ARM64 Docker daemon; immutable image `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756`, embedded source `80a20692`, явные readonly overlays. Chrome 158.0.8127.88, Edge 158.0.4370.45, Firefox 157.0, WebKit 27.2. Это синтетика на точно описанной среде, не свежая сборка текущего checkout и не видеосвязь между участниками продукта.

Специализированный контракт включается `R7_TEST_MEDIA_WORKER=1`. На Darwin обычная команда даёт 5 skip и exit0; явное включение — exit1 до запуска браузера. Оба режима независимо перепроверены. Skip не является успешным результатом. Все **36 продуктовых пар not-run**, Juxt не менялся. Нужны эксклюзивные аккаунты и актуальная среда для фактической приёмки. RG-0138/0139 вне этой партии.

Minor для итогового whole-branch review: внешний launcher пока не требует маркер `R7_MEDIA_VIDEO_BASELINE`; фактические финальные логи содержат его во всех пяти профилях. Не считать эту запись молчаливым снятием замечания.

## T5 CLIP-MESSAGE / CLIP-DESCRIPTION

Приняты исходники RG-0193 и RG-0264: семь файлов на BASE `446eab66e104e749bef8c4dc9fa163224f86187f`, reviewed diff SHA-256 `d8c1ed6b9359ab59641e2c3136b41b8d5fd75ae2146410fe5dfd970cfa28bdb8`. ID, ручные редакции и UUID сохранены; в каталоге меняются только два sourceSha256. Исполнитель `/root/t5_clipboard_pair_implementation` — Sol high. Независимые `/root/t5_clipboard_pair_spec_review` и `/root/t5_clipboard_pair_code_review` — Astra high. Открытых Critical/Important нет после трёх раундов.

Исходный RED подтвердил неоднозначный выбор похожих сообщений и неподдерживаемые clipboard grants RG-0264 в Firefox/WebKit. Нативный источник теперь подтверждает контрольную строку обычными клавишами. Продуктовое копирование использует один клик; ограниченный повтор настоящей вставки допускается только при сохранении контрольной строки. Асинхронный переход буфера отдельно воспроизведён в Chrome/Edge. RG-0264 проверяет фактическую вставку 220 U+0410, точное значение и счётчик; отмена paste и латинские A той же длины отклонены.

Spec-review выявил принятие U+00A0 за пустоту и по краям результата. Общий продуктовый путь теперь ждёт строгое сырое равенство до и после вставки. Code-review выявил предположение о вложенном span, отсутствующем в обычном сообщении клиента, затем потерю видимого inline-продолжения. Исправления проверены на структуре архивного клиента 28.11: полный видимый текст тела, отдельные footer/status, один фактический ID строки. Независимый П2 отклоняет лишний текст, метаданные и дубликаты; П1 после перестановки строки копирует нужное сообщение.

Материалы в `.superpowers/sdd/2026-11-30-r7-cross-browser/`: `task-5-clipboard-pair-report.md`, `task-5-clipboard-pair-spec-rereview-3.md`, `task-5-clipboard-pair-code-rereview-3.md`, diff и логи каждого раунда. Итоговый `R7_TEST_CLIPBOARD_PAIR=1 R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-clipboard-pair.test.ts --test-name-pattern '^CLIP-MESSAGE '` дал 12/12 и 324 assertions в четырёх профилях. Неизменённые RG-0264 и транспорт сохраняют SHA и предыдущий четырёхпрофильный GREEN. Соседние контракты 31/31, текущий каталог 5/5, typecheck/lint/diff и discovery завершились с кодом 0. Discovery зарегистрировал восемь пар и четыре setup. Обычная suite показывает 16 skip. Явное включение на macOS и отсутствие Firefox дали диагностический отказ.

Среда — Linux amd64 под эмуляцией ARM64 daemon, Playwright 1.64.1, Bun 1.4.4. Immutable image `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756`, source80a2069 и четыре readonly overlays, сеть отключена. Фактические Chrome158.0.8127.88, Edge158.0.4370.45, Firefox157.0 и WebKit27.2 подтверждены процессами. Частичный прогон с ошибкой TypeScript остановлен и исключён; итоговое доказательство относится к финальным файлам. Контейнеры и процессы завершены.

Все **восемь продуктовых пар not-run**. Для приёмки нужны эксклюзивные аккаунты и актуальная среда. Juxt не менялся. Minor для итогового ревью: имя pasteGroupDescription не отражает фиксированное ограничение 220; текущие вызовы корректны. Пункт сохранён в SDD final-review-queue.md.

## T5 Office Clipboard

Исходники RG-0241, RG-0242 и RG-0292 приняты двумя независимыми ревьюерами Astra high после одного исправления исполнителем Sol high. База `529e7bf`; полный дифф четырёх файлов SHA-256 `3081b599911e51270ddac405b49d50ba42ee8fa42c87a409053042c4123f9613`, правка двух файлов `5b7174e0dab8a7046cc7f6b9fd1409dce3f68aa7b1c61d96eba22ae4172235e3`. ID, UUID и зарегистрированные specs сохранены.

Word и Slides используют нативное копирование из выбранной cross-origin рамки и одну вставку в пустое локальное поле. Перед копированием отдельная вставка подтверждает уникальную контрольную строку. Пустой результат и прежняя строка дают немедленный отказ. Word сохраняет точное имя, полотно и сравнение целого абзаца. Slides восстанавливает исходный активный элемент; фактический clipboard сверяется с единственным title/center-title placeholder. Локальная вкладка закрывается, handle освобождается, фокус возвращается в редактор.

Исходный RED дал 4 pass и 8 fail: Chrome/Edge блокировали Clipboard API политикой cross-origin рамки, Firefox/WebKit отвергали неподдерживаемые разрешения. Первый GREEN дал 12/12, но spec-review потребовал убрать необоснованные повторные физические вставки. Дополнительный RED показал восемь вставок вместо двух. Итоговый GREEN дал **12/12, 456 assertions**: 36 серий в четырёх профилях, каждая с доверенными copy/paste/copy/paste; восемь отключённых copy сохранили sentinel и завершились отказом. Отдельно проверены неверное имя с PNG, подстрока вместо абзаца, неверный SDK title при настоящем body copy и восстановление в двух контекстах.

Команды и полные логи: `.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-office-clipboard-report.md`, `task-5-office-clipboard-fix1-report.md` и `task-5-office-clipboard-fix1-run.sh`. Итоговые gates — `task-5-office-clipboard-spec-rereview-1.md` и `task-5-office-clipboard-code-review.md`. Фокусный запуск: `R7_TEST_OFFICE_CLIPBOARD=1 bun --no-env-file test ./automation/checks/cross-browser-office-clipboard.test.ts --test-name-pattern '^OFFICE-(WORD-VIEW|SLIDE) '`. Изолированный Linux amd64, сеть отключена, четыре readonly overlays на image `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756`, source80a2069; Bun 1.4.4, Playwright 1.64.1. Фактические Chrome158.0.8127.88, Edge158.0.4370.45, Firefox157.0 и WebKit27.2 подтверждены процессами; все завершились.

Прежние clipboard-контракты прошли 16/16, 392 assertions на расширенном `withCopiedText`; его тело не менялось в исправлении Office. Каталог 5/5, диагностика PNG 1/1, typecheck/lint/diff и discovery завершились с кодом 0. Discovery зарегистрировал 12 пар и четыре setup. Default — 12 skip, явный macOS opt-in и отсутствующий Firefox дали отказ. ESLint не имеет конфигурации для `automation/checks`; этот файл проверен TypeScript, отдельная команда ESLint честно сохранена с предупреждением об исключении.

Все **12 продуктовых пар not-run**. Реальные сохранение/повторное открытие, SDK, выделение при переключении вкладок, права и очистка требуют эксклюзивных аккаунтов и актуального образа. Juxt не менялся. Minor для итогового whole-branch review: ветка отказа при пустом payload реализована, но текущие отрицательные пробы сохраняют непустой sentinel; отдельная пустая вставка не проверена. Замечание сохранено в SDD final-review-queue.md.

Перед коммитом проверка staged diff обнаружила лишнюю пустую строку в конце нового check. Исполнитель удалил ровно один LF; остальные байты всех четырёх файлов совпали с принятой редакцией. Итоговый diff `a2598777d1540cf095a12e0c9307275b84b4ac77bd6b08a686139aae2a947af9`, механическая правка `be84d0b213e20ee04f0b718e08b3490c7cd82e12171356378b5a78dc13805ab0`. Полный patch прошёл whitespace/reverse checks; браузерные тесты для этой правки не повторялись. Отдельная проверка этой правки — `task-5-office-clipboard-code-rereview-2.md`.

## T5 DOM-MESSAGE-REACTION

SM-0119, RG-0190, RG-0191 и RG-0192: изменён только `automation/checks/assertion-contracts.test.ts`. Fixtures, продуктовые specs, их SHA и связи каталога сохранены. База `c5297e7`, итоговый diff после двух исправлений `cffce017812d7c631664d04ca49e1d79abd6013408f65fac6bdaf6f4ddd59a46`, файл SHA-256 `e4e41d0bd71a7e67db5e8ec154ac68cbd43f5f68082e0e37a5669d4c1ff7a1ce`. Отдельные независимые spec-review и code-review приняты, открытых замечаний нет. Исполнитель — Sol high, два ревьюера — Astra high.

Проверены одноимённая внешняя палитра, отсутствующий и инертный Expander, выбор 🔥 доверенным кликом, исходные и конечные счётчики у двух независимых ролей, исчезновение прежней 👍. Для RG-0192 проверены закрытие меню без Escape, исчезнувшая точная опция при рабочей соседней настройке, форма, закрытая без сохранения, и действительное сохранение с исчезновением новых реакций у П2 при прежней 🔥 ×2. Spec-review обнаружил, что в первой редакции опцию удаляли уже после открытия. Исправление сохраняет начальное положительное наблюдение и заново открывает разрешения через реальный `groupPermissions`, пока опция отсутствует; затем подтверждает отказ `setOption`, восстановление и обе ветки сохранения.

Первый полный прогон исправленной синтетической модели дал 5/5 в каждом из Chrome, Edge, Firefox и WebKit — 20 контрактов. После каждого из двух исправлений прицельно повторён RG-0192: 1/1 в каждом профиле. Остальные контракты и их вспомогательный код побайтово прежние. Полный файл в Chrome дал 16/16; точный смежный контракт закрытия — 1/1 в явно обозначенном bundled Chromium. Отдельная read-only мутация `overlay.locator` → `page.locator` для палитры дала ожидаемый отказ на чужом видимом списке. Продуктовые helpers на исходной редакции проходят эти контракты, поэтому их поведение не менялось.

Code-review выявил, что общие признаки портала могли пройти при открытии соседнего сообщения. Второе исправление сверяет `data-message`, полученный обработчиком доверенного правого клика, после открытий целевого меню. В каждом профильном прогоне соседнее открытие сначала проходит три прежних условия, затем отклоняется проверкой сообщения. После закрытия соседнего меню открывается нужное, подтверждаются идентичность, оставшиеся команды, отсутствие палитры и прежняя 🔥 ×2. Исправление открытия разрешений при отсутствующей опции сохранено. Полный code-review — `task-5-message-reaction-code-review.md`, прицельная повторная проверка — `task-5-message-reaction-code-rereview-2.md`.

Материалы в `.superpowers/sdd/2026-11-30-r7-cross-browser/`: `task-5-message-reaction-report.md`, воспроизводимые команды `task-5-message-reaction-contracts.sh`, полный diff и fix-only diff, `task-5-message-reaction-spec-rereview-1.md`. Фильтр `^(DOM-MESSAGE-REACTION |a reaction palette elsewhere|the same message palette)` с отдельным `R7_ASSERTION_BROWSER` выполнялся через `bun --no-env-file test ./automation/checks/assertion-contracts.test.ts`. Среда — Linux amd64 под эмуляцией, Bun 1.4.4, Playwright 1.64.1, image c3f9691c/source80a2069, сеть отключена, только два readonly source overlays. Chrome158.0.8127.88/Edge158.0.4370.45 и executable Firefox1555/WebKit2370 подтверждены запуском; версии последних 157.0/27.2 сопоставлены по манифесту Playwright.

Первые проверки RG-0190 с локальным пределом 1500 мс останавливались на правом клике до поиска Expander. Отдельные пробы с исправленным управлением меню сохранили отказ при 1500 мс и дали pass при 3500 мс. Новый предел относится только к синтетической странице; продуктовые ожидания не менялись. Первые логи и исправленные TypeScript-аннотации сохранены. Каталог 5/5, typecheck/lint/diff и нативный discovery 16 product + 4 setup завершились с кодом 0; ESLint не распространяется на `automation/checks`, этот файл проверен TypeScript. Контексты, процессы и контейнеры завершены.

Первый discovery по `./run-tests --list` использовал Compose и подключил private/auth и private/runs вопреки ограничению партии. В журнале только список регистраций; setup, продуктовых тестов или использования приватных данных не наблюдалось. Контейнер удалён. Повтор `./run-tests --runtime native --list` дал тот же состав без mounts. Этот факт не смешивается с изоляцией синтетических прогонов. Все **16 продуктовых пар not-run**; аккаунты, серверная доставка, сохранение разрешений и очистка на продукте ещё не проверены. Juxt не менялся.

## T6 Yandex gate

Implementation: gpt-6.2-sol high; independent spec-review and code-review: two gpt-6.2-astra high agents. BASE ad2ed86d335fc9b05cad00348b0542ea8a828feb. Final 18-path patch SHA-256 25f67c9077e8f2a8b1628f22728b801ed155aca9fc85dd610c5c6425847b1b36. Source accepted after two fix rounds; no open Critical/Important. Product spike remains blocked, compatibility catalog remains [], no product or Juxt writes.

### T6. Проверка второго исправления по спецификации

**PASS для исходников T6.** Поправка после [первой повторной проверки](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-spec-rereview-1.md) устраняет выдачу привязки после принудительного завершения Яндекса и зависимость основных браузеров от синтаксиса каталога совместимости. Блокирующих замечаний по четырём изменённым файлам нет.

База `ad2ed86d335fc9b05cad00348b0542ea8a828feb`. У [полного патча](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-fix-2-full.patch) 18 путей, 101 345 байт, SHA-256 `25f67c9077e8f2a8b1628f22728b801ed155aca9fc85dd610c5c6425847b1b36`. У [исправления относительно 55d8f595](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-fix-2.patch) 4 пути, 16 038 байт, SHA-256 `5057e308a235c871b53efee4d6cbbb215e9358bc2edaaba0d0e76b0c47e30bff`. Независимо сверены размеры, число путей, обе суммы и `git apply --reverse --check` обоих патчей.

- В `automation/runner/browser-environment.ts:140–177` штатный адаптер запоминает результат закрытия. Отказ или таймаут вызывает один ожидаемый `kill()`. У Яндекса успешная принудительная остановка завершает проверку со статусом blocked. Ошибка самого `kill()` также прерывает выдачу привязки. В строках 229–235 callback расположен после успешного возврата из закрытия и повторной проверки сигнала. Для основных браузеров сохранено прежнее поведение после успешной принудительной остановки.
- В `automation/runner/run.ts:28–35,319–331` Runner читает каталог только при обычном допуске выбранного и идентифицированного Яндекса с привязкой. Ошибка чтения или JSON-синтаксиса даёт пустой список, и блокировка применяется к парам Яндекса. Основные профили, discovery и диагностика больше не загружают этот JSON при импорте модуля Runner. В эксперименте сохраняются требования к идентичности и привязке.
- Действительная запись входит в тот же `parseYandexCompatibility(unknown)`, а затем в прежнюю проверку пяти полей и свидетельств. Приёмка TS2345 сохраняется. Компиляторный тест явно включает подставленный непустой JSON, а отдельный тест `the regular exact match retains its Yandex binding` подтверждает штатный допуск в Runner по такой записи в синтетическом каталоге. Поставляемый каталог на диске содержит `5b 5d 0a`, то есть `[]` и перевод строки.

Прочитаны изменённые тесты и фикстура, а также [RED](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-fix-2-red.log), [GREEN](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-fix-2-green.log) и [typecheck](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-fix-2-typecheck.log). RED воспроизвёл три сбоя на предыдущем снимке. GREEN содержит 34 прошедших теста, 0 ошибок, 296 утверждений. Фикстура использует штатный адаптер с подставным Playwright BrowserServer. Проверены отказ и таймаут закрытия Яндекса, прежнее поведение Chrome, запуск смешанного плана и отдельная диагностика Chrome с повреждёнными байтами каталога. Полные наборы в повторном ревью не запускались.

Продуктовое исследование остаётся blocked. Совместимость не установлена, все продуктовые пары not-run, эксклюзивность аккаунтов не подтверждена. Доказательства процессов продуктовых попыток остаются в T7.

### T6. Повторное ревью кода после второго исправления

**Вердикт — PASS.** Два замечания Important из первоначального ревью закрыты. В четырёх изменённых файлах новых Critical или Important не обнаружено. [Первоначальное ревью](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-code-review.md)

Проверена база `ad2ed86d335fc9b05cad00348b0542ea8a828feb`. У исправления четыре пути, 16 038 байт, SHA-256 `5057e308a235c871b53efee4d6cbbb215e9358bc2edaaba0d0e76b0c47e30bff`. У полного патча 18 путей, 101 345 байт, SHA-256 `25f67c9077e8f2a8b1628f22728b801ed155aca9fc85dd610c5c6425847b1b36`. Размеры и хэши сверены, обе команды `git apply --reverse --check` прошли. [Исправление](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-fix-2.patch) · [Полный патч](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-fix-2-full.patch)

1. **Ошибка закрытия BrowserServer — ADDRESSED.** В `automation/runner/browser-environment.ts:140` функция `stopServer` возвращает признак штатного закрытия. При отказе или таймауте адаптер ожидает один `kill()`. Обработчик сигнала и финальная уборка используют один Promise. В строке 175 результат принудительной уборки вызывает ошибку для Яндекса до callback в строке 234. Проверка прошла через настоящий адаптер с подставным Playwright BrowserServer. Для Яндекса проверены отказ и четырёхсекундный таймаут. В обоих случаях наблюдались `blocked`, один `kill` и ноль callback. Для Chrome после отказа закрытия и успешной уборки сохранился `available`.
2. **Повреждённый JSON блокировал Chrome — ADDRESSED.** В `automation/runner/run.ts:28` чтение и разбор каталога выполняются внутри обработки ошибок. Единственный вызов в строке 325 находится в ветке допуска обычного продуктового Яндекса после проверки идентичности и привязки. С байтами `[{"status":` диагностика только Chrome вернула 0. В смешанной операции синтетический Chrome прошёл, а setup и продукт Яндекса записаны как `blocked` с нулём попыток. Поставляемый каталог на диске содержит `5b 5d 0a`.

В этом ревью независимо повторены только три изменённые регрессии. Получено **3 pass, 0 fail, 11 утверждений**. В журналах исполнителя зафиксированы исходные 3 fail и последующие 34 pass с 296 утверждениями по двум наборам. [RED](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-fix-2-red.log) · [GREEN](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-fix-2-green.log)

Продуктовое исследование остаётся blocked. Наблюдение фактического процесса повторной продуктовой попытки остаётся в T7 согласно Minor первоначального ревью.

Full implementation commands and RED/GREEN are in `.superpowers/sdd/2026-11-30-r7-cross-browser/task-6-report.md`. Initial RED 2 pass / 14 fail; initial GREEN 18/18; neighbors 66 pass + 5 Media skip. Fix1 GREEN 20/20, final T6+environment 34/34, typecheck 0. Native Yandex list registered setup/product without launch; invalid executable check-env blocked. Native UA preserved for all six profiles, verified canonical executable propagated to setup/product/account/expiry/native-picker, experimental result rejected before publication/token load. Exact OS/OS-version/arch/browser-version/Playwright-version gate stays fail-closed.

Deferred Minor: synthetic retry fixture proves phase argument binding/result preservation, not the actual second worker process. T7 must provide that separate evidence; final whole-branch review must reconcile it. See final-review-queue.md.

## T7A1: attempt process evidence

Implementation: Sol high. Independent spec and code reviewers: two fresh Astra high agents. BASE06fffff0e3dfc23f76abc45f3764c8cc86acaba6; accepted12-path full3177c087cdd23b5f3ec102a904fb427da6d0a991f17bb0b7c74bee3aff4a163f. Four Important fixed in one round; remaining Minor is directed OS helper timeout coverage. No product or Juxt acceptance.

### T7A1. Повторное независимое ревью спецификации, раунд 1

**Вердикт — APPROVED для A1 на патче `3177c087cdd23b5f3ec102a904fb427da6d0a991f17bb0b7c74bee3aff4a163f`.** Оба существенных замечания исходного ревью закрыты. В изменениях этого раунда новых существенных расхождений с согласованной спецификацией A1 не обнаружено.

| Замечание | Статус | Доказательство |
| --- | --- | --- |
| Образ WebKit и обязательная сборка | **ADDRESSED** | Worker и collector используют общий контракт для сочетания браузера, роли, ОС и архитектуры. Для WebKit проверяются точные образ, сборка, версия адаптера и её происхождение. Контрольный процесс прошёл. По отдельности и вместе посторонний образ и отсутствующая сборка дали `annotation-invalid`. См. `automation/runner/browser-evidence.ts:66–68,83–90`, `automation/runner/browser-environment.ts:218–231`, `automation/runner/phase-attempt-evidence.ts:100–104`. |
| Небезопасные значения в фазовом JSON | **ADDRESSED** | Worker timestamp проходит проверку синтаксиса и точного UTC round-trip. Старая дата с синтетическим абсолютным путём дала `observedAt=null`, маркер исчез. Положительная Linux fixture сохранила `osImage=rosetta` и `guest-main-unverified`, а абсолютное значение переводчика дало `annotation-invalid`. В обеих секциях JSON служебная аннотация удалена. См. `automation/runner/phase-attempt-evidence.ts:63–67,78–92,119–128,142`, `automation/runner/browser-process-image.ts:110`. |

Проверены все 12 хешей текущих файлов по ведомости и обратная применимость обоих патчей на базе `06fffff0e3dfc23f76abc45f3764c8cc86acaba6`. Полный патч содержит 66 074 байта, дельта из 7 путей — 44 621 байт, её SHA-256 — `540df4ecfa2bc3c6e17b244947ba6836284c60aac11dbe6f83995877d5449057`. Проверка дельты охватила также соответствие нового ограничения testId формату установленного Playwright 1.64.1, разрешение registry root до перехода по ссылкам и повторную сверку того же живого процесса после чтения метаданных бренда.

**Независимый запуск.** Семь локальных примеров вызвали реальный collector, воспроизвели исходные замечания и проверили положительные контроли. Во всех примерах результат попытки сохранил заданный `failed`. На macOS команда `R7_NO_DOTENV=1 R7_TEST_PHASE_PROCESSES=webkit bun --no-env-file test ./automation/checks/cross-browser-attempt-evidence.test.ts` вернула exit 0, 5 pass, 2 opt-in skip и 111 assertions. Штатный CLI подтвердил процесс WebKit для setup и обеих попыток продукта на синтетической странице. Отдельная проверка Linux GTK и macOS Firefox cache в этом запуске были выключены.

По сохранённым логам раунда сверены расширенный macOS прогон (6 pass, 173 assertions), Linux c3 с headed WebKit (6 pass, 149 assertions), смежные Runner/среда/T6 (38 pass, 590 assertions) и typecheck. Под Rosetta гостевой основной образ остаётся неподтверждённым. Управляемый таймаут OS helper остаётся в очереди финального ревью. Пакет A1 сохраняет source и confirmed revision неизвестными. Уточнение о повторной проверке применимости версии Яндекса относится к B/C. Продуктовая матрица и публикация в Juxt в эту приёмку не входили.

### T7A1. Повторное ревью кода, раунд 1

**Вердикт — принять исправления A1.** Все четыре Important из [первого ревью](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a1-code-review.md) закрыты. В изменениях этого раунда новых Critical или Important не выявлено.

Проверены SHA-256 [полного патча](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a1-fix1-full.patch) `3177c087cdd23b5f3ec102a904fb427da6d0a991f17bb0b7c74bee3aff4a163f` и [исправлений](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a1-fix1-only.patch) `540df4ecfa2bc3c6e17b244947ba6836284c60aac11dbe6f83995877d5449057`. Все 12 файлов рабочего дерева соответствуют [манифесту](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a1-fix1-sha256.txt).

| Замечание | Статус | Основание |
| --- | --- | --- |
| 1. Принадлежность управляемому кэшу | ADDRESSED | `browser-environment.ts:177–195` определяет ожидаемую ревизию из регистрационного пути, разрешает ссылку на корень кэша и проверяет точные канонические пути сборки, образа и WebKit launcher. На реальном Firefox повторно прошли положительный тест ссылки на весь кэш и отрицательный тест перенаправления отдельной ревизии наружу. Файловый тест подтверждает отказ при ссылке на другую числовую ревизию. |
| 2. Противоречивый verified | ADDRESSED | Worker и collector используют `browser-evidence.ts:50–90` для точного сопоставления образа, build, источника версии, роли, ОС и архитектуры. Проверены отказ при чужой или отсутствующей сборке WebKit, постороннем образе и конфликте версий, а также при Linux-источнике версии у Chrome на Darwin. Подтверждённая попытка Яндекса сохраняет отдельные номера пакета и движка. |
| 3. Сырые строки в фазовом JSON | ADDRESSED | `phase-attempt-evidence.ts:63–68,119–132` допускает канонический UTC ISO до миллисекунд и точную форму testId версии 1.64.1. Некорректный ID удаляется и из вложенного отчёта. Прежний RFC timestamp с текстом пути отклоняется. Проверка сохранённого фазового JSON включает оба маркера и исходные статусы. Системный путь переводчика остаётся внутри OS helper, фазовый факт получает значение `rosetta`. |
| 4. Гонка чтения версии пакета | ADDRESSED | `browser-process-image.ts:128–137` повторяет OS-наблюдение после получения метаданных и сверяет PID, PPid, birth и image полученного процесса. Для всех трёх branded-профилей metadata читается на этом участке. `browser-environment.ts:222–231` затем повторно проверяет живой ChildProcess до выдачи verified. Детерминированные проверки сохраняют подтверждение для неизменного процесса и отзывают его при исчезновении, замене с тем же PID или смене образа. |

Независимый направленный прогон на macOS, включая Firefox и регрессии четырёх замечаний, дал **5 pass, 2 opt-in skip, 92 assertions**, exit 0.

```sh
R7_NO_DOTENV=1 R7_TEST_PHASE_CACHE=1 bun --no-env-file test ./automation/checks/cross-browser-attempt-evidence.test.ts
```

Вывод центрального Runner по фазовым файлам и результаты Linux/Rosetta сверены по [отчёту раунда](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a1-report.md). Положительный образ на нативном Linux остаётся непроверенным. Направленный реальный таймаут OS helper остаётся отдельным Minor финальной очереди.

Full commands and preserved initial failures: `.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a1-report.md`. Original five-profile macOS test observed 15 actual processes for setup/retry; Linux c3 core and extra Chromium/WebKit headed contexts retain guest-main-unverified. Exact original neighbors79 pass/5 Media opt-in skip; changed areas rechecked in fix1 as38 pass. Source bytes/revision remain unknown; phase facts are not consumed by the unchanged unversioned result/publisher until later T7 batches.

The first synthetic GTK container omitted init and failed Xvfb teardown; repeat with production-like --init passed, cleanup code unchanged. The separate offline auxv probe bound a live Chrome PID to Rosetta ELF PHDR/ENTRY, not guest Chrome. No maps fallback is accepted. Native Linux without Rosetta remains unverified. See task-7a1-rosetta-probe-report.md and final-review-queue.md.

T7A2 feasibility only: actual Bun1.4.4/Playwright1.64.1 worker onLoad supports lossless UTF-8 string with exact byte roundtrip, including BOM/CRLF/Unicode, A loaded while disk B and new retry worker B. Raw Buffer failed BOM parsing; nohook control produced no source witness. Production source observation and complete code revision proof are not implemented by this A1 commit. See task-7a2-loader-probe-report.md. Actual Yandex version must be rechecked against the compatible tuple in B/C before applicability; identity alone is not compatibility.

## T7A2: phase boundaries with explicit loaded-source blocker

Original full patch58cbbd09 was rejected by both independent reviewers for one overlapping Important: stock reload executes new bytes while the Bun hook returned captured old bytes. The unsafe provider was removed in fix1. The accepted scope records unknown rather than claiming executed source. Source/revision proof and full T7A acceptance remain open. No product, authentication or Juxt operations occurred.

# T7A2 — повторное ревью спецификации, fix1

**Вердикт — APPROVED в объёме уточнения fix1.** Предыдущее Important закрыто. Новых замечаний по изменённому поведению нет. Подтверждение фактически исполненных байтов и всей редакции остаётся открытой частью T7A.

Сверены HEAD `96ecf4cda00846369c2a2db86ec0c82abf5015a6`, SHA полного патча `9b3f4f17f16db91a618327c3d5e5ee8a962a379cfa7354baa1fdb1f0c6af1a7f`, SHA исправления `22801ac570e60de2aa7531ea99c1dd7575e6a360fbe5e7a6ba57619a2816dcdc` и SHA всех восьми файлов по финальному манифесту.

- В итоговом Runner отсутствуют регистрация Bun plugin, source env и выдача ранее сохранённых байтов транспайлеру. `attempt-browser-evidence.ts` идентичен принятому A1. `run.ts:280–286` сохраняет старую среду фактического CLI и снимает дисковые границы снаружи worker. Старый env наблюдателя не меняет загрузку. Три регрессии в `cross-browser-attempt-source.test.ts:245` действительно удаляют запись cache через fixture `loaded.pw.ts:31` и повторно загружают файл. Для require, import и import с query сравниваются изменённый текст, поздний невалидный UTF-8 и ошибка исчезнувшего файла. До исправления регрессии показали три падения. После него сравнения на macOS и в Linux-контейнере прошли.
- `attempt-source-evidence.ts:61–71` допускает только unknown. Согласованная запись каталога даёт expectedSha256, обнаруженное расхождение границы диска даёт source-drift, при штатной загрузке сохраняется source-loader-unavailable. При недоступной привязке пары результату присваивается source-unobserved. Путь записи observedSha256 отсутствует. Коллектор в `phase-attempt-evidence.ts:132–149` сохраняет A1-корреляцию и процесс независимо от применимости источника. Нативный HEAD или Docker marker остаются кандидатами с confirmed=null.
- Проверены существующие логи fix1. Совместный native source/Runner с Chrome дал 16 pass, 1 Docker-only skip, 548 проверок. Ограниченный Docker-прогон дал 4 pass, 107 проверок, включая Chromium с guest-main-unverified. На точных финальных файлах typecheck завершился с кодом 0, целевой тест коллектора прошёл 23 проверки. Предшествующее изменение между общими прогонами и финальным патчем касается стираемой аннотации TypeScript в mock. Успешные наборы при ревью не перезапускались. Причина прежнего единичного Docker exit 137 до fix1 остаётся неизвестной.

# T7A2 · Повторное ревью кода, исправление 1

**Important о повторной загрузке — ADDRESSED.** Загрузкой и повторной транспиляцией сценария снова управляет штатный Bun. Изменений исхода сценария или новых дефектов в границах исправления не обнаружено.

| Проверенный объект | Идентификатор |
| --- | --- |
| База A1 | `96ecf4cda00846369c2a2db86ec0c82abf5015a6` |
| Снимок исходного замечания, SHA-256 | `58cbbd094b22e4200b5684f9ccbbe64ffea0309941f43ee26cafbe11ef93974a` |
| Исправление к этому снимку, SHA-256 | `22801ac570e60de2aa7531ea99c1dd7575e6a360fbe5e7a6ba57619a2816dcdc` |
| Полный патч относительно A1, SHA-256 | `9b3f4f17f16db91a618327c3d5e5ee8a962a379cfa7354baa1fdb1f0c6af1a7f` |
| Манифест исправления, SHA-256 | `3b60f31440b7485e01e206af8f1aa88b912f417ffc13c107821d4facaf560a93` |

Независимо пересчитаны хэши обоих исправленных патчей и восьми конечных файлов. Содержимое worker observer `attempt-browser-evidence.ts` побайтно совпадает с A1. В production Runner удалены регистрация Bun plugin, source env, принудительное управление transpiler cache и чтение worker digest. Collector использует прежнюю проверку идентичности процесса. Source всегда получает unknown, может сохранить SHA из канонической записи каталога и отметить установленное расхождение границ диска. Поля observedSha256 в этом пути нет.

Постоянная регрессия в реальном worker меняет байты или удаляет файл, очищает собственную запись кэша и повторно запускает require, URL import и URL import с query. Она проверяет значение B, кодовую точку 128 для позднего байта 0x80, идентичность модуля для состоявшихся загрузок и совпадение штатной ошибки отсутствующего файла. До исправления три маршрута воспроизводили прежний дефект. После исправления все девять сочетаний прошли в native и в Docker. [RED](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a2-fix1-red.log), [native, 3 теста и 99 проверок](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a2-fix1-reload-green.log), [Docker, 4 теста и 107 проверок с Chromium](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a2-fix1-docker.log)

Проверены сохранённые результаты native с Runner и реальным Chrome — 16 pass, 1 Docker-only skip, 548 проверок. После единственного последующего изменения, стираемой аннотации TypeScript в mock, typecheck вернул 0 и контроль коллектора прошёл 23 проверки. В этом повторном ревью успешные наборы повторно не запускались. Исправление рассматривалось по уточнённой границе контроллера. Положительные доказательства байтов исполненного сценария и всей редакции остаются открытыми задачами T7A. Исходная причина единичного Docker exit 137 до исправления остаётся неизвестной. [Общий native](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a2-fix1-native-green.log), [typecheck](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a2-fix1-typecheck-final.log), [коллектор](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7a2-fix1-typed-collector.log)


## T7B: self-contained v2 results and historical publication boundary

Both independent reviews initially required fixes for eight unique findings: nested v2 accepted as legacy, actual CLI token access after rejection, inconsistent campaign wave selection, duplicate attempt keys across diagnostics, contradictory runtime/revision, wrong-phase planned result, mixed retry scope, and outside-plan filename secret disclosure. Fix1 closed all eight; both reviewers found one new early CLI redaction regression. Fix2 closed it without accessing the token provider or private file.

Exact fix1 checks: target25/535, service128/1546, neighbors77/483 and typecheck0. Final two-path fix2: actual CLI4/30, campaign/redaction/safe-export98/827, typecheck0. No product, authentication, Juxt writes or source proof is claimed. V2 publication remains gated until C1 and campaign until C2; historical raw bytes, digest and receipts remain preserved. Full commands, failures and per-file manifests are in SDD task-7b-report.md.

# T7B. Независимое повторное spec-review fix2

**Вердикт — ACCEPTED.** Замечание P1 по раскрытию значения `JUXT_TOKEN_CODEX` в раннем stderr закрыто (ADDRESSED). Проверка изменённых обработчиков и точек их вызова не выявила новых нарушений спецификации. Восемь исходных замечаний двух независимых ревью были закрыты в fix1. [Предыдущее spec-review](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-spec-rereview-1.md) · [Отчёт разработчика](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-report.md).

Проверены байты двух патчей и SHA-256 всех 15 рабочих файлов по манифестам разработчика и контроллера. База Git — `31339928a9f3c62fb4b2627e96388a2a3c6a0381`. База раунда — полный fix1 `51c0442b61ba7bc4834303986dbf217090e0897ad103d4bfac69725908a72734`.

| Пакет | Пути | Байты | SHA-256 |
| --- | ---: | ---: | --- |
| [Только fix2](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-only.diff) | 2 | 6684 | `0ab229d480e49a2a9f4032a12ae49bd246a816c55df8589a65e1f4119aa32930` |
| [Полный T7B](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-full.diff) | 15 | 211526 | `04018f50899bfb316974411a076333eca5b55286d8e10f57a899aa5b0d7ce97d` |

В `automation/campaign/cli.ts` оба обработчика вызывают общий `safeErrorMessage`. Структурный redactor получает известные в памяти значения обоих имён переменной, а внутренний обработчик также получает токен, ранее загруженный после допуска. Форматтер применяет общую очистку Runner. В его пути отсутствуют вызовы accessor и открытие приватного env-файла.

Независимо выполнены три запуска штатного `automation/campaign/cli.ts` через Bun, с временными ROOT и HOME, изолированным окружением и синтетическими маркерами. Исходная проверка fix1 воспроизведена с тем же непрозрачным значением. Во всех трёх случаях код процесса 1, нужная часть ошибки сохранена, значение в stderr отсутствует.

| Вход | Сохранённая диагностика |
| --- | --- |
| Отсутствующий файл с синтетическим значением JUXT_TOKEN_CODEX в пути | ENOENT |
| Тот же путь для JUXT_TOKEN | ENOENT |
| Неизвестный флаг с синтетическим маркером формата sk-proj | Unknown option |

В направленных тестах самого CLI preload отдельно регистрирует запрещённые вызовы accessor, поиск и чтение `.env.juxt`. Проверки ожидают отсутствие всех трёх обращений также на раннем отказе v2. Сравнение логов до и после fix2 показывает 2 pass / 2 fail → 4 pass / 30 assertions. Связанный набор кампании и редактирования дал 98 pass / 827 assertions, в отчёте typecheck указан exit 0. [RED](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-cli-red.log) · [CLI GREEN](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-focused-exact.log) · [Campaign и redaction](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-campaign-exact.log) · [Typecheck](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-typecheck-exact.log).

Вердикт относится к замороженному T7B. Положительное свидетельство фактически загруженных байтов и подтверждённой редакции, writer v2, live replay и продуктовая матрица остаются за границей этого ревью. Реальные учётные данные, сервисы и продуктовые сценарии в проверках не использовались.

# T7B — независимое повторное code review, раунд 2

**Вердикт — APPROVED.** Замечание High из [первого повторного ревью](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-code-rereview-1.md) — **ADDRESSED**. Ранний отказ campaign CLI скрывает оба ранее воспроизведённых маркера и сохраняет диагностическое сообщение. Новых дефектов в двух изменённых файлах в рамках fix2 не обнаружено.

Git-база `31339928a9f3c62fb4b2627e96388a2a3c6a0381`. База раунда — полный fix1, SHA-256 `51c0442b61ba7bc4834303986dbf217090e0897ad103d4bfac69725908a72734`. Независимо сверены:

| Пакет | Пути | Байты | SHA-256 |
| --- | ---: | ---: | --- |
| [Только fix2](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-only.diff) | 2 | 6684 | `0ab229d480e49a2a9f4032a12ae49bd246a816c55df8589a65e1f4119aa32930` |
| [Полный T7B](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-full.diff) | 15 | 211526 | `04018f50899bfb316974411a076333eca5b55286d8e10f57a899aa5b0d7ce97d` |

Все 15 рабочих файлов совпали по SHA-256 с [манифестом fix2](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-source-manifest.json). Изменения раунда ограничены обработкой ошибок в campaign CLI и её процессными регрессиями.

Оба обработчика используют safeErrorMessage. Структурный redactor скрывает токеноподобный фрагмент неизвестного флага. Явные варианты обоих значений токена из окружения и ранее загруженного токена скрывают непрозрачный секрет в путях и тексте ошибки. Форматтер использует уже доступные значения. Функция загрузки, создание клиента и доступ к приватному файлу на этом пути не требуются.

В ревью независимо выполнена направленная команда `bun --no-env-file test ./automation/checks/campaign-publication.test.ts -t 'early CLI|blocks mixed campaign'` в очищенном окружении с `R7_NO_DOTENV=1 BUN_RUNTIME_TRANSPILER_CACHE_PATH=0`. Результат — **4 pass, 0 fail, 30 assertions, exit 0**. Дочерние процессы запускают настоящий CLI с временным HOME и явным fixture-окружением. Пройдены ENOENT для обоих вариантов переменной, Unknown option для структурного маркера и штатный отказ v2. Для всех четырёх случаев sentinel зафиксировал ноль вызовов accessor, поиска и чтения приватного файла. [Исходный RED](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-cli-red.log) дал два воспроизведения утечки. По отчёту реализации [смежный набор](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-campaign-exact.log) дал 98 pass / 827 assertions, [typecheck](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7b-fix2-typecheck-exact.log) завершился с кодом 0.

Границы повторной проверки — fix2 и сохранность допуска для этих точек входа. Решения по восьми исходным замечаниям зафиксированы в предыдущем раунде. Проверки использовали временные файлы и синтетические значения. Ревью не включает реальные Juxt, авторизацию, продуктовые запуски, Docker, положительную аттестацию A2 или writer T7C.

# T7C1 — standalone publisher, реестр и возобновление

Принят полный патч на базе fe99c7dc24f109f885a30ff207ff38b1ced08a58: 13 source/test путей, 153481 байт, SHA-256 `8d3f0f27b941ce9dfed17615117169013ad34571998a62750f577b73966072a3`. Исполнитель Sol high `/root/t7c1_publication_implementation`; независимые Astra high `/root/t7c1_spec_review` и `/root/t7c1_code_review`. Оба финальных вердикта APPROVED после двух раундов исправлений. Коммит фиксируется в handoff и SDD task-7c1-commit.json.

Реализация принимает строгий v2 в normal/resume и пишет отдельные канонические browser-поля, журнал и привязанную к исходным байтам квитанцию. Legacy остаётся историей без текущих browser/status/date/Git записей; кампания до C2 продолжает отклонять v2. Проверяются точная схема, текущие факты, хронология пары, исходное состояние, PATCH/readback, PNG по фазе/попытке и полный документ. Отсутствие серверного CAS оставляет окно между последним read и PATCH.

В первом ревью выявлены восемь уникальных Critical/Important: потеря недоступного нового свидетельства; собственные подтверждённые пары при replay; protected Git code ID; поздний отзыв допуска Яндекса; принадлежность PNG попытке; legacy imported без PNG; невозможное no-op намерение; финальная сверка newer. Fix1 закрыл их, но породил две Important: блокировка свежего результата старым недоступным журналом и повторное декодирование imported текста. Fix2 закрыл обе. Minor по кэшу каталога при смене чистого checkout в одном процессе перенесён в C2/final-review-queue, не скрыт.

Проверки на конечных байтах: Fix1 directed RED 0/4 → GREEN 4/59, combined244 pass/2729 assertions/type0; Fix2 directed RED 0/3/47 → GREEN3/54, cross-browser/juxt/campaign133 pass/1539 assertions/type0. Независимые повторные контрпримеры на Fix2: spec1 pass/5 assertions, code1 pass/3 assertions. Полные команды и логи — SDD task-7c1-report.md. Source/process/revision в положительных fixtures искусственные; A2 unknown/null и Rosetta guest-main-unverified не повышены. Продукт0/1424, Juxt не изменялся.

Отдельная подготовка миграции: docs/automation/cross-browser/juxt-migration.md прошла read-only независимое Sol ревью task-7-migration-diff-review.md. Сохранены schemas3282/3288 и проекция357строк; перед применением требуются полные свежие before/after обеих таблиц. Миграция не применена.

# T7C1. Повторное ревью спецификации, Fix2

**Вердикт — APPROVED для C1.** Обе ошибки Important из первого повторного ревью исправлены. В четырёх изменённых путях Fix2 новых нарушений проверяемого контракта не обнаружено.

База — `fe99c7dc24f109f885a30ff207ff38b1ced08a58`. Проверен полный патч на 13 путей, 153481 байт, SHA-256 `8d3f0f27b941ce9dfed17615117169013ad34571998a62750f577b73966072a3`. Дельта от рассмотренного Fix1 `5c41f6789b67ebb54a242a5ce03cd0a49502701ef0fdf28f224787faddd401f4` содержит четыре пути, 19132 байта, SHA-256 `06c6b87d68f26574565ab80cbecd09ab434a5509a27a2fa04e01e4c01880c4e3`. [Дельта](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7c1-fix2.diff) · [Манифест](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7c1-source-manifest.json) · [Предыдущее ревью](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7c1-spec-rereview-1.md)

## Два замечания

1. **ADDRESSED — актуальное падение после утраты старого журнала.** В `automation/runner/publish-run.ts:617` и `:632` независимая временная граница требует совпадения ID/UUID, двух общих полей, конкретной browser-колонки и доступных updatedAt. Дата общей проверки и updatedAt укладываются во время снимка. Новая попытка заканчивается строго позже снимка. В `:526` граница сопоставляется со временем спорного факта. В отдельном повторе нашего исходного примера изменён единственный прежний Chrome-журнал с pass .030Z. Снимок .200Z подтверждает исходную строку. Новый failed .310Z дал confirmed и PATCH с Chrome=false, .310Z и «Упал». Replay подтвердил результат без дополнительного PATCH. Направленный тест также сохраняет deferred для старой попытки, сомнительного факта на самой границе снимка и несовпадающей редакции строки. Тем самым исходный Critical со старым pass поверх более свежего падения остаётся закрыт.
2. **ADDRESSED — буквальные различия в историческом imported diff.** `automation/runner/publish-run.ts:229` передаёт уже импортированный текст в отдельный параметр findReport. Финальная проверка использует `matchesImported` из `automation/runner/juxt-run.ts:13`. Проверены вызов перед завершением standalone и три исторических потребителя в `automation/campaign/coordinator.ts:652`, `:767`, `:872`. В fixtures удаление буквального обратного слеша из `value \_flag` и замена `&lt;` на `<` между чтениями отклоняются. Квитанция в обоих случаях остаётся published=false. Восстановление исходного текста позволяет завершить replay. Последующая посторонняя правка обнаруживается читающим аудитом, байты ведомости кампании сохраняются. V2, иллюстрированные журналы и варианты с cleanup продолжают использовать соответствующие полные тела.

## Проверки и границы

- `git rev-parse HEAD`, `wc -lc`, `shasum -a 256` и Python hashlib по манифесту подтвердили базу, размеры, хеши патчей и все 13 файлов рабочего дерева.
- Дополнительная адресная проверка оригинального случая с единственным повреждённым журналом — `R7_NO_DOTENV=1 BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 bun --no-env-file test <temp>/fresh.test.ts -t 'pinned first-pass'`. Использовался текущий fixture транспорта с отдельной последовательностью событий. Результат — 1 pass, 5 assertions, exit 0. На обоих публикациях новой попытки возвращён confirmed. Для старого и нового запусков вместе выполнено ровно два PATCH. В первом черновике временного fixture совпали имена переменных и Bun остановился до исполнения; после переименования проверка выполнена. Временные каталоги удалены.
- Изучены направленные RED на Fix1 (0 pass, 3 fail, 47 assertions) и GREEN на Fix2 (3 pass, 54 assertions), полные прогоны трёх затронутых наборов (133 pass, 1539 assertions) и успешный typecheck. [RED](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7c1-fix2-directed-red.log) · [GREEN](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7c1-fix2-directed-green.log) · [Наборы публикации](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7c1-fix2-service.log) · [Typecheck](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7c1-fix2-typecheck.log)
- Ревью ограничено Fix2 и двумя прежними замечаниями. Minor про кэш каталога у сменившего checkout процесса остаётся в очереди C2. Проверки проводились на локальных fixtures. Изменений исходников, коммитов и операций с реальными аккаунтами, браузерами, SUT и Juxt не было.

# T7C1 Fix2 · Независимое повторное code review

**Вердикт — APPROVED для проверенного Fix2.** Important из предыдущего code rereview — ADDRESSED. Исходная защита от устаревшей записи подтверждена отдельно. Новых блокирующих замечаний в дельте не выявлено.

База — `fe99c7dc24f109f885a30ff207ff38b1ced08a58`. Полный патч содержит 13 путей, 153481 байт, SHA-256 `8d3f0f27b941ce9dfed17615117169013ad34571998a62750f577b73966072a3`. Дельта Fix2 от рассмотренного Fix1 `5c41f6789b67ebb54a242a5ce03cd0a49502701ef0fdf28f224787faddd401f4` содержит четыре пути, 19132 байта, SHA-256 `06c6b87d68f26574565ab80cbecd09ab434a5509a27a2fa04e01e4c01880c4e3`. `git rev-parse HEAD` и Python `hashlib.sha256` подтвердили эти байты и все 13 файлов манифеста.

## Результат проверки

В `automation/runner/publish-run.ts:609` исходная точка теперь сверяется по ID, UUID, дате, статусу и метаданным строки. Для каждой пары отдельно проверяются браузерная колонка, её значение и порядок времени снимка и попытки. В `compareBrowserHistory` неопределённое событие в момент снимка или позже по-прежнему может отложить запись. После PATCH итоговая проверка и replay используют привязанное намерение и заново проверяют журнал.

В изолированном повторе оставлен изменённым журнал подтверждённого Chrome pass .210Z. Более старый Chrome fail .160Z получил `deferred`. Та же проверка свежего fail .410Z с независимо изменённой галочкой снимка либо с чужим UUID получила `deferred` в обоих случаях. До восстановления точного снимка было ноль новых PATCH. При совпавшем снимке .300Z и живом `updatedAt=.215Z` свежий fail дал `confirmed` и единственный PATCH — Chrome=false, дата .410Z, статус «Упал». Повтор тех же байтов вернул `confirmed`, дополнительных PATCH не возникло. Прежний журнал оставался изменённым всё время.

Проходящие проверки в `automation/checks/cross-browser-publication.test.ts:741` дополнительно покрывают равное время снимка и события и изменённый `updatedAt`. Изменение финального чтения журналов в `findCompletedRunReport` сохраняет полное обычное тело для v2. Для legacy оно передаёт импортированный вариант отдельным аргументом сравнения. Та же функция вызывается тремя историческими потребителями coordinator.

## Команды и границы

- Прочитаны весь `task-7c1-fix2.diff`, отчёт Fix2, манифест и результаты направленного и объединённого прогонов. Замороженный направленный прогон дал 3 pass и 54 assertions, три затронутых набора дали 133 pass и 1539 assertions. Typecheck прошёл по отчёту.
- Дополнительная команда `R7_NO_DOTENV=1 BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 bun --no-env-file test <temporary>/review.test.ts -t 'pinned first-pass'`. Использованы существующий fixture, настоящие замороженные `publishSaved/RunJuxt` и локальный транспорт. Первый запуск временного harness остановился до publisher из-за повторного имени переменной. После переименования независимая проверка дала 1 pass, 19 filtered out, 3 assertions, exit 0. Сверены точные поля и число PATCH, неизменность исходных хешей, отказы и replay. Временные каталоги удалены.
- Minor о кэше каталога остаётся в согласованной очереди C2. Ревью касается дельты Fix2 и использует синтетические данные. Единственное изменение в рабочем пространстве от ревью — этот отчёт.

# T7. Независимая сверка Juxt после миграции

**Вердикт.** Аддитивная миграция подтверждена. В 3282 добавлены ровно две пустые `boolean`-колонки, сохранены 19 прежних колонок и 357 строк. Схема 3288 и все 367 ручных строк остались прежними. Адресный прогон WebKit, публикация его результата и replay ещё не выполнены. Связанные пункты T7 остаются открытыми.

## Запрос и схема

- Снимки от 30 ноября 2026 года зафиксированы в `20:43:31Z` до операции и `20:44:05Z` после неё. Применение шло после приёмки C1 `7b4c9a89e403dd8f1158258aaeb9a01f4a4046e6`. Сохранённый запрос и запрос в квитанции совпадают. Он адресован только 3282 и содержит ровно два `upsert`, каждый только с `id`, `name` и `type`. Ответ сообщает `columnCount: 21` и оба ожидаемых ID. [Запрос](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-request.json), [квитанция](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-receipt.json)
- В сохранённом readback к 19 прежним колонкам 3282 добавлены `WebKit` с ID `648d2741-dc30-4f73-ab51-21455f888457` и `Chromium` с ID `f20c1d58-2e88-4e75-895d-d3c8e9a03045`. Оба имеют тип `boolean` без `defaultValue`. Прежние колонки совпадают целиком и идут в прежнем порядке, включая Safari и общую Git code. Совпадают все остальные параметры схемы 3282 и полный объект схемы 3288 с 14 колонками. [3282 до](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-before-3282.json), [3282 после](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-after-3282.json), [3288 до](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-before-3288.json), [3288 после](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-after-3288.json)
- Независимый `datatable_get_schema({validate:true})` около `20:45Z` вернул для каждого документа полную схему, равную сохранённому `after`, без предупреждений. Источник ID для publisher подтверждён чтением схемы.

## Строки, история и связи

- Каноническое сравнение полных JSON-массивов строк показало 0 изменений в 3282 и в 3288. Сравнение сохраняет порядок массивов, JSON-типы, отсутствие ключей и различия между `null`, `false` и пустой строкой. Совпали все значения `data`, `id`, `rowOrder`, `createdAt`, `updatedAt` и `stateEnteredAt`. В каждой таблице все UUID и позиции уникальны. В 3282 совпали 357 пар ID и UUID с каталогом. В каждой из 357 строк отсутствуют оба ключа новых колонок. [3282 до](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-before-3282.json), [3282 после](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-after-3282.json), [каталог](../../../docs/automation/cross-browser/inventory.json)
- В 3282 сохранились Chrome с 337 `true` и 20 `false`, пустые Edge, Firefox, Safari и Yandex, даты, фактические статусы и общие ссылки Git code. Исторический Chrome/Safari остаётся legacy/unverified. Сравнение включило ключи вне текущих схем, уже присутствовавшие до миграции. Это `fe53x0b6x3qmwic6y4p` и `uffcry47ktmmw9tnjco` по одному значению в 3282 и `r7_coverage_reg` в 32 строках 3288. Все их прежние значения сохранены. [3282 до](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-before-3282.json), [3282 после](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-after-3282.json), [3288 до](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-before-3288.json), [3288 после](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-after-3288.json)
- `r7_coverage_smoke` в 3288 сохранил параметры множественного reference на 3282 и его текстовый `ID` `fy4l1j3kzmmw9tn5l8`. По одной ссылке сохранено у 356 ручных UUID. Все UUID целей уникальны, подписи равны ID целевых строк, а пары ручной UUID → UUID реестра совпали с каталогом. Те же 11 ручных UUID остались без значения `r7_coverage_smoke` и совпали с `manualWithoutAutomation`. Отдельная колонка ручного `ID` отсутствует в обеих схемах 3288. [3288 до](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-before-3288.json), [3288 после](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-after-3288.json), [каталог](../../../docs/automation/cross-browser/inventory.json)

## SHA-256 исходных файлов

| Файл | SHA-256 |
| --- | --- |
| [3282 до](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-before-3282.json) | `5f65a3e1105e5bbe4463209a96a92b9d2c8c21cecc55390a8d7affe444a5b7cc` |
| [3282 после](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-after-3282.json) | `17905d54b2bc6851d75b5f9482712b3489a750c4e26849eb142f28297766fa68` |
| [3288 до](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-before-3288.json) | `ee9a9f65070af2e902edef7c3272e391bb830f2794626347673a4cee8e26e1b1` |
| [3288 после](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-after-3288.json) | `c89cd32aff172671f22c88d91bd4b1180114ceaccefd84fd41e2e7c989b80a34` |
| [Запрос](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-request.json) | `b894c5f81a15a9d675574e29b527671a36c5fa5a2f9a1201532e32f918131df0` |
| [Квитанция](../../../.superpowers/sdd/2026-11-30-r7-cross-browser/task-7-migration-receipt.json) | `a836a54526bae494cec19338b7b9df9986062354ea739f99869984134fb3966e` |

Продуктовая проверка нужна отдельной операцией Runner. Квитанция миграции фиксирует `productRun: false` и `publicationReplay: false`. [План T7](../../../docs/superpowers/plans/2026-11-30-r7-cross-browser.md#t7-честная-публикация-браузеров-и-старых-результатов)


---

# T7C2. Независимое ревью соответствия спецификации

**Вердикт — CHANGES REQUESTED.** Три Critical, четыре Important и одна Minor. На обычных входах кампании семь адресных проверок воспроизвели ошибочные переходы или пропущенные конфликты. Нужен повторный review исправленного патча.

База — принятый C1 `7b4c9a89e403dd8f1158258aaeb9a01f4a4046e6`. Проверен [полный diff C2](task-7c2-source.diff), 123960 байт, SHA-256 `461819164b52c594ade357e80597e41040639c57bdd549154e779b30f44236c6`. Все шесть файлов рабочего дерева совпали по SHA-256 с [манифестом](task-7c2-source-manifest.json). Номера строк соответствуют этим байтам. Основание — [бриф](task-7c2-brief.md), [границы C2 и § 3–4](task-7c-implementation-scope.md), [preflight](task-7c2-preflight.md), [спецификация § 9–10](../../../docs/superpowers/specs/2026-11-30-r7-cross-browser.md#9-результаты-juxt-и-доказательства).

## Critical

1. **C2-S01. Повторный sync удаляет добавленную пользователем связь 3288.** `automation/campaign/coordinator.ts:575`, `:578`, `:591`, `:1036`. После успешного закрытия SM-0029 к его связям добавлена существующая валидная строка SM-0001. Обычный `sync-pending` вернул 0 и отправил PATCH статуса, обратной связи и `r7_coverage_smoke`. На сервере остался только SM-0029. Для уже подтверждённой операции `before` равен терминальному статусу, а ожидаемые связи берутся из прежнего `op.targetLinks`. Разница с этим массивом становится основанием записать его поверх живого. Сверка должна удостоверять сохранность прежних связей и собственного маркера, сохраняя добавления. Утрата ранее прочитанного соседа требует конфликта. Проверить и случай подтверждённого terminal, и восстановление после потери ответа.

2. **C2-S02. Кампания присваивает прежний зелёный результат критериям, появившимся после прогона.** `automation/runner/publish-run.ts:465`, `:473`, `automation/campaign/coordinator.ts:717`, `:723`, `:739`. Сохранён правильный v2 и срез редакции A. Затем автор изменил описание на B, кампания приняла B через claim/register без изменения байтов сценария. В каталоге исходного среза заменены только `input.json` и его точный `input.md` из более позднего снимка B. Экспорт 3282 датирован 12:00:00Z, прогон закончился в 12:00:01.100Z, экспорт 3288 с новыми критериями датирован 12:00:02Z. Оба JSON согласованы со своим Markdown. Архив прогона и его registry metadata неизменны. `attach-run` записал Chrome=true и общие поля, `close` установил «Готово», обе операции вернули пустой список проблем. При принятии пары снимков проверяется только `pair.webPc.exportedAt`. Нужно установить, что 3288 и 3282 относятся к одной сохранённой точке исполнения. Для штатного экспорта у обеих таблиц одно время. Несогласованная пара может сопровождать журнал наблюдения.

3. **C2-S03. Изменённое ожидание в самой строке реестра получает подтверждённый зелёный результат.** `automation/campaign/coordinator.ts:737`, `:745`, `:922`. После регистрации SM-0029 автор меняет только «Ожидание» в 3282. Исходная строка 3288, код, UUID и прежнее зарегистрированное ожидание кампании сохранены. С новым корректным срезом последующий attach выполняет один результатный PATCH 3282 и возвращает успех. Именно тот же участник на close получает «Изменились UUID, ID или авторские поля реестра SM-0029». Чужой текст сохранён, но на нём теперь стоит подтверждение другого критерия. Guard перед текущей записью должен перечитать авторскую проекцию зарегистрированного UUID и сравнить с `registeredFields` с действующей нормализацией. Сейчас эквивалентная проверка находится на более позднем пути Git code.

## Important

4. **C2-S04. При потерянном ответе Git PATCH посторонний updatedAt принимается за собственную подтверждённую редакцию.** `automation/runner/publish-run.ts:835`, `:837`, `automation/campaign/coordinator.ts:936`, `:950`, `:960`. На временном транспорте собственный Git PATCH был применён в 12:00:01.042Z и потерял ответ. До восстановления посторонняя правка сместила только updatedAt до 12:00:09.500Z. Следующий sync сохранил именно 09.500Z в `gitChange.after` и закрыл «Готово». При отсутствующем `after` совпадение Runner-полей и ссылки заставляет reader подставить `before` при любом текущем времени. Приёмка требует подтверждённой серверной редакции собственного PATCH. Для неоднозначного восстановления нужен независимый факт принадлежности редакции или явная отсрочка. Предоставленный позитивный тест изменяет updatedAt после успешной фиксации `after` и этот интервал пропускает.

5. **C2-S05. Replay опубликованного v2 сообщает успех после изменения подтверждённой галочки.** `automation/campaign/coordinator.ts:753`, `:755`. После публикации первого прохода Chrome его живое значение изменено с true на false. Повторный attach того же файла и sync вернули код 0 и `problems:[]`; отдельный verify на тех же данных увидел «Расходится результат SM-0029 · chrome». Быстрый путь передаёт `pairs:[]` и подтверждает только документ. Для идемпотентного replay нужно сверить актуальные выбранные пары и сообщить конфликт или подтверждённое вытеснение более поздней операцией. Повторный PATCH для стороннего изменения не нужен.

6. **C2-S06. Поздний blocked отключает аудит ранее записанного значения браузера.** `automation/campaign/coordinator.ts:1047`, `:1054`. Первый Chrome прошёл и записал true. Вторая операция по тому же ID/браузеру имеет исход blocked и SHA null. После постороннего изменения сохранившейся галочки на false команда verify показала `problems:[]`. Код 2 был обусловлен незавершённой строкой волны. Первая операция не сверяется, потому что последним наблюдением выбран blocked, который никогда не записывал поле. Незавершённое наблюдение по-прежнему должно удерживать закрытие. Отдельно проверять последний квитированный факт, который продолжает владеть полем 3282.

7. **C2-S07. Verify принимает закрытую blocked-only волну с изменённым независимым ревью.** `automation/campaign/coordinator.ts:282`, `:1065`. После штатного blocked-only close файл принятого Sol-ревью заменён на `{}`. Verify вернул 0 с `problems:[]`. В C1 проверка digest и содержимого выполнялась для каждой волны с `agentDocId`. В C2 она спрятана за `currentClose`, который появляется только при наличии v2. Та же развилка исключает проверку файла ревью у старых терминальных ведомостей без флага. Нужно сохранять читающую проверку оснований исторического и blocked-only решений независимо от возможности новых записей.

## Minor

8. **C2-S08. Штатная команда snapshot-check выводит «нет попыток» для строки с результатами браузеров.** `automation/runner/web-pc-snapshot.ts:69`, `:71`, `:145`, `automation/checks/snapshot-check.ts:13`. Новое допустимое состояние из `safe-export.test.ts:369` хранит Chrome=true, WebKit=false и пустые общие поля. `statuses[id]` равно null, которое пользовательская команда безусловно печатает как «нет попыток». Существующий тест пустой регистрации `catalog-growth.test.ts:182` закрепляет это сообщение для другого случая. Это действующий потребитель `bun run snapshot-check`. Для pair-only можно показать имеющиеся браузерные значения либо отсутствие общего результата. Снимок сам по себе не доказывает число попыток. Ошибка затрагивает вывод оператора, в fixture сохранённые boolean-поля корректны.

## Проверки и границы

- Проверены `git rev-parse HEAD`, длина и SHA-256 полного diff, SHA-256 каждого manifest path, изменённые production и test hunks. В `task-7c2-service.log` на данных байтах 258 pass / 0 fail / 2928 assertions, 13 файлов. Реализация сообщила успешный typecheck и первоначальный RED 0 pass / 4 fail / 31 assertion. Широкий набор повторно не запускался. [Отчёт](task-7c2-report.md) · [Сервисный лог](task-7c2-service.log) · [Исходный RED](task-7c2-accepted-base-red.log)
- Для самостоятельной проверки использована временная копия штатного `campaign-publication.test.ts` с разрешёнными абсолютными импортами замороженного checkout. Дописаны только семь `SPEC`-случаев из этого review. Вызовы шли через настоящий coordinator, reader/publisher и методы Juxt с транспортом в памяти. Использованы локальные временные checkout и Git, синтетические browser/source/revision facts, тестовые UUID и архивный fixture. Публичный Git, Juxt, учётные записи, браузер, SUT, реальные кампанийные каталоги и миграция в проверке не участвовали.
- В положительных путях общий B-reader сохраняет канонические BrowserId, проверку фактического процесса и первого прохода. V2 attach сохраняет обе исходные суммы и исходную матрицу. Close проверяет отдельный setup каждого профиля, актуальные SHA и полные журналы. Legacy writer остаётся историческим. Не обнаружено изменения исходных критериев/файлов продуктовых сценариев в патче. C1 Minor о модульном кэше учтён чтением файла каталога между проверками checkout revision (`publish-run.ts:401`); работоспособность product runtime и полнота N×4 этим review не устанавливались.
- Исходные файлы worktree сохранены, коммит отсутствует. Материал оценки — фикстуры и статический анализ. Потеря связи и ложные переходы воспроизведены локально. Фактических записей в Juxt эти испытания не делали.

## Воспроизведение

Окончательный направленный прогон завершился с exit 1, **0 pass / 7 fail / 31 assertion**, 10.13 с. Каждый тест проверяет требуемое безопасное поведение. Полные исходные данные для повторения сохранены в приложении ниже, пути временного испытания доступны на этой машине.

```sh
R7_NO_DOTENV=1 BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 bun --no-env-file test   /var/folders/h2/954618hj4_s6t_p10ztjlkfc0000gn/T/r7-c2-spec-en50ksdj/c2-counterexample.test.ts -t 'SPEC '
```

[Тестовый файл](/var/folders/h2/954618hj4_s6t_p10ztjlkfc0000gn/T/r7-c2-spec-en50ksdj/c2-counterexample.test.ts) · [Полный вывод](/var/folders/h2/954618hj4_s6t_p10ztjlkfc0000gn/T/r7-c2-spec-en50ksdj/c2-counterexample.test.ts.log)

<details>
<summary>Семь дополнительных случаев с точными входами и assertions</summary>

Эти случаи дописываются к копии замороженного `automation/checks/campaign-publication.test.ts`. При расположении копии вне репозитория разрешить относительные импорты относительно исходного `automation/checks`. Остальные файлы и фикстуры берутся из исходного worktree.

```ts
test('SPEC future author snapshot supplies retroactive proof', async () => {
  const f=await fixture(1,true);
  await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f);
  const oldSnapshot=fixtureSnapshot(f);
  const run=currentRun(f,sha,oldSnapshot,1000,[f.id],['chrome']);
  const description=f.client.tables.input.schema.columns.find(col=>col.name==='Описание')!.id;
  f.input().data[description]='Критерии новой редакции после завершения прогона';
  const revision=compareCampaignInput(f.baseline,f.client.tables.input).changedRevisions.find(x=>x.sourceUuid===f.uuid)!.after;
  expect((await f.execute({action:'claim',source:f.uuid,kind:'smoke',revision})).code).toBe(0);
  expect((await f.register()).code).toBe(0);
  const newer=fixtureSnapshot(f,2000);
  for (const name of ['input.md','input.json'])
    cpSync(join(f.root,'automation/snapshots',newer.snapshot,name),join(f.root,'automation/snapshots',oldSnapshot.snapshot,name));
  const result=await attach(f,run);
  const closed=await f.execute({action:'close',wave:1,review:currentReview(f,sha)});
  console.log('SPEC FUTURE',JSON.stringify({result:result.problems, writes:resultWrites(f).length, close:closed.problems,status:f.input().data[fields.status]}));
  expect(resultWrites(f)).toHaveLength(0);
},20000);
test('SPEC replay after checkbox drift',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f); const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  expect((await attach(f,run)).problems).toEqual([]);
  f.registry().data[currentColumns.chrome]=false;
  const replay=await attach(f,run); const sync=await f.execute({action:'sync-pending'}); const audit=await f.execute({action:'verify'});
  console.log('SPEC REPLAY',JSON.stringify({attach:replay.code,sync:sync.code,attachProblems:replay.problems,syncProblems:sync.problems,verifyProblems:audit.problems}));
  expect(sync.problems.length).toBeGreaterThan(0);
},20000);
test('SPEC foreign timestamp after lost Git response',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  f.client.trackRegistryUpdates=true;
  const {sha}=await currentFixtureGit(f); const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  expect((await attach(f,run)).problems).toEqual([]);
  f.client.lose='patch:3282';
  const lost=await f.execute({action:'close',wave:1,review:currentReview(f,sha)});
  const ownAt=f.registry().updatedAt;
  f.registry().updatedAt=new Date(fixtureTime+9500).toISOString();
  const resumed=await f.execute({action:'sync-pending'});
  console.log('SPEC GIT',JSON.stringify({lost:lost.problems,ownAt,foreign:f.registry().updatedAt,after:f.state().waves[0].rows[0].gitChange.after?.updatedAt,errors:resumed.problems,status:f.input().data[fields.status]}));
  expect(f.input().data[fields.status]).toBe('В работе');
},20000);
test('SPEC confirmed terminal replay preserves added neighbor',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f); const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  expect((await attach(f,run)).problems).toEqual([]);
  expect((await f.execute({action:'close',wave:1,review:currentReview(f,sha)})).problems).toEqual([]);
  const neighbor={id:manifest.tests.find(test=>test.id==='SM-0001')!.registryRowId,label:'SM-0001'};
  const previous=structuredClone(f.input().data[fields.links]);
  f.input().data[fields.links]=[...previous,neighbor];
  const before=f.client.writes.length;
  const sync=await f.execute({action:'sync-pending'});
  console.log('SPEC NEIGHBOR',JSON.stringify({errors:sync.problems,newWrites:f.client.writes.slice(before).map(p=>Object.keys(p.data)),links:f.input().data[fields.links]}));
  expect(f.input().data[fields.links]).toContainEqual(neighbor);
},20000);
test('SPEC blocked-only audit rechecks independent review',async()=>{
  const f=await blockedWave();
  expect((await f.close()).code).toBe(0);
  expect((await f.execute({action:'verify'})).problems).toEqual([]);
  writeFileSync(f.review,'{}');
  const audit=await f.execute({action:'verify'});
  console.log('SPEC BLOCKED REVIEW',JSON.stringify({code:audit.code,errors:audit.problems}));
  expect(audit.problems.join(' ')).toContain('ревью');
},20000);
test('SPEC foreign registry criteria before execution snapshot',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f);
  const description=f.client.tables.webPc.schema.columns.find(col=>col.name==='Ожидание')!.id;
  f.registry().data[description]='Чужие критерии записи реестра';
  const run=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  const outcome=await attach(f,run);
  const closed=await f.execute({action:'close',wave:1,review:currentReview(f,sha)});
  console.log('SPEC ROW',JSON.stringify({result:outcome.problems, writes:resultWrites(f).length, close:closed.problems,status:f.input().data[fields.status]}));
  expect(resultWrites(f)).toHaveLength(0);
},20000);
test('SPEC blocked observation audit preserves current checkbox check',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f); const snap=fixtureSnapshot(f);
  const pass=currentRun(f,sha,snap,1000,[f.id],['chrome']);
  expect((await attach(f,pass)).problems).toEqual([]);
  const blocked=currentRun(f,null,snap,2000,[f.id],['chrome'],'blocked');
  await attach(f,blocked);
  f.registry().data[currentColumns.chrome]=false;
  const audit=await f.execute({action:'verify'});
  console.log('SPEC BLOCKED PRIOR',JSON.stringify({code:audit.code,errors:audit.problems,pending:audit.waves[0].pending}));
  expect(audit.problems.join(' ')).toContain('Расходится результат');
},20000);
```

</details>



---

# T7C2 · независимое code-review

**Вердикт — REQUEST CHANGES.** На базе `7b4c9a89e403dd8f1158258aaeb9a01f4a4046e6` проверен полный патч из 6 файлов размером 123960 байт, SHA-256 `461819164b52c594ade357e80597e41040639c57bdd549154e779b30f44236c6`. Хеш каждого рабочего файла совпал с source manifest. Шесть дополнительных локальных проверок на замороженных исходниках воспроизвели ошибки. Две из них затрагивают данные, которые кампания записывает в Juxt.

## Critical

1. **C2-CODE-C01** **Терминальный replay удаляет добавленную пользователем валидную связь 3288.** В `automation/campaign/coordinator.ts:575` подтверждённая операция подставляет сохранённый `targetLinks` целиком. В `coordinator.ts:1036` ранее подтверждённая строка допускает свой терминальный статус в качестве исходного. Поэтому после проверки зависимостей `coordinator.ts:591` повторно патчит старый список. Фикстура закрыла SM-0029, затем добавила действующую ссылку SM-0001 к тому же входному UUID. Следующий штатный `sync-pending` вернул пустой список проблем и одним PATCH сократил список с двух ссылок до одной. При восстановлении и при повторной сверке проверять обязательные сохранённые ссылки по включению, сохранять добавленные соседние связи и не восстанавливать удалённые пользователем ссылки без сверки. Проверить обе формы — подтверждённую операцию и потерю ответа.
2. **C2-CODE-C02** **Архив с входным снимком из будущего может подтвердить новую авторскую редакцию и закрыть старое исполнение.** В `automation/runner/publish-run.ts:473` время сверяется только для 3282. `automation/runner/backup.ts:24` проверяет согласованность схемы и ссылок, но допускает разные времена двух документов. `automation/campaign/coordinator.ts:721` затем использует 3288 для авторской редакции. В фикстуре старый снимок 3282 экспортирован в 12:00:00Z, продукт исполнялся в 12:00:01Z. После принятия новой авторской редакции у того же файла снимок 3288 с временем 12:00:03Z и его правильный Markdown попали в каталог старого снимка. Неизменные result/report дали одну запись реестра, Git code и терминальный статус «Готово» с пустым списком проблем. Обе половины должны подтверждать одно время экспорта из архива Runner, предшествующее запуску. При несогласованности сохранить исполнение как наблюдение.

## Important

1. **C2-CODE-I01** **Потерянный ответ Git PATCH оставляет открытую привязку к последующей чужой редакции.** `automation/runner/publish-run.ts:835` принимает любую метку при совпадении значений Runner, пока `relatedChange.after` отсутствует. `automation/campaign/coordinator.ts:960` затем записывает текущую редакцию как собственную. В фикстуре Git PATCH выполнился в 12:00:01.042Z и ответ потерялся. Перед возобновлением внешнее изменение сдвинуло только `updatedAt` на 12:00:11.042Z. Синхронизация сохранила именно чужую метку как `gitChange.after.updatedAt` и закрыла строку. Имеющаяся регрессия в `campaign-publication.test.ts:1417` покрывает изменение уже после успешной привязки. Для восстановления нужен проверяемый след конкретного PATCH. Если чтение даёт несколько возможных историй, оставить Git/terminal на сверке. Это окно между отдельными вызовами CLI.
2. **C2-CODE-I02** **Повторная публикация подтверждённой пары сообщает успех при изменённой живой галочке.** В `automation/campaign/coordinator.ts:753` ветвь settled проверяет только полный журнал через `pairs: []`. Фикстура подтвердила Chrome=true, вручную изменила поле на false и вызвала `sync-pending`. Ответ — код 0 и `problems=[]`. Перечитать подтверждённые актуальные пары через общий reader, живую схему и owner guard. Перекрытые более поздним подтверждением пары требуют исторической сверки. Нужен также тест идемпотентного attach тех же байтов после изменения поля.
3. **C2-CODE-I03** **Более поздний blocked скрывает изменение последней фактически записанной галочки в verify.** `automation/campaign/coordinator.ts:1049` выбирает последнее наблюдение, затем `coordinator.ts:1054` пропускает его, если отсутствует confirmed pair. Получившийся пропуск исключает и предыдущее подтверждённое исполнение. Фикстура записала Chrome=true, затем прикрепила blocked без PATCH и вручную изменила Chrome на false. Read-only verify вернул `problems=[]`, код 2 объяснялся открытой волной. Последнее наблюдение определяет возможность закрытия. Для проверки хранимой галочки нужно дополнительно определить последнюю актуальную подтверждённую запись. Проверка должна остаться читающей.
4. **C2-CODE-I04** **Свежий каталог теряет обязательный source UUID для campaignTests в standalone publisher.** `automation/runner/publish-run.ts:410` объединяет исторические и кампанийные записи, а в строках 414 и 437 UUID становится необязательным для обеих групп. Канонический `automation/catalog/entries.ts:40` требует его для каждой кампанийной записи. В изолированном checkout убран только sourceUuid из записи SM-0029, новый каталог зафиксирован локальным Git. При соответствующем SHA исполнения и сохранённых байтах spec прямой `publishSaved` записал один текущий результат, `deferred={}`. Проверка кампании при этом строже благодаря bindCatalog. Сохранить канонические инварианты при чтении свежих байтов, включая обязательный и совпадающий с исходником UUID кампанийной записи.

## Minor

1. **C2-CODE-M01** `automation/runner/web-pc-snapshot.ts:72` возвращает `null` в statuses для строки с независимыми браузерными фактами и пустыми общими полями. `automation/checks/snapshot-check.ts:13` отображает это как «нет попыток». В частности, принятый снимок из `safe-export.test.ts:371` содержит Chrome=true и WebKit=false. Оператору достаточно сообщить, что общий результат отсутствует. При сохранении прежней подписи для пустой регистрации можно различить наличие браузерных отметок. Ошибка касается вывода CLI.

## Проверки и границы

Прочитаны brief, C2 и §3–4 scope, preflight, §9–10 спецификации, отчёт, manifest, полный шестипутевой diff и код владельцев. Проверены пути admission до client/под lock, раздельный dispatch по фактическому формату и raw hashes, чистая подготовка по профилям, обработка новых blocked и равного времени перед закрытием, общий и ранний журналы при повторном падении, путь proof/push и guard для живого владельца. `inspectSavedPublication` использует читающие методы, а текущая ветвь verify не вызывает publisher на запись. Воспроизведённые расхождения требуют исправления до приёмки.

Исходный лог показывает 258 pass / 0 fail / 2928 assertions в 13 файлах за 89.39 с. По отчёту исходный RED — 0/4, typecheck завершился с кодом 0. Широкий набор повторно не запускался. Для направленной независимой проверки скопирован campaign-publication.test.ts во временный каталог, где добавлены шесть проверок на имеющихся fixture/currentRun/LocalJuxt. Продуктовый код, его публикационные guards и внутренний изолированный Git использовались как в штатной тестовой фикстуре. Первый пробный catalog-тест остановился на настройке test Git ignore. В окончательной независимой проверке изменение каталога добавлено в тот же временный Git через `git add -f` и тест дошёл до настоящего publisher.

```sh
git rev-parse HEAD
wc -c .superpowers/sdd/2026-11-30-r7-cross-browser/task-7c2-source.diff
shasum -a 256 .superpowers/sdd/2026-11-30-r7-cross-browser/task-7c2-source.diff
review_dir=/var/folders/h2/954618hj4_s6t_p10ztjlkfc0000gn/T/r7-c2-independent-review-o7ml989g
R7_NO_DOTENV=1 BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 bun --no-env-file test \
  "$review_dir/automation/checks/review.test.ts" -t REVIEW-C2
```

Итог независимой проверки — **0 pass / 6 fail / 27 assertions**, 92 прочих случая отфильтрованы, 9.88 с. Совокупный вывод сохранён в том же временном каталоге как `review.log`. В рабочем дереве создан только этот отзыв. Реальные private-данные кампании, SUT, браузеры, аккаунты, Juxt, сетевой Git, миграция и выполняемый контроллером setup-only не затрагивались. Исполнение продуктовых браузеров и T7A/T8 остаются самостоятельными границами доказательств. Все процессы проверок завершились.



Archived C2 review fixtures and original RED logs: `.superpowers/sdd/2026-11-30-r7-cross-browser/task-7c2-spec-review-evidence/` and `task-7c2-code-review-evidence/`. Each contains README and SHA256SUMS; original temporary directories were removed after byte comparison. References above to the original temporary directories are historical.


---

# T7C2. Повторное ревью соответствия после Fix1

**Вердикт — CHANGES REQUESTED.** Восемь исходных замечаний исправлены в воспроизведённых случаях. Два новых Important относятся к изменённым в Fix1 ветвям проверки вытесняющей операции и валидации свежего каталога. Статус исходных замечаний и границы повторной проверки приведены ниже.

База — `7b4c9a89e403dd8f1158258aaeb9a01f4a4046e6`, первый review — `461819164b52c594ade357e80597e41040639c57bdd549154e779b30f44236c6`. Полная версия Fix1 — восемь путей, 141473 байта, SHA-256 `ece1768231192009db121375bfbf73fec9d2421ce2f93f8db63cc66593e537e9`. Проверенная дельта — пять путей, 37894 байта, SHA-256 `40dd816dc951ec2a814798647811ccac4d81f51b93e13332d83db68c015f275b`. [Полная версия](task-7c2-fix1-source.diff) · [Дельта](task-7c2-fix1.diff) · [Манифест контроллера](task-7c2-controller-fix1-manifest.json)

## Исходные замечания

| ID | Статус | Проверка на Fix1 |
|---|---|---|
| C2-S01 | ADDRESSED | После terminal добавлена валидная связь SM-0001. Replay сохранил оба UUID, вернул пустой список проблем и сделал ноль дополнительных PATCH. Для восстановления без ответа предоставлен отдельный GREEN. Проверка включения прежних ссылок и запрет переписывать terminal находятся в `automation/campaign/coordinator.ts:583`. |
| C2-S02 | ADDRESSED | В архиве сохранена исходная 3282, а 3288 и соответствующий Markdown взяты из будущего снимка. Ноль результатных PATCH, статус «В работе». Обе даты сверяются с исходным `registry.exportedAt` в `automation/runner/publish-run.ts:466`. |
| C2-S03 | ADDRESSED | После изменения «Ожидание» в живой 3282 attach/replay допускают журнал наблюдения. При attach число результатных PATCH равно нулю, close возвращает конфликт авторских полей. Guard проверяет `registeredFields` через `readRegisteredRegistryRow` в `automation/campaign/coordinator.ts:753`. |
| C2-S04 | ADDRESSED | После потери ответа Git PATCH и внешнего сдвига updatedAt с 01.042Z на 09.500Z sync сообщает о неподтверждённой серверной редакции Git. `gitChange.after` остаётся пустым, строка остаётся «В работе». Условие находится в `automation/campaign/coordinator.ts:976`. |
| C2-S05 | ADDRESSED | После внешнего изменения подтверждённого Chrome=true на false attach и sync возвращают 2, а verify сообщает расхождение. Новая сверка пары — `automation/campaign/coordinator.ts:783`. Отдельный случай ошибочной атрибуции более поздней операции рассмотрен в F1-I01. |
| C2-S06 | ADDRESSED | После подтверждённого pass, позднего blocked без записи и внешнего изменения прежней галочки verify указывает расхождение Chrome. Выбор последней записи с подтверждённым intent находится в `automation/campaign/coordinator.ts:1104`. |
| C2-S07 | ADDRESSED | После штатного blocked-only close подмена независимого review на `{}` даёт verify=2 и «Сохранённое независимое ревью изменилось». Проверка digest теперь выполняется для любой волны с опубликованным agent doc в `automation/campaign/coordinator.ts:1115`. |
| C2-CODE-I04 | ADDRESSED | У кампанийного SM-0029 удалено обязательное поле sourceUuid. Отдельно повторён штатный тест standalone — 1 pass, 5 assertions. Журнал опубликован, пара deferred, PATCH отсутствует. Обязательность проверяется в `automation/catalog/entries.ts:35`. Отдельная регрессия для явно указанного UUID исходной записи разобрана в F1-I02. |

## Новые Important

**C2-F1-I01. Replay принимает вытеснение парой из прежней авторской редакции.** `automation/runner/publish-run.ts:854`, `:857`, `automation/campaign/coordinator.ts:761`, `:763`. У SM-0029 сохранён корректный снимок редакции A. Затем автор изменил 3288 до B, кампания приняла B через claim/register. SHA исполняемого дерева, файл, UUID и владелец сохранены. Кампанийный run из свежего снимка B подтвердил Chrome=true. Позднее standalone publisher штатно опубликовал Chrome=false из run, который использовал закреплённый снимок A. Оба v2-архива, квитанции, времена, журналы и текущий SHA подлинны в пределах fixture. После этого attach прежнего прохода B вернул код 0 и `problems:[]`; у verify также пустой список проблем, в 3282 осталось false.

Новый reader находит successor в истории и проверяет его применимость к файлу и SHA через `currentProblem`. Переданный кампаниями guard замкнут на архив B. В итоге решение `newer:true` принимает результат A за применимое вытеснение B. Это ошибка подтверждения в replay и audit. False уже был записан standalone. В этом опыте повторный attach не записывал поле и не закрывал волну. Кампанийный reader должен потребовать привязку точного вытесняющего архива к той же текущей авторской редакции и владельцу. При расхождении достаточно выдать конфликт без записи. Позитивный случай с более поздним результатом той же авторской редакции на новом одобренном SHA должен продолжать проходить.

**C2-F1-I02. Новый валидатор свежего каталога пропускает явно некорректный sourceUuid у записей tests.** `automation/catalog/entries.ts:22`, `:34`, `automation/runner/publish-run.ts:409`, `:430`. В изолированной копии реального исторического SM-0001 к записи `tests` добавлено только поле `sourceUuid: ""`. Изменённый каталог зафиксирован в локальном Git; v2 и verified исходник ссылаются на соответствующий полный SHA. На Fix1 прямой standalone publisher записал один результатный PATCH и вернул Chrome `confirmed`. Для контроля повторён ровно тот же опыт с исходным C2 publisher, восстановленным обратным применением дельты. Его SHA-256 `049fc7f2a8bfddfbdcd7f294cb331ffdad3c4c22019323ad00b408fbd4b9855b` совпал с прежним манифестом. Контроль дал `deferred` и ноль PATCH.

Историческим строкам разрешено отсутствие свойства. До Fix1 при наличии свойства проверялись формат и однозначность UUID. В новом валидаторе обязательное поле проверяется только у `campaignTests`, а при чтении файла пустая строка пропускает сверку привязки. Сохранить прежнюю проверку для явно заданного UUID в любой группе и обязательность для кампанийных записей. Достаточно оставить некорректный факт наблюдением до исправления каталога. Результат контрольной проверки изолирует регрессию внутри рассматриваемой дельты.

## Проверки и область

- Независимая временная копия [семи исходных контрпримеров](task-7c2-spec-review-evidence/c2-counterexample.test.ts) дополнена только двумя случаями из приложения. Команда `R7_NO_DOTENV=1 BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 bun --no-env-file test <fixture>/rereview.test.ts -t 'SPEC |FIX1-R'` на Bun 1.4.4 дала **7 pass / 2 fail / 42 assertions**, 7.57 с. Каждое падение проверяет ожидаемую защиту. Ещё два узких прогона прошли — исходный C2 publisher на F1-I02 (1/3 assertions) и штатный CODE-I04 на Fix1 (1/5 assertions).
- Прочитаны бриф, Fix1 appendix отчёта, полный delta и манифест. Команды `git rev-parse HEAD` и `shasum -a 256` подтвердили базу и оба review hash. Широкий набор уже имеет 278 pass / 0 fail / 3068 assertions, 15 файлов и typecheck exit 0. [Отчёт](task-7c2-report.md) · [Лог широкого набора](task-7c2-fix1-service.log)
- Предмет ревью ограничен дельтой Fix1 и ранее указанными восемью замечаниями. C2-S08/CODE-M01 про snapshot-check остаётся отложенным Minor. Все исполнения использовали временные каталоги, локальный Git, синтетическое доказательство и транспорт Juxt в памяти. Исходники worktree, реальные кампании, аккаунты, браузеры, SUT и внешние сервисы в ходе review не изменялись. Коммит отсутствует.

<details>
<summary>Два новых воспроизведения для приложения к семи архивным случаям</summary>

```ts
test('FIX1-R optional sourceUuid in an explicitly bound original row',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {git}=await currentFixtureGit(f);
  const publisher=await import(join(f.root,'automation/runner/publish-run.ts'));
  const catalog=JSON.parse(readFileSync(join(f.root,catalogPath),'utf8'));
  const entry=catalog.tests.find(item=>item.id==='SM-0001');
  entry.sourceUuid='';
  writeFileSync(join(f.root,catalogPath),JSON.stringify(catalog));
  git('add','-f','--',catalogPath);
  git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','broken declared UUID on an original ID');
  const ledger=f.state();
  Object.assign(ledger.waves[0].rows[0],{testId:entry.id,file:entry.file,registryUuid:entry.registryRowId});
  writeFileSync(join(f.directory,'waves.json'),JSON.stringify(ledger));
  const run=currentRun(f,git('rev-parse','HEAD'),fixtureSnapshot(f),1000,[entry.id],['chrome']);
  const outcome=await publisher.publishSaved(run.dir,f.client);
  console.log('FIX1-R original UUID',JSON.stringify({pairs:outcome.pairs.map(p=>({id:p.id,state:p.state})),patches:resultWrites(f).length}));
  expect(resultWrites(f)).toHaveLength(0);
},20000);
test('FIX1-R superseding archive has different source revision',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f);
  const sourceA=fixtureSnapshot(f);
  const col=f.client.tables.input.schema.columns.find(col=>col.name==='Описание').id;
  f.input().data[col]='NEW SOURCE B (same executable bytes)';
  const revision=compareCampaignInput(f.baseline,f.client.tables.input).changedRevisions.find(x=>x.sourceUuid===f.uuid).after;
  expect((await f.execute({action:'claim',source:f.uuid,kind:'smoke',revision})).code).toBe(0);
  expect((await f.register()).code).toBe(0);
  const current=currentRun(f,sha,fixtureSnapshot(f,500),1000,[f.id],['chrome']);
  expect((await attach(f,current)).problems).toEqual([]);
  const stale=currentRun(f,sha,sourceA,2000,[f.id],['chrome'],'failed');
  const publisher=await import(join(f.root,'automation/runner/publish-run.ts'));
  const standalone=await publisher.publishSaved(stale.dir,f.client);
  console.log('FIX1-R stale confirmed',standalone.pairs.map(p=>p.state));
  expect(standalone.pairs[0].state).toBe('confirmed');
  const replay=await attach(f,current);
  const audit=await f.execute({action:'verify'});
  console.log('FIX1-R supersession',JSON.stringify({replay:replay.code,errors:replay.problems,audit:audit.problems,chrome:f.registry().data[currentColumns.chrome]}));
  expect(replay.problems.length).toBeGreaterThan(0);
},20000);
```

```text
FIX1-R original UUID {"pairs":[{"id":"SM-0001","state":"confirmed"}],"patches":1}
FIX1-R stale confirmed [ "confirmed" ]
FIX1-R supersession {"replay":0,"errors":[],"audit":[],"chrome":false}
 7 pass
 2 fail
 42 expect() calls
Ran 9 tests across 1 file. [7.57s]
```

</details>



---

# T7C2 · независимое scoped code re-review Fix1

**Вердикт — REQUEST CHANGES.** Восемь исходных Critical/Important исправлены для предъявленных случаев. Новая проверка выявила один Important в добавленной ветви подтверждения более позднего исполнения. Кампания может обнаружить несовпадение авторской редакции этого исполнения при прямом attach, а затем сообщить успех по тому же сохранённому полю при replay предыдущей операции.

База C1 — `7b4c9a89e403dd8f1158258aaeb9a01f4a4046e6`. Предыдущий полный патч — `461819164b52c594ade357e80597e41040639c57bdd549154e779b30f44236c6`. Новый полный патч — `ece1768231192009db121375bfbf73fec9d2421ce2f93f8db63cc66593e537e9`, восемь путей, 141473 байта. Проверенная delta — `40dd816dc951ec2a814798647811ccac4d81f51b93e13332d83db68c015f275b`, пять путей, 37894 байта. Повторный shasum обоих патчей совпал с манифестами. Охват — Fix1 относительно первого ревью. [Отчёт исполнителя](task-7c2-report.md) · [Манифест контроллера](task-7c2-controller-fix1-manifest.json)

## Исходные замечания

| ID | Статус | Подтверждение на Fix1 |
| --- | --- | --- |
| CODE-C01 / S01 | ADDRESSED | `coordinator.ts:583` проверяет наличие обязательных ссылок, `:608` сверяет итоговое включение. В независимой фикстуре после replay осталось две связи, дополнительных PATCH — 0. В штатном наборе есть варианты с подтверждённым terminal и потерянным ответом. |
| CODE-C02 / S02 | ADDRESSED | `publish-run.ts:466` требует точного времени 3288 и 3282. При разновременном снимке независимая фикстура получила ноль текущих записей, отказ закрытия и «В работе». |
| CODE-I01 / S04 | ADDRESSED | `coordinator.ts:976` удерживает не подтверждённый ответом Git PATCH при уже установленной ссылке. Подстановка метаданных требует оба снимка (`publish-run.ts:839`). Фикстура сдвинула метку после потери ответа. В итоге `gitChange.after` остался пуст, статус «В работе». |
| CODE-I02 / S05 | ADDRESSED | `coordinator.ts:777` перечитывает выбранные пары settled receipt. В исходном независимом случае после чужого изменения true → false sync вернул код 2 и причину расхождения. Штатный позитивный тест на новый checkout SHA и действительный поздний факт прошёл. В ветви supersession найден отдельный случай ниже. |
| CODE-I03 / S06 | ADDRESSED | `coordinator.ts:1104` выбирает фактическую запись по подтверждённому intent. После позднего blocked и изменения старого поля независимый verify вернул ошибку по нужным ID/браузеру. |
| CODE-I04 | ADDRESSED | `publish-run.ts:409` применяет канонический validateCatalog к свежим байтам. Независимая фикстура на чистом checkout без обязательного campaign sourceUuid получила отложенную пару и ноль PATCH. |
| S03 | ADDRESSED | `coordinator.ts:753` проверяет зарегистрированную строку в owner guard через общую `readRegisteredRegistryRow` (`:951`). Штатная направленная фикстура с чужим ожиданием прошла, оставив его без результатной записи. |
| S07 | ADDRESSED | `coordinator.ts:1115` проверяет исходный файл и digest ревью каждой волны с опубликованным agent doc, включая старые ledger без currentClose. Направленный blocked-only тест с изменённым файлом ревью прошёл. |

## Новое замечание в Fix1

**C2-F1-CODE-I01 · Important.** В `automation/runner/publish-run.ts:853–858` кандидат на вытеснение берётся из истории реальных квитанций. У него проверяются план, UUID, браузер, исходник и Git-редакция. Участник и его авторская редакция переданы в guard только с исходным `info` (`automation/campaign/coordinator.ts:761`), а `newer:true` завершает проверку без допуска кампанией фактически выбранного позднего архива. В `coordinator.ts:763` этого признака достаточно для успешного replay. Даже квитанция позднего исполнения, которую кампания уже пометила deferred из-за прежней редакции 3288, сохраняет ранее выполненный standalone intent.

1. Зарегистрирован SM-0029. Сохранён снимок авторской редакции A. Затем кампания штатно приняла редакцию B при прежних байтах теста, registry UUID и полном Git SHA.
2. Исполнение B в Chrome на снимке B прошло и записало true. Позднее исполнение Chrome использовало сохранённый снимок A, упало и штатным standalone publisher записало false. Обе операции имеют свои подлинные для фикстуры полные журналы и подтверждённые записи.
3. При attach поздней операции сама кампания вернула код 2 и «Снимок исполнения не подтверждает текущую авторскую редакцию». Следующий attach исходного архива B вернул **0, problems=[]**. Read-only verify открытой волны вернул **2, problems=[]**. Оба сохранили false и число PATCH. Ошибка проявляется в результате сверки, до терминальной записи дело не доходило.

При принятии `newer` в кампании сверять **архив самой поздней операции**, включая его пару снимков и актуальную авторскую редакцию участника. Когда владельцу не удаётся подтвердить её применимость, вернуть расхождение, сохранив фактическую историю поля. Сохранить положительный случай повторной сверки после действительного более позднего результата на новом checkout SHA. Новых Critical/Minor в пределах delta не выделено. Прежняя CODE-M01/S08 о подписи snapshot-check оставлена итоговому ревью.

## Направленные проверки

- Исходные шесть независимых воспроизведений из архивной фикстуры, исполненные по её README, — **6 pass / 0 fail / 27 assertions**, 5.95 с. [Фикстура и инструкция](task-7c2-code-review-evidence/README.md)
- `R7_NO_DOTENV=1 BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 bun --no-env-file test ./automation/checks/campaign-publication.test.ts -t 'C2 fix1 foreign registry|C2 fix1 blocked-only|C2 fix1 replay recognizes'` — **3 pass / 0 fail / 19 assertions**, один файл, 1.50 с. В первой попытке путь без начального `./` Bun распознал как фильтр и также попытался загрузить две архивные копии тестового файла. Их инициализация завершилась ошибкой отсутствующей fixture-зависимости dotenv. Точный путь выше ограничил повтор одним файлом.
- Новая независимая проверка ниже добавляется в конец **временной** копии review.test.ts из той же инструкции и запускается с `-t FIX1-REREVIEW`. Результат — **0 pass / 1 fail / 11 assertions**, 1.16 с. Прямая проверка подтверждает расхождение даже после явного отказа кампании по позднему архиву.
- Для полного набора использованы результаты исполнителя — **278 pass / 0 fail / 3068 assertions**, 15 файлов, typecheck 0. Широкого повтора не было. Работа включала чтение delta и локальные fixtures с синтетическими фактами процесса, исходника и редакции. Исходники и реальные сервисы не менялись.

```ts
test('FIX1-REREVIEW successor snapshot belongs to previous manual revision',async()=>{
  const f=await fixture(1,true);
  await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f);
  const oldSnapshot=fixtureSnapshot(f);
  const desc=f.client.tables.input.schema.columns.find(col=>col.name==='Описание')!.id;
  f.input().data[desc]='Новая редакция после первого экспорта';
  const revision=compareCampaignInput(f.baseline,f.client.tables.input).changedRevisions.find(x=>x.sourceUuid===f.uuid)!.after;
  expect((await f.execute({action:'claim',source:f.uuid,kind:'smoke',revision})).code).toBe(0);
  expect((await f.register()).code).toBe(0);
  const approved=currentRun(f,sha,fixtureSnapshot(f,1000),2000,[f.id],['chrome']);
  expect((await attach(f,approved)).problems).toEqual([]);
  const stale=currentRun(f,sha,oldSnapshot,3000,[f.id],['chrome'],'failed');
  const publisher=await import(join(f.root,'automation/runner/publish-run.ts'));
  const published=await publisher.publishSaved(stale.dir,f.client);
  expect(published.deferred).toEqual({});
  expect(f.registry().data[currentColumns.chrome]).toBe(false);
  const rejected=await attach(f,stale);
  expect(rejected.problems.join(' ')).toContain('авторскую редакцию');
  const writes=f.client.writes.length;
  const replay=await attach(f,approved);
  const audit=await f.execute({action:'verify'});
  console.log('stale supersession', rejected.code, rejected.problems, replay.code, replay.problems, audit.code, audit.problems);
  expect(f.client.writes.length).toBe(writes);
  expect(replay.problems.length).toBeGreaterThan(0);
},20000);
```


---

# T7C2. Повторное ревью соответствия после Fix2

**Вердикт — ACCEPTED в границах Fix2.** F1-I01 / F1-CODE-I01 и F1-I02 исправлены. В дельте новых замечаний Critical, Important и Minor не выявлено. Независимый повтор обоих контрпримеров прошёл. Подмена байтов вытесняющего архива во время readback также была обнаружена.

База — принятый C1 `7b4c9a89e403dd8f1158258aaeb9a01f4a4046e6`, предыдущая проверенная версия — `ece1768231192009db121375bfbf73fec9d2421ce2f93f8db63cc66593e537e9`. Полная версия Fix2 — девять путей, 150930 байт, SHA-256 `783f5df72ed4e097d9a4b4f7e6e77a5bacbe7dbf7e26649f3e0be7096ded9582`. Проверенная дельта — пять путей, 18719 байт, SHA-256 `bd7097abe4ecece5cd447405d2dc5c72698b9c778ac97ba6b6c9ed0de01fe402`. [Полная версия](task-7c2-fix2-source.diff) · [Дельта](task-7c2-fix2.diff) · [Манифест контроллера](task-7c2-controller-fix2-manifest.json)

## Проверенные замечания

| ID | Статус | Результат |
|---|---|---|
| C2-F1-I01 / C2-F1-CODE-I01 | ADDRESSED | После приёма критериев B текущий pass SM-0029 подтверждён в кампании. Более поздний standalone failed на том же SHA и копии исходного снимка A записал Chrome=false и получил свою квитанцию. Теперь replay выдаёт код 2 и указывает, что снимок исполнения не подтверждает текущую авторскую редакцию. Verify обнаруживает такое же расхождение. Галочка осталась false. В штатных направленных тестах подтверждены и явный отказ attach архиву A, и положительное вытеснение актуальной парой на новом SHA. |
| C2-F1-I02 | ADDRESSED | При явно заданном `sourceUuid: ""` у оригинального SM-0001 независимый вызов standalone publisher вернул пару `deferred` и сделал ноль результатных PATCH. Штатный положительный контроль с отсутствующим свойством допустил ровно один PATCH. Каталожные случаи проверили пустую строку, null, ошибочный формат и дубли между исходными и кампанийными записями. |

При выборе более позднего факта reader находит предоставившую его квитанцию по самой записи пары. Затем перечитывает полный журнал, вызывает guard с результатом этой операции, повторно читает схему/строку и сверяет operationId, исходные result/report SHA-256, квитанцию и свежий каталог. Кампанийный guard сверяет переданный снимок, авторскую редакцию, зарегистрированные поля, живого владельца и файл. Привязка операции и проверка владельца находятся в `automation/runner/publish-run.ts:855`, `:862`, `:870` и `automation/campaign/coordinator.ts:749`, `:761`.

В обоих разделах каталога каждое явно указанное свойство sourceUuid проходит проверку формата, нижнего регистра и общей уникальности. Для campaignTests отдельно проверяется обязательное наличие. Извлечённый из файла UUID сопоставляется с объявленным значением. Владельцы проверок — `automation/catalog/entries.ts:35`, `:43` и `automation/runner/publish-run.ts:430`.

## Команды и границы

- `git rev-parse HEAD` и `shasum -a 256` подтвердили базу и оба review hash. Прочитаны все пять изменённых путей дельты, её манифест и приложение Fix2 к [отчёту](task-7c2-report.md).
- Два исходных контрпримера из [первого повторного ревью](task-7c2-spec-rereview-1.md) запущены без изменения проверок поверх зафиксированного worktree. Команда `R7_NO_DOTENV=1 BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 bun --no-env-file test <fixture>/rereview.test.ts -t 'FIX1-R'` дала **2 pass / 0 fail / 11 assertions**, 1.218 с. Оба случая на Fix1 ранее завершались RED.
- Дополнительная проверка привязки байтов использовала два корректных Chrome-архива одного участника с одинаковыми критериями и SHA. На втором чтении документа более поздней операции временный транспорт дописал строку в её локальный `report.md`, оставив `result.json` и квитанцию прежними. Повтор старого attach вернул 2 с явным сообщением о нарушенной привязке publication.json. Дополнительных PATCH было ноль. Та же команда с `-t 'FIX2-R'` дала **1 pass / 0 fail / 9 assertions**, 0.919 с. Точный дополнительный случай приведён в приложении.
- Предоставленные адресные результаты Fix2 — 7 pass / 61 assertion. Итоговый затронутый набор — 210 pass / 2231 assertions в семи файлах, typecheck exit 0. [Адресный лог](task-7c2-fix2-directed-green.log) · [Сервисный лог](task-7c2-fix2-service.log) · [Typecheck](task-7c2-fix2-typecheck.log)
- Восемь прежних исправлений приняты в первом повторном ревью. Отложенный C2-S08/CODE-M01 про текст snapshot-check остаётся в очереди финального ревью. Испытания Fix2 использовали временные каталоги, локальный Git, синтетические browser/source/revision facts и транспорт Juxt в памяти. Внешняя приёмка и реальное исполнение продуктовых пар остаются отдельными этапами. Исходные файлы worktree сохранены, коммит ревью отсутствует.

<details>
<summary>Проверка подмены локального отчёта вытесняющей операции</summary>

```ts
test('FIX2-R exact successor bytes change during readback',async()=>{
  const f=await fixture(1,true); await f.open(); await f.claim(); await f.register();
  const {sha}=await currentFixtureGit(f);
  const old=currentRun(f,sha,fixtureSnapshot(f),1000,[f.id],['chrome']);
  expect((await attach(f,old)).problems).toEqual([]);
  const newer=currentRun(f,sha,fixtureSnapshot(f,1500),2000,[f.id],['chrome']);
  expect((await attach(f,newer)).problems).toEqual([]);
  const newerId=f.state().waves[0].runs.find(r=>r.operationId===newer.result.operationId).docId;
  let reads=0;
  const amount=f.client.writes.length;
  f.client.beforeReadReport=report=>{
    if (report.id===newerId && ++reads===2) {
      const file=join(newer.dir,'report.md');
      writeFileSync(file,readFileSync(file,'utf8')+'\nchanged\n');
    }
  };
  const replay=await attach(f,old);
  console.log('FIX2-R bound bytes',JSON.stringify({reads,code:replay.code,problems:replay.problems,additionalWrites:f.client.writes.length-amount}));
  expect(reads).toBeGreaterThanOrEqual(2);
  expect(replay.code).toBe(2);
  expect(replay.problems.join(' ')).toMatch(/привязк|изменил/i);
  expect(f.client.writes).toHaveLength(amount);
},20000);
```

</details>


---

# T7C2 · независимое code re-review Fix2

**Вердикт — ACCEPT.** Оба замечания Fix1 закрыты. В пределах проверенной delta новых Critical, Important и Minor не выявлено. Независимый пример, на котором Fix1 принимал чужую авторскую редакцию, теперь возвращает расхождение при replay и при verify.

Проверена delta от полного патча Fix1 `ece1768231192009db121375bfbf73fec9d2421ce2f93f8db63cc66593e537e9` — пять путей, 18719 байт, SHA-256 `bd7097abe4ecece5cd447405d2dc5c72698b9c778ac97ba6b6c9ed0de01fe402`. Полный Fix2 от C1 `7b4c9a89e403dd8f1158258aaeb9a01f4a4046e6` — девять путей, 150930 байт, SHA-256 `783f5df72ed4e097d9a4b4f7e6e77a5bacbe7dbf7e26649f3e0be7096ded9582`. Обе суммы независимо сверены с манифестами. [Delta](task-7c2-fix2.diff) · [Манифест контроллера](task-7c2-controller-fix2-manifest.json)

## Замечания Fix1

| ID | Статус | Проверка |
| --- | --- | --- |
| F1-I01 / C2-F1-CODE-I01 | **ADDRESSED** | В `automation/runner/publish-run.ts:855` reader выбирает квитанцию, фактически поставившую поздний факт. Он сверяет ID, UUID, профиль, текущую применимость и полный журнал. В строке 862 guard получает результат самого позднего архива. `automation/campaign/coordinator.ts:750` сверяет его operationId с priorRuns и его снимок 3288 с принятой авторской редакцией. Также проверяются зарегистрированные поля, живой владелец и файл. Перед признанием вытеснения publisher повторно читает строку и схему, привязывает архив по обоим SHA-256 и operationId, сравнивает всю квитанцию и проверяет свежий каталог. На исходной независимой фикстуре прямая попытка attach старой редакции, replay утверждённого результата и verify вернули код 2 и конкретную причину по авторской редакции. Число PATCH сохранилось. Положительный случай новой Git-редакции с действующим снимком прошёл. |
| F1-I02 | **ADDRESSED** | `automation/catalog/entries.ts:35` проверяет наличие собственного свойства sourceUuid, формат, канонический регистр и уникальность по всем объявленным историческим и кампанийным UUID. В строке 43 свойство обязательно у campaignTests. `automation/runner/publish-run.ts:430` сравнивает объявленный UUID с исходником. При пустом явно объявленном UUID исторического SM-0001 standalone publisher оставил журнал и не выполнил PATCH. При отсутствии свойства историческая пара штатно записалась. Тесты каталога также подтвердили отказ при null, неверном формате и дублях внутри и между группами. |

## Независимая проверка

Запуски использовали `R7_NO_DOTENV=1 BUN_RUNTIME_TRANSPILER_CACHE_PATH=0` и Bun 1.4.4.

- Временная копия архивной fixture собрана по README первого ревью. Добавлен точный блок TypeScript из Fix1 re-review. Команда `bun --no-env-file test "$review_dir/automation/checks/review.test.ts" -t FIX1-REREVIEW` дала **1 pass / 0 fail / 11 assertions**, 1.08 с. Это исходный RED прошлого раунда. [Основа fixture](task-7c2-code-review-evidence/README.md) · [Случай Fix1](task-7c2-code-rereview-1.md)
- `bun --no-env-file test ./automation/checks/campaign-publication.test.ts ./automation/checks/catalog.test.ts -t 'C2 fix1 replay recognizes|C2 fix2 standalone historical binding|C2 fix2 explicitly declared UUIDs|C2 fix2 declared UUIDs'` дал **5 pass / 0 fail / 27 assertions**, два файла, 1.83 с.
- Лог исполнителя содержит **210 pass / 0 fail / 2231 assertions**, семь файлов, 59.53 с. По отчёту typecheck завершился с кодом 0. Приняты результаты предшествующего re-review для восьми первоначальных замечаний. Отложенная Minor S08/CODE-M01 про подпись snapshot-check относится к итоговому ревью. [Сервисный лог](task-7c2-fix2-service.log) · [Отчёт](task-7c2-report.md)

Работа ограничена исходной delta, локальными fixtures и читающей сверкой. Реальные Juxt, SUT, аккаунты, браузеры, сетевой Git и продуктовые исполнения в доказательства этого ревью не входят. Положительные факты процесса, исходника и редакции синтетические. Все запущенные проверки завершились, временная копия независимого теста удалена.


---

# T8 N1. Независимое ревью соответствия сборки

**Вердикт — CHANGES REQUIRED.** Найден один блокер. На case-insensitive томе macOS helper может разместить образ, полный манифест и ожидаемые digest в каталоге, доступном через writable data target. Положительная приёмка с отдельным временным store прошла штатно.

## P1. Сравнение путей не гарантирует отделения store от auth и runs

В `automation/native/verified.py:365–373,399–402` helper разрешает символьные ссылки через `Path.resolve()`, затем сверяет отношение путей через `store.is_relative_to(target)` до создания store. У `PosixPath` в macOS это лексическое сравнение с учётом регистра. На томе с регистронезависимым поиском два написания одного существующего каталога могут дать разные строки даже после `resolve()`. В результате внутренний каталог проходит проверку и создаётся с правами 0700. По завершении сборки `pending.rename(destination)` публикует туда все три файла. Это нарушает явное требование § 1.3 хранить полный манифест и ожидаемые digest вне writable результатов. В силу прав одного и того же пользователя режим 0700 сохраняет доступ через data target. [Требование](task-8-native-build-brief.md) · [Уточнение по обоим data root](task-8-native-build-preflight.md)

Проверил системным `/usr/bin/python3 -IB` в собственном пустом каталоге на macOS arm64. Два варианта написания существующей директории дали `samefile=True`, равенство разрешённых путей дало `False`, а для ещё не существующего дочернего пути использованный в коде предикат дал `False`. Исходя из кода этого достаточно для пропуска проверки. Журнал записан до штатного удаления временного каталога. [Результаты проверки файловой системы](task-8-native-build-spec-review-paths.log)

Для закрытия P1 следует сопоставить существующие предки разрешённого пути назначения с идентичностью обоих физических каталогов (например, через `samefile` или пары `st_dev/st_ino`) до создания отсутствующей части пути. В регрессионном тесте на томе с case-insensitive lookup иной регистр существующего data target и новое имя вложенного store должны давать отказ до создания store и квитанции. Соседний каталог должен оставаться допустимым.

## Остальные требования N1

| Требование | Что проверено |
| --- | --- |
| Полный SHA, дерево и архив | `verified.py:115–169,202–237,413–418` привязывает commit/tree, пути, типы, исполняемость, байты и сырые цели ссылок к Git. Проверяет полный набор tar до извлечения, коллизии на staging и итог на диске. Функция `verify_links` проверяет внутренние цепочки. Два коммита с изменившимся helper при одном spec, изменения в checkout, преобразованный и пропавший tracked файл проверяются в host fixture. |
| Каталог | `verified.py:172–192` проверяет уникальность ID и путей в обоих массивах, каталог роли и SHA обычного файла из Git blob. В проверенном кандидате 357 записей. Это привязка входных файлов сборки. |
| Frozen install | `verified.py:266–312,394–419,433` сверяет host pin, committed config/pin, копию и версию Bun до установки, использует свой HOME/tmp/cache, проверяет exit и байты lock, три канонических пути и версии пакетов, учитывает внутренние aliases и проверяет собранное дерево. Host fixture проверяет ошибки child/lock/pin/link. Реальная frozen-установка на кандидате установила 105 пакетов. |
| Содержимое образа | `verified.py:240–263,341–352,420–459` собирает эталон из проекта, зависимостей, Bun и двух прямых readlink. Обход через lstat не спускается в data roots. На собственном UDRO проверяются read-only/case-sensitive lookup, устройство и всё перечисление под payload. Фикстуры ловят лишний/утраченный файл, изменение исполняемости и data link. |
| Квитанция и уборка | `verified.py:323–338,355–362,376–391,435–477` сверяет image-path, mountpoint и device для detach, удерживает scratch при неподтверждённой уборке. После detach и повторного хеша образа публикует запись атомарным rename внутри выбранного store. Квитанция содержит требуемые хеши, commit/tree, pins и data targets. Выбор местоположения store требует исправления P1. |

HEAD совпал с принятой C2 `43a2c3410a28fe844ac559e399e39aaf2528c81e`. При независимом чтении SHA-256 всех четырёх исходников совпали с манифестом, размер патча составил 42 031 байт, его SHA-256 — `3ed032f4aa88fdc065013fea09e3a2e5f02326aab9ea4dd646c8f63a7cb588a5`. Контроллер также сверил девять входов C2 и исходное состояние индекса. [Манифест исходников](task-8-native-build-source-manifest.json) · [Манифест контроллера](task-8-native-build-controller-manifest.json)

Предоставленные доказательства включают 8 успешных host-тестов и один opt-in skip, четыре изолированных mutation RED и отдельный успешный opt-in Darwin-тест за 15.221 с на кандидате `5dbb34f93339ee862757910d7111bfc42331c32b`. В нём сверены 5 799 entries payload, digest образа `46ab41fc45787c36311cc9f1ee345d47696aa929edaba6149a94286c2a2e23e6`. Штатная уборка удалила временные образ, полный манифест и store кандидата. Эти результаты относятся к N1; каноническая сборка принятой редакции и сведения о продуктовом запуске потребуют последующих этапов. При ревью использовались сохранённые результаты и отдельная локальная проверка свойств путей. [Отчёт автора](task-8-native-build-report.md) · [UDRO acceptance](task-8-native-build-acceptance.log) · [Mutation RED](task-8-native-build-boundary-red.log)


---

# T8 N1. Независимое ревью сборщика

**Вердикт — требуются исправления.** При допустимом написании пути на macOS сборщик может опубликовать образ и квитанцию внутри writable data. Ещё две проверки зависят от поведения staging и дочерних процессов.

| Приоритет | Код | Наблюдение и критерий исправления |
| --- | --- | --- |
| P1 | `automation/native/verified.py:365–372,399–402` | `data_targets` проверяет вложенность через `store.is_relative_to(target)` после `Path.resolve()`. Системный Python на этой машине сохранил разное написание одного физического каталога на регистронезависимой ФС. `samefile` вернул true, а проверка вложенного пути — false. Если путь для нового store использует такое написание предка auth или runs, helper пропускает его к mkdir и публикации. Образ, манифест и квитанция оказываются доступны через writable data. Проверять физическую идентичность существующих предков store с обоими target до создания каталогов, в том числе при ещё не существующем хвосте. Нужен отрицательный host-тест для этой ФС и положительный для соседнего store. |
| P2 | `automation/native/verified.py:299–311,349–352` | Имена каталогов трёх пакетов, их package.json и stock CLI проверяются через lookup в staging под /private/tmp. Здесь lookup допускает другой регистр. При расхождении регистра с фактическим именем эти проверки проходят и могут записать в receipt отсутствующий на case-sensitive образе корень. Mounted compare затем сравнивает фактические имена с манифестом, полученным из того же staging. На самом томе пакетные пути после сравнения уже не открываются. Проверять пути и package metadata на собственном case-sensitive томе либо проверять точные компоненты и разрешение aliases по перечню deps. Для host-теста достаточно разницы в регистре имени stock CLI или метаданных. На текущем кандидате ошибка расположения пакетов не наблюдалась. |
| P2 | `automation/native/verified.py:43–54,289–294,404` | При timeout subprocess.run завершает непосредственного ребёнка, а созданные им процессы могут пережить возврат BuildError и очистку staging. Системный Python через настоящий invoke запустил короткий локальный процесс с потомком. При возврате timeout маркера ещё не было, через секунду потомок успел записать его и самостоятельно завершился. При зависшем install это нарушает границу времени и очистки. Отслеживать группу принадлежащих вызову процессов при timeout и прерывании, завершать её перед удалением staging. Для hdiutil сохранять самостоятельную проверку и отсоединение принадлежащего сборке образа. |
| P2 | `automation/native/verified.py:380–391` | При совпадении digest с существующей непустой записью проверяется только тип каталога. Чтение build.json, manifest.json и image.dmg следует по ссылкам. Существующая запись с корректными на момент проверки байтами может таким образом получить успешное подтверждение, хотя её артефакты хранятся вне каталога записи и могут измениться независимо. Проверять обычный тип каждого из трёх файлов до сверки и отказывать при ссылках. Добавить тест повторной публикации для штатной и повреждённой существующей записи. |

Есть также пробел в регрессионной проверке ошибки установки. В `automation/checks/native-provenance-host.test.py:238–245` mock сам выбрасывает готовый BuildError с ожидаемым текстом. Этот тест сохранил бы зелёный результат при потере обработки ненулевого exit внутри настоящего invoke. Код сейчас проверяет returncode. Для проверки этой границы достаточно короткого локального процесса, возвращающего ненулевой exit, с проверкой ошибки и отсутствия квитанции.

## Граница проверки

Прочитаны требования N1, отчёт, оба манифеста и патч четырёх файлов. SHA-256 патча перепроверен, `3ed032f4aa88fdc065013fea09e3a2e5f02326aab9ea4dd646c8f63a7cb588a5`, база `43a2c3410a28fe844ac559e399e39aaf2528c81e`. Пустой индекс подтверждён через git diff --cached --name-only. По коду сверены Git-объекты и tar, полное перечисление payload, два data links, положительная проверка собственной пары image/mount/device, удержание pending при сбое detach и последовательность публикации после сверки digest.

Исходный журнал фиксирует успешный отдельный Darwin/arm64 build только для candidate `5dbb34f93339ee862757910d7111bfc42331c32b`, 105 пакетов, 5 799 записей payload. Эта проверка использовала обычный путь к отдельному временному store, штатные имена пакетов и штатное завершение installer. Четыре mutation RED относятся к каталогу, Git/archive, внешней dependency-ссылке и mounted manifest. Самостоятельно выполнены только две малые проверки системного Python с собственными временными файлами. Лог сохранён до их удаления. Потомок завершился, собственных mount или иных процессов не осталось. [Лог локальных проверок](task-8-native-build-code-review-checks.log) · [Журнал Darwin-кандидата](task-8-native-build-acceptance.log) · [Журнал mutation RED](task-8-native-build-boundary-red.log)


---

# T8 N1. Повторное ревью соответствия сборки, fix1

**Вердикт — APPROVED для N1.** Обязательное разделение приватного store и двух writable data targets теперь обеспечивается до создания каталогов. Три замечания P2 и пробел в тесте ненулевого exit устранены. В проверенной delta дополнительных нарушений требований N1 не обнаружено.

| Замечание | Основание для закрытия |
| --- | --- |
| P1. Расположение store | В `automation/native/verified.py:432–448,492–496` helper предварительно разрешает путь и собирает пары устройства и inode существующих предков, включая сам store. Он сверяет эти пары с физическими каталогами auth и runs до mkdir, в том числе при ещё не существующем хвосте. Это учитывает фактическую идентичность каталогов на case-insensitive томе. Независимый повтор двух целевых host-тестов в этом ревью прошёл на macOS без skip. Для обоих вариантов регистра создание первого отсутствующего каталога отклонено, для соседнего store получена квитанция. |
| P2. Имена пакетов и CLI | `verified.py:151–182,369–382` разрешает каждый компонент и сырые symlink targets по точным именам из deps inventory. Канонический корень пакета должен быть каталогом, package.json и stock CLI должны разрешиться в обычные файлы. Содержимое metadata и версия проверяются до упаковки. Три изменения регистра в тесте отклонены перед attach. Полное сравнение с case-sensitive mounted payload сохранено. |
| P2. Остановка группы при timeout и прерывании | `verified.py:57–123,472–485,565–568,597–608` запускает команду в собственной сессии, откладывает обработку прерывания при установлении владения, завершает группу до wait и проверяет её исчезновение с дедлайном. При неудаче подтверждения сохраняет scratch. Проверка принадлежности hdiutil mount и его штатный detach сохранены. Два host-теста с реальными parent/descendant проверяют исчезновение обоих PID после timeout и прерывания. |
| P2. Повторная публикация | `verified.py:452–471` при конфликте digest до чтения проверяет каталог назначения и lstat каждого из трёх артефактов. Повтор возвращает прежнюю квитанцию после сверки её байтов, байтов полного манифеста и digest образа. Host suite проверил три symlink с совпадающими байтами, каталог вместо файла и штатный повтор с обычными файлами. |
| Ненулевой exit установщика | В `automation/checks/native-provenance-host.test.py:240–251` короткий системный процесс завершается кодом 23 через настоящий invoke. Тест проверяет диагностируемый exit/stderr и отсутствие опубликованной квитанции. |

## Проверки и область решения

Независимо проверены совпадение хешей четырёх исходников с манифестом, чистый индекс и применимость полного патча в обратном направлении. HEAD — принятая C2 `43a2c3410a28fe844ac559e399e39aaf2528c81e`. Полный патч занимает 51 188 байт, SHA-256 `ea90ff2d98655f4b3cbca9bacc2ed8c443e76835192f38df2fcaeddd1f3b71d5`. Delta к исходному ревью меняет два файла, занимает 19 328 байт, SHA-256 `125842164510ca2524ce0c74836434963249178398e4492338f36bfc170a4302`. [Diff fix1](task-8-native-build-fix1-delta.patch) · [Манифест исходников](task-8-native-build-fix1-source-manifest.json) · [Манифест контроллера](task-8-native-build-controller-fix1-manifest.json)

Для P1 в ходе ревью выполнена команда ниже. Оба теста завершились успешно за 0.214 с. Положительный тест использует собственные fixture-границы установщика и hdiutil.

```sh
/usr/bin/env -i PATH=/usr/bin:/bin:/usr/sbin:/sbin \
  /usr/bin/python3 -IB automation/checks/native-provenance-host.test.py -v \
    HostBuildTest.test_store_rejects_case_alias_of_either_writable_root_before_mkdir \
    HostBuildTest.test_store_accepts_neighbor_of_writable_roots
```

Сохранённые журналы показывают исходный RED на девяти тестах (10 assertion failures, одна ошибка чтения типа файла), затем 16 успешных host-тестов и один gated skip. Отдельная реальная сборка прошла на Darwin arm64 за 18.454 с на кандидате `2eb4103c7edbcf334ddb85edf4780384d0f91f47`, с 105 установленными пакетами и 5 799 сверенными записями payload. Digest образа `798bc5939b0b730814cfce817386afe5d710cb1b5a403b0c41f85a91bec7c570`. Журнал относится к временному кандидату, образ отсоединён и удалён со store. Каноническая сборка принятой редакции, запуск Runner и продуктовые факты относятся к последующей приёмке. [RED](task-8-native-build-fix1-red.log) · [Host suite](task-8-native-build-fix1-host.log) · [UDRO acceptance](task-8-native-build-fix1-acceptance.log)


---

# T8 N1. Повторное ревью кода, раунд 1

**Вердикт — APPROVED для fix1 N1.** Закрыты один P1, три P2 и замечание к проверке ненулевого exit. Новых блокирующих замечаний в изменениях двух файлов нет. При независимом запуске девять адресных host-тестов прошли за 1,970 с без skip, exit 0.

| Замечание | Вывод по изменённому коду и проверке |
| --- | --- |
| P1. Размещение store | До mkdir сборщик сравнивает пары device/inode всех существующих предков разрешённого пути store с auth и runs. В обоих отрицательных случаях с разным регистром отсутствующий хвост не был создан. Соседний runs-neighbor прошёл. Перечисление данных auth и runs для проверки не требуется. |
| P2. Имена Playwright | Корни пакетов, путь к metadata и stock CLI разрешаются по точным компонентам inventory. Разрешение учитывает внутренние aliases, проверяет тип каждого промежуточного каталога и конечного объекта. Различие в регистре корня, package.json и cli.js отклонено до attach. |
| P2. Очистка после timeout и прерывания | Внешний процесс создаётся в собственной сессии. При отмене helper сигнализирует группе, ожидает непосредственного ребёнка и проверяет исчезновение группы. Ошибка подтверждения удерживает scratch. Для hdiutil остаётся отдельная проверка собственного mount. Оба теста с реальным Python-потомком подтвердили исчезновение родителя и потомка до продолжения, маркер не появился. |
| P2. Повторное чтение digest-записи | В ветке существующей записи lstat требует обычный файл для build.json, manifest.json и image.dmg до чтения содержимого. Отдельно проверяются байты квитанции, манифеста и SHA образа. Ссылки с идентичными данными и директория вместо манифеста получили отказ. Совпадающая штатная запись вернула прежнюю квитанцию. |
| Покрытие ненулевого exit | Короткий дочерний процесс возвращает 23 и пишет причину на stderr. Настоящий invoke передаёт код и причину в ошибку frozen install. Проверка подтверждает отсутствие выпущенной квитанции. |

Проверены полный fix1-патч, delta к исходному ревью, манифесты и приложение к отчёту. SHA-256 полного патча равен `ea90ff2d98655f4b3cbca9bacc2ed8c443e76835192f38df2fcaeddd1f3b71d5`, SHA-256 delta равен `125842164510ca2524ce0c74836434963249178398e4492338f36bfc170a4302`. Обратная проверка применения полного патча прошла. База C2 — `43a2c3410a28fe844ac559e399e39aaf2528c81e`. [Полный патч](task-8-native-build-fix1-source.patch) · [Delta](task-8-native-build-fix1-delta.patch) · [Манифест](task-8-native-build-fix1-source-manifest.json)

Для предыдущей реализации журнал адресного RED содержит 10 assertion failures и одну ошибку типа в девяти методах. На fix1 полный host-набор дал 16 pass и один opt-in skip. Отдельный Darwin/arm64 acceptance по журналу успешно собрал кандидат `2eb4103c7edbcf334ddb85edf4780384d0f91f47` с 105 пакетами, проверил 5 799 записей payload на UDRO и отсоединил образ. Время одного acceptance 18,454 с. Здесь область приёмки ограничена командой build. Для канонического коммита, запуска Runner и продуктовых результатов требуются собственные свидетельства. [RED](task-8-native-build-fix1-red.log) · [Host suite](task-8-native-build-fix1-host.log) · [Журнал кандидата](task-8-native-build-fix1-acceptance.log)


## T8 N2 initial independent review

Base `00701f5d920b133ae9a8e77e958aac2d2b111f36`; full patch `cd6d4677a8a9f2e7579c6c8b03653db059bfbc93d4c2c3e749dab409cb222ac9`. Independent Astra high spec and code review; both require fixes. These are initial findings, not final acceptance.

### N2 spec review

# Независимое ревью N2

**Соответствие спецификации — требуются исправления. Качество реализации — требуются исправления.** Обнаружены два случая потери сигнала, неполное восстановление после ошибки attach и пропущенный отрицательный контроль резолюции. Проверял базу `00701f5d920b133ae9a8e77e958aac2d2b111f36` и замороженный кандидат `5a8e584f1d6040043a9be0a4259819137daed17a`. SHA-256 патча равен `cd6d4677a8a9f2e7579c6c8b03653db059bfbc93d4c2c3e749dab409cb222ac9`. Сверил размер, режим и SHA-256 всех девяти файлов. Восемь файлов совпадают с манифестом редакции, на которой выполнена native-приёмка.

## Подтверждённое поведение

- Host проверяет идентичность образа, собственную пару device/mountpoint по hdiutil и ядру, удерживаемый fd, UDRO, readonly, отсутствие shadow, состав payload и прямые ссылки auth/runs. Допуск привязан к commit и project digest до discovery, выбранные пары проверяются до setup. См. `automation/native/verified.py:628`, `:752`, `:1057`, `automation/runner/run.ts:216`, `:234`. При корректно смонтированном томе цель detach сверяется с полученными парами, проверка чужого тома есть в `automation/checks/native-provenance-host.test.py:603`.
- Штатная оболочка и Playwright CLI получают абсолютный Bun, три одинаковых флага и прежнюю конфигурацию Runner. Рабочие кэши каждого CLI создаются заново. Координатор использует существующий загрузчик настроек с проверенным общим родителем auth/runs. Роли отбираются штатной подготовкой, diagnostic scrub выполняется до Bun. См. `run-tests:47`, `:60`, `automation/runner/native-execution.ts:135`, `:166`, `automation/runner/process.ts:9`, `automation/runner/preparation.ts:166`. Workers=1, retries=1 и последовательный вызов product сохранены в `automation/runner/run.ts:556`. Ветка RG-0179 сохраняет native block до Linux flock в `automation/runner/run.ts:427`. Изменений ручных кейсов, ID/UUID или правил классификации продукта в патче нет.
- Host сопоставляет два устойчивых ребра PID/PPID и birth с kernel executable и stock argv. Phase/test-list связывает CLI с UUID операции, запрос и ответ публикуются однократно. Разбор фаз отбрасывает служебные аннотации до архива, в сохранённую схему результат подтверждения не переносится. См. `automation/native/verified.py:824`, `:878`, `:1013`, `automation/runner/native-execution.ts:185`, `:201`, `automation/runner/run.ts:301`, `:360`, `:461`. В существующем владельце `automation/runner/browser-evidence.ts:118` confirmed остаётся null. В integration fixture это проверяется вместе с unknown в `automation/checks/native-provenance-host.test.py:1107`.
- В сохранённом журнале проверил девять запусков с повторившимся disk6. В строках 29, 31 и 33 `task-8-native-launch-acceptance.log` операции pass/retry/fail получили соответственно 2, 3 и 3 подтверждённых worker; строки 38–45 фиксируют конфликты блокировки, оба сигнала в активной фазе и смерть host. Для pass/retry/fail fixture проверяет факт записи ответа до результата и точное равенство подтверждений фактическим CLI/worker. См. `automation/checks/native-provenance-host.test.py:1062`, `:1100`. Успешная синтетическая операция подтверждает описанный WebKit scope. Тип браузера, классификацию отдельных попыток и production допуск этот отчёт не повышает.

## Существенные замечания

1. **Сигнал в ожидании host теряется в сохранённом результате.** В `automation/runner/run.ts:454` сигнал считывается один раз. После этого `:461` может до восьми секунд ждать ответа. При SIGINT/SIGTERM посередине ожидания `finishNativeLaunch` завершится по AbortSignal, но на `:462–466` в результат уйдут прежние signal=null и finished=true. Если фазы прошли, `automation/runner/run-result.ts:292`, `:372`, `:383` сохранят outcome=passed, exitCode=0. В то же время `run.ts:481` возвращает код 130/143. Это рассогласование возможно при обычном сигнале пользователем, без повреждённых записей. Считать состояние прерывания после ожидания, непосредственно перед построением результата и его диагностики. В проверке дать фазам завершиться, задержать ответ на созданный request, прервать координатор и сверить сохранённые signal/exitCode/outcome с кодом команды. Уже выполненные попытки сохраняют фактические статусы. Потеря host без сигнала в coordinator должна по-прежнему сохранять outcome выполненных тестов.
2. **Host может потерять след созданного устройства при неудачном attach.** `automation/native/verified.py:410` отбрасывает все записи hdiutil без совпадающего mount-point. На `:1089` такая таблица выглядит как отсутствие attachment. Если attach уже создал диск, но не смонтировал файловую систему, `:1091–1093` удаляют scratch. Вторая ветка той же ошибки восстановления — нечитаемый plist на запросе info: `:1094` не обрабатывает InvalidFileException (ValueError), поэтому scratch остаётся без cleanup.json. Две изолированные пробы вызвали настоящий `run` с фиктивными путями и подставной границей ОС. В первой таблица info содержала созданный диск и image-path без mount-point, kernel mounts были пусты. Получены BuildError, ноль detach, оставшееся устройство и удалённый scratch. Во второй info вернул InvalidFileException. Получены оставшиеся scratch и устройство, cleanup.json отсутствовал. Сопоставлять состояние до attach с наблюдениями после попытки; при недоказанном освобождении сохранять структурированную квитанцию с известными устройствами, состоянием и причиной, оставлять чужие и неоднозначные устройства без сигналов/detach. Записать отдельные проверки частичного attach и ошибки чтения таблицы. Действующий тест `automation/checks/native-provenance-host.test.py:603` моделирует том с известным mount-point.
3. **Сигнал самой host-команде в ходе штатного detach превращается в успех.** `automation/native/verified.py:1077` вычисляет возвращаемое значение до cleanup в finally. Во время detach обработчик на `:1137` записывает сигнал в список. По завершении cleanup список больше не читается. Изолированная проба с успешным coordinator вызвала production-обработчик SIGTERM из подставного detach: scratch удалён, `run` вернул 0. Закончить собственный cleanup и определить код команды с учётом зафиксированного сигнала непосредственно перед выходом. Если Runner уже вышел и сохранил результат, его завершённый продуктовый исход следует сохранить. Проверять отдельно сигнал в активной фазе, в ожидании подтверждения и в хвосте host после выхода coordinator.
4. **Нет отрицательной приёмки fallback на внешний пакет.** Предпроверка N2 требует явного отказа на внешнюю резолюцию. `automation/checks/native-provenance-host.test.py:820` готовит внешний каталог с bun и preload.cjs, `:1039` проверяет успешные резолюции. Внешнего пакета для этой проверки нет. Существующий N1-тест `:278` проверяет записи инвентаризации, а не действительную резолюцию из импортёра. Достаточна узкая synthetic-проверка: наблюдаемый выбор безвредного внешнего пакета на границе одного из проверяемых импортёров должен приводить к отказу до product execution. Отдельно проверяемая логика находится в `automation/runner/native-execution.ts:76` и `:154`. Полная матрица двух образов с прогретыми кэшами остаётся объёмом N3.

## Дополнительное замечание

- **Малое.** `automation/checks/native-provenance-host.test.py:933` читает каждый доступный start.json в общем /private/tmp до фильтрации по собственному образу и родителю процесса. При параллельной работе так читаются чужие одноразовые nonce, а посторонняя некорректная запись может сорвать fixture. Предпочтителен поиск собственного coordinator по прямому потомку созданного Popen и его kernel executable или целевое получение собственного control от harness. Проверки владения для detach и kill должны сохраниться.

## Границы проверки

Патч прочитан один раз. Смежные владельцы просмотрены для конкретных вопросов о signal/outcome, происхождении подтверждённой редакции, роли worker, последовательности фаз, синтаксисе raw JSON и поведении исходных data-target/detach helpers. Широкие suites не запускались. Три описанные модельные ситуации восстановления и сигналов проверены без настоящих mounts, работы с аккаунтами, сетевых запросов и Juxt. Исходники и Git не менялись.

Сверены строки 60–63 исходного RED, 59–61 журнала host (24 теста, два opt-in skip), отдельные журналы opt-in и строки 697–701 полной Bun suite (439 pass, 55 skip, один известный сбой fixture). Отдельно просмотрены строки 20–23 итоговой focused suite (11 pass). Результат полного прогона относится к восьмифайловой runtime-редакции; итоговый девятый файл добавляет копирование browsers.ts в тестовый fixture. Результаты реальных интеграций и cleanup здесь подтверждены предоставленными артефактами, повторные сборки не выполнялись. Production admission, persisted attempt proof и матрица warmed A/B ожидают позднейшей проверки.

### N2 code review

## Соответствие требованиям N2

**❌ Требуются исправления.** Нарушены требования к собственной очистке при неполном attach, изменении executable потомка и сигнале во время detach. В новом интервале ожидания подтверждения Runner может записать успешный результат прерванной операции. Проблемы воспроизводятся в модели доверенного хоста.

Проверен полный патч от N1 `00701f5d920b133ae9a8e77e958aac2d2b111f36` для временного кандидата `5a8e584f1d6040043a9be0a4259819137daed17a`. SHA-256 патча равен `cd6d4677a8a9f2e7579c6c8b03653db059bfbc93d4c2c3e749dab409cb222ac9`. Проверены размер, режим и SHA-256 каждого из девяти рабочих файлов. Номера строк ниже соответствуют этому патчу.

## Что подтверждено

- В `verified.py:628–681` полный commit и project digest открывают доступ к сборке. В `run.ts:234–239` Runner проверяет выбранные пары до блокировки и подготовки. В `native-execution.ts:154–163` отдельно проверена резолюция пакета от выбранного spec. Временная проба с единственным dummy-пакетом в каталоге-предке вернула «неверная резолюция теста».
- В `verified.py:752–762` обе границы запуска связывают FD, readonly, kernel mount table, image digest и assembled payload. В `verified.py:878–915` host проверяет PID координатора, фактического CLI, файл списка фазы и стабильные наблюдения worker. Лог synthetic acceptance подтверждает разные launchRef и соответствие PID для pass/retry/fail.
- `run-tests:54–62`, `process.ts:9–15` и `native-execution.ts:166–182` передают bundled Bun, pinned config и отдельные каталоги каждого CLI. Тест в `native-provenance-host.test.py:1086–1109` проверяет штатный worker, роли, состояние и отсутствие положительной source/revision при наблюдаемом запуске. Номер PID берётся из реального процесса. Операция и результаты по-прежнему принадлежат обычному Runner.
- `run.ts:428–433` сохраняет native block RG-0179. В `native-provenance-host.test.py:1143–1180` проверена одна блокировка в обе стороны и штатное завершение продуктового процесса по сигналам. Состояние принудительной гибели host проверено в строках 1182–1205.
- Отчёт и журналы согласуются по объёму. Host suite прошла 22 проверки с двумя opt-in skip. Реальный synthetic native и отдельный полный UDRO build прошли каждый по одной проверке. В полном Bun-прогоне runtime-кандидата было 439 pass, 55 skip и одно падение. После исправления test-only fixture журнал точного прогона показывает 11 pass. Финальный девятифайловый кандидат прошёл typecheck. Редакции и пропуски сохранены в отчёте исполнителя. Полная тёплая A/B-матрица, сохранённое доказательство конкретной попытки и канонический product admission относятся к следующим воротам.

## Блокирующие замечания (Important)

1. **После прерванного attach теряется след собственного неподтверждённого устройства.** `automation/native/verified.py:410–414, 1056–1060, 1089–1094`. Если `hdiutil attach` успел выделить device, но завершился ошибкой до возврата plist или до назначения mountpoint, `attached` остаётся `None`. Поиск только по совпадающему mountpoint исключает такую запись из таблицы. Проверка пустого каталога проходит, scratch удаляется, `cleanup.json` отсутствует. Изолированная граница ОС вернула один device того же image без mountpoint и ошибку attach. Результат вызова `run` был `BuildError; scratch=False; receipt=False`. Учитывать существовавшие до attach подключения и сохранять сведения о неоднозначном остатке. Снимать устройство только при доказанном владении. Проверить также вариант с ранее открытой чужой копией того же image.
2. **При смене executable уже известный живой потомок может исчезнуть из cleanup.** `automation/native/verified.py:834–839, 849–854, 978–986`. Начальная выборка фиксирует процесс-оболочку. Если затем он успешно выполняет exec, а его родитель выходит до следующей выборки дерева, поколение процесса сохраняется и следующий проход от coordinator его не найдёт. `live()` отбрасывает его из-за сменившегося executable. `stop_remaining()` получает пустой список и разрешает удалять каталоги запущенного процесса. Проверено на изолированной таблице процессов: после переподчинения и смены image `same generation still alive=True`, `live=[]`. Разделить проверку точного образа для provenance и учёт ресурсов для cleanup. Даже если политика сигналов требует прежнего executable, обнаруженное живое поколение с другим image должно остановить удаление и получить квитанцию.
3. **Сигнал в заключительном detach может оставить mount без квитанции либо вернуть exit 0.** `automation/native/verified.py:112–120, 1042, 1077, 1089–1104`. Внешний scope откладывает сигналы, но `invoke` поднимает `BuildInterrupted` при сигнале во вложенном интервале запуска команды. Обработчик ошибок очистки этот тип пропускает. Результат изолированной пробы для момента запуска detach: `BuildInterrupted; scratch=True; receipt=False`. Для SIGTERM в интервале ожидания detach host завершил очистку и вернул `0`, поскольку `return supervise(...)` вычислил значение до входа в finally. Провести ограниченную очистку, сохранить причину и путь при недоказанном снятии, затем выбрать итоговый код с учётом полученного сигнала. В проверке использовались собственный временный каталог, обработчик сигнала host и подставная граница detach.
4. **Сигнал во время нового ожидания подтверждения теряется при сохранении operation.** `automation/runner/run.ts:454–465, 468, 481`, `automation/runner/native-execution.ts:212–219`. Runner захватывает `signal` до `await finishNativeLaunch`. Если SIGTERM приходит сразу после публикации `request.json`, ожидание заканчивается по AbortSignal. При сохранении в `buildRunResult` всё ещё передаются прежние `finished=true` и пустой сигнал. Позже Runner возвращает 143, а успешные фазы могут оставить в архиве `passed` с кодом 0. Определять сигнал и диагностику прерывания непосредственно после финализации. Проверить совпадение exit и сохранённого статуса при контролируемой доставке сигнала в этот интервал. Сопоставление проверено в теле runPlan, включая строку, где сохраняется result.

## Неблокирующее замечание (Minor)

- `automation/native/verified.py:786–788` читает Darwin `pbi_xstatus` как `pbi_status`. В установленном SDK `sys/proc_info.h:59–64` смещения полей равны 4 и 8 соответственно. PID и PPID читаются с правильных смещений. При чтении структуры сравнить с 5 именно поле состояния. На этой системе отдельная проба с собственным завершившимся дочерним процессом уже получила `None`; воспроизводимого ложного подтверждения штатного запуска по этой причине не установлено.

## Границы проверки

Формат статуса и смещения проверены по системному заголовку. Для проверки взаимодействия с прежними владельцами просмотрены обрезанные патчем участки `invoke`, `owned_attachment`, `data_targets` и `runPlan`, а также валидация JSON-аннотаций в `run-result.ts`. Команды реального UDRO и полные suite не повторялись. Все дополнительные пробы работали на собственных временных данных либо таблицах ОС в памяти. Чтения приватных настроек, доступа к Juxt, сетевых запросов, изменений Git или исходников в ходе ревью не было.

**Качество кода — Needs fixes.** Нормальный запуск и граница N2/N3 подтверждены. Учёт ресурсов и сохранение статуса требуют исправления до принятия кандидата.


## T8 N2 independent fix1 re-review

All five original Important addressed; one new same-image concurrency cleanup regression requires fix2. Full e2049690, delta00841b00.

### N2 spec fix1

# Повторное ревью N2, раунд 1

**Соответствие спецификации — требуется исправление. Качество — Needs fixes.** Все четыре исходных замечания spec-review закрыты. Исправлен учёт собственного процесса после exec/reparent. В дельте появилась одна ошибка очистки при одновременных запусках одного образа.

Проверен кандидат `75c51ec676aa92775f6c71fa2690e246aed4fc97`, дельта `00841b009bae54cbaaada577da569c6ec9e25c63fa1e030eb5434cf61ac10642` от исходного frozen кандидата `5a8e584f1d6040043a9be0a4259819137daed17a`. Номера строк относятся к fix1.

## Вердикты по исходным замечаниям

1. **ADDRESSED — сигнал при ожидании подтверждения.** `automation/runner/run.ts:455–458` считывает abort после ожидания host, а `:469–477` повторно сверяет его после асинхронного построения результата, перед записью. В `automation/checks/native-provenance-host.test.py:1296–1338` координатор получает сигнал после появления request при остановленном синтетическом host. Оба завершённых теста и их попытки сохраняют passed. В `task-8-native-launch-fix1-final-acceptance.log:72,75` архивы содержат incomplete, finished=false и коды 130/143, совпадающие с кодом команды для SIGINT/SIGTERM. Отдельная проверка потери host сохранила фактический pass.
2. **ADDRESSED — неполный attach и нечитаемый plist.** Снимок перед attach берётся в `automation/native/verified.py:1160`. Новое устройство без точки монтирования приводит к сохранению receipt, включая снимки, известные пары и причину. Ошибки разбора info также оставляют квитанцию. Обработчики находятся в `:1073–1084`, `:1096–1104`, `:1122–1132`. В `automation/checks/native-provenance-host.test.py:741–783` проверены введённый частичный device, прежняя копия образа, ошибочный ответ attach и два типа исключения info. Недоказанного detach в этих случаях нет.
3. **ADDRESSED — сигнал во время штатного или прерванного detach.** `automation/native/verified.py:1186–1195` выбирает код выхода после cleanup. На ошибке вызова detach путь к квитанции сохраняется, возвращается код полученного сигнала. В `automation/checks/native-provenance-host.test.py:785–819` проверены exit 143, сохранность уже завершённой операции и квитанция при незавершённой очистке.
4. **ADDRESSED — фактический fallback на внешний пакет.** `automation/checks/native-runner-provenance.test.ts:152–183` проверяет реальный выбор dummy-пакета из node_modules предка, отказ `validateNativeSelection` и отсутствие маркера запуска spec. Это соответствует запрошенному отрицательному контролю на границе выбранного импортёра. Зафиксированы GREEN в `task-8-native-launch-fix1-final-bun.log:9` и падение при мутации guard в `task-8-native-launch-fix1-resolution-red.log:21`.
5. **ADDRESSED — exec/reparent из исходного code-review.** Обязанность очистить ранее наблюдённое поколение теперь определяется PID/birth. Перед каждым сигналом host повторно проверяет поколение. Изменение PPID или executable не снимает эту обязанность. Проверка provenance продолжает отдельно требовать наблюдённые kernel executable и stock argv. См. `automation/native/verified.py:803–813`, `:857–865`, `:870–881`, `:976–982`. Синтетическая проверка сопоставляет смену executable/reparent своего поколения и повторное использование PID чужим поколением в `automation/checks/native-provenance-host.test.py:821–845`. На этой системе отдельная проверка незабранного собственного завершившегося процесса вернула image=None и generation=None; процесс забран родителем.

## Новое существенное замечание в дельте

**Important — независимый новый mount того же образа мешает снять собственный том.** В `automation/native/verified.py:1078–1092` обязательное равенство `introduced == Counter([frozenset(pairs)])` распространяется на все подключения того же image. При двух одновременных host-вызовах у A может быть полный attach receipt, уникальный собственный mountpoint и собственный disk/slice, а у B — другой mountpoint и непересекающиеся устройства. Если B появился после исходного снимка A, код ошибочно объявляет собственное подключение A неоднозначным. Host удерживает свой mount и завершает успешную диагностику или проигравшего lock-contender ошибкой очистки. В проверке после собственного detach строка 1082 аналогично считает оставшийся полностью независимый диск B потерянным собственным устройством.

Изолированная проба вызывала production-функцию `native_attachment` с пустым pre-attach snapshot, точными reported-парами A и подставной таблицей info. При записях A (disk9876, /dummy/a/mount) и B (disk9877, /dummy/b/mount) получен отказ «Native image attachment is ambiguous». При единственной оставшейся записи B получен отказ «New image device has no uniquely owned mountpoint». Реальные устройства и подключения не создавались. Текущий fixture на `automation/checks/native-provenance-host.test.py:690–704` устанавливает вторую копию до исходного снимка и этого порядка событий не покрывает.

Для полного достоверного attach receipt сопоставлять собственные device/slice/mountpoint и после detach проверять освобождение конкретных собственных ресурсов. Параллельное новое подключение с другим mountpoint и непересекающимися устройствами может продолжить работу. Для частичного attach без достаточно точного receipt требование консервативной очистки и структурированной квитанции сохраняется. Проверить обе стадии одной модельной последовательности, включая отсутствие detach чужого тома и сохранение кода Runner.

## Объём проверки

Открыл приложение fix1 к отчёту, манифест, дельту и журналы. Проверил результат исходных замечаний по изменённому коду. Итоги журналов — 29 host-проверок и три opt-in skip, два реальных N2 opt-in прошли за 86.887 с, 16 Bun-проверок прошли. В этом ревью готовые suites не повторялись. Дополнительные пробы использовали подставную таблицу устройств и один собственный краткоживущий процесс. Исходники и Git не менялись.

### N2 code fix1

## Повторное ревью fix1

**Соответствие N2 и качество кода — Needs fixes.** Все четыре исходных Important закрыты. Проверка внешней резолюции также закрыта. В дельте появилась одна блокирующая регрессия очистки при одновременных подключениях одного образа.

Кандидат `75c51ec676aa92775f6c71fa2690e246aed4fc97`, tree `5c72f93a0148fadbc86d42188203d3e4e3f113dd`. SHA-256 прочитанной четырёхфайловой дельты совпал с манифестом — `00841b009bae54cbaaada577da569c6ec9e25c63fa1e030eb5434cf61ac10642`. Ссылки на строки относятся к этому кандидату.

### Исходные замечания

1. **ADDRESSED — незавершённый attach.** В `automation/native/verified.py:1160–1168` host сохраняет инвентарь до attach. Когда образ получил новый device без mountpoint, `native_attachment` обнаруживает новую запись, а `cleanup_native_run` оставляет списки до/после и причину в квитанции (`verified.py:1073–1084, 1096–1104, 1122–1132`). `automation/checks/native-provenance-host.test.py:741–783` проверяет прежнюю копию, частичное устройство, отсутствие новых устройств и ошибки формата.
2. **ADDRESSED — ранее наблюдённый потомок после exec и reparent.** Для cleanup host повторно получает PID и birth независимо от текущего executable (`verified.py:803–813, 870–875, 976–983`). Тест различает процесс прежнего поколения после exec, временно недоступный image и PID другого поколения. Запрос сигнала получает только свой потомок (`native-provenance-host.test.py:821–845`).
3. **ADDRESSED — сигнал при завершающем detach.** `verified.py:1122–1132` обрабатывает исключение при запуске detach и пишет квитанцию при неподтверждённой очистке. `verified.py:1187–1195` выбирает код после cleanup. Контрольные случаи в `native-provenance-host.test.py:785–819` показывают 143 как при успехе detach, так и при прерывании его запуска. Во втором случае сохраняется `cleanup.json`.
4. **ADDRESSED — сигнал во время ожидания подтверждения Runner.** `automation/runner/run.ts:454–477` получает сигнал после подтверждения либо отмены ожидания и повторно учитывает его после асинхронного построения результата. Реальный synthetic Runner сохранил incomplete/130 для SIGINT и incomplete/143 для SIGTERM. Оба исхода и их коды есть в `task-8-native-launch-fix1-final-acceptance.log:72,75`. Завершённые попытки проверены в `native-provenance-host.test.py:1328–1338`.
5. **ADDRESSED — постоянный отрицательный тест резолюции.** `automation/checks/native-runner-provenance.test.ts:152–183` создаёт dummy package в каталоге-предке, устанавливает фактический результат resolver, вызывает штатный guard и проверяет отсутствие отметки исполнения выбранного spec. Тест присутствует в успешном Bun-журнале, строка 9.

### Новая регрессия fix1 — Important

**Два подключения одного образа с разными точками и устройствами мешают штатному снятию первого.** `automation/native/verified.py:1078–1092`, вызов из строк 1113–1118. Для запуска A есть точный ответ его собственного attach, уникальный mountpoint A и новое устройство A. Пока A работает, запуск B подключает тот же image по другому mountpoint и на другом устройстве. A видит две записи, появившиеся после его начального снимка. Проверка `introduced == Counter([frozenset(pairs)])` отклоняет обе записи в совокупности. Команда A оставляет своё подтверждённое подключение и scratch, завершается ошибкой очистки и может потерять обычный exit Runner. Если оба снимка сняты до обоих attach, каждый host получит такую ошибку.

Отдельная проба использовала импортируемый `native_attachment` и таблицу ОС в памяти, без процессов или реальных дисков. Состояние при завершении для обоих вызовов состояло из `disk77/s1 → /fixture/A/mount` и `disk88/s1 → /fixture/B/mount`. Каждый вызов передавал свои точные attach pairs. Для A с пустым начальным снимком получено `BuildError: Native image attachment is ambiguous`. Для B со снимком, уже содержащим A, получено его собственное `/dev/disk88`. Текущий тест в `native-provenance-host.test.py:690–705` фиксирует дополнительную копию как уже существовавшую до запуска, поэтому этот порядок остался непроверенным.

При известном полном ответе attach следует определять собственное подключение по совпадающим image, устройствам и уникальному mountpoint. Дополнительное новое подключение с другим доказуемым mountpoint и непересекающимися устройствами позволяет снять A и подтвердить отсутствие его подключения при живом B. Неопознанный partial, device без mountpoint, неоднозначное владение и пересечение устройств должны по-прежнему оставлять квитанцию. Добавить проверку обоих порядков снимков, команды detach только для A и сохранности B.

### Объём проверки

Сверены дельта, манифест и результаты итоговых журналов. В host suite прошли 29 проверок при трёх opt-in skip, две реальные N2-проверки прошли отдельно за 86.887 с. В четырёх Bun-файлах 16 pass и 0 fail. Typecheck завершился успешно. Повторных suite не выполнялось. Новая проверка отвечала только на вопрос об очистке при появлении второго подключения. Исторические Minor остаются отложенными по заданному объёму.


## T8 N2 independent fix2 acceptance

### N2 spec fix2

# Повторное ревью N2, раунд 2

**Соответствие спецификации — принято. Качество — Approved.** Единственное блокирующее замечание из ревью fix1 получило **ADDRESSED**. Новых дефектов в двухфайловой дельте не выявлено.

Проверен кандидат `f8a9f7858b3e92e1750eee2dd3eca502b0894f54`. Измеренные SHA-256 дельты и полного патча совпали с манифестом — `1a04b99c0b8f5e8c1d1be6acede47c1bbcaac627be297db097716d374f2b3426` и `90708d31431d7d5b33c8e3bf0022c3f3ddcba608e32ceb06101971c5689be29e`.

## Очистка при двух подключениях одного образа

- **До detach.** Host сопоставляет точные пары A из attach-ответа с живой записью, исключает пересечение с ресурсами из исходного снимка и проверяет уникальность собственного диска и точки среди текущих записей. Диски и их slices учитываются как один ресурс. Для нового B требуется один физический диск, одна отдельная точка и отсутствие общих ресурсов с A либо другой записью. При этих условиях host может снять A. См. `automation/native/verified.py:1079–1097`, `:1115–1128`.
- **После detach.** Отсутствие точки A и любых её известных ресурсов подтверждается независимо от существования полностью определённого диска B. Неполная или пересекающаяся новая запись и конкуренция при потерянной квитанции оставляют структурированный след для ручной очистки. В `automation/checks/native-provenance-host.test.py:750–781` проверены три порядка появления B, единственный detach A, сохранение B, удаление scratch A и точный exit 75, а также отказ при неполном, пересекающемся или неатрибутированном устройстве. Условия после detach находятся в `automation/native/verified.py:1111–1113`, `:1124–1129`.

## Подтверждение и предел проверки

Управляемая модель воспроизвела оба исходных порядка гонки. Журнал `task-8-native-launch-fix2-directed.log:8–11,20–22` подтверждает положительные и отрицательные контроли, всего 16 прошедших тестов. В физической пробе на этой macOS второй attach вернул «Ресурс занят» и дополнительного устройства не создал. Строки 1–6 `task-8-native-launch-fix2-attach-probe.log` фиксируют исходную и конечную таблицы, единственный detach A и удаление временного каталога. Одновременное существование двух разных устройств одного образа проверено в модели.

Сохранённые результаты итогового кандидата — 32 host-проверки прошли, три opt-in пропущены в этом вызове. Два реальных N2 opt-in прошли отдельно за 86.428 с. См. `task-8-native-launch-fix2-host.log:71–73`, `task-8-native-launch-fix2-acceptance.log:81–83`. В этом ревью выполнены чтение дельты и журналов и проверка хешей. Повторный запуск готовых suites не потребовался. Вердикт относится к N2; попытки и публикация N3 в этом раунде не оценивались.

### N2 code fix2

## Повторное ревью fix2

**Соответствие N2 — принято. Качество кода — Approved.** Единственное Important из раунда fix1 закрыто. Новых блокирующих замечаний в дельте fix2 не обнаружено.

**ADDRESSED — отдельное подключение того же образа до или после снятия собственного.** В `automation/native/verified.py:1104–1129` host сопоставляет точный ответ своего attach с текущими устройствами и точкой подключения. Затем он проверяет каждое дополнительное подключение отдельно. В `verified.py:1079–1097` диск и его slices считаются одним ресурсом. Другой mount принимается только при однозначных устройстве и точке, отделённых от собственного подключения и остальных строк инвентаря. После detach та же проверка требует исчезновения ресурсов A и допускает живое независимое подключение B.

В `automation/checks/native-provenance-host.test.py:750–758` проверены три момента появления B — до исходного снимка, во время работы A и сразу после снятия A. Для каждого проверены исходный exit Runner 75, единственная команда detach для A, сохранение строки B и удаление scratch A. В строках 760–781 проверены подключение без mountpoint, пересечение ресурсов целого диска и slice, лишний неатрибутированный slice и потеря attach-ответа при двух новых устройствах. Во всех неоднозначных случаях host оставляет квитанцию и избегает detach.

Проверен временный кандидат `f8a9f7858b3e92e1750eee2dd3eca502b0894f54` по манифесту и двухфайловой дельте. Вычисленный SHA-256 дельты совпал с заявленным `1a04b99c0b8f5e8c1d1be6acede47c1bbcaac627be297db097716d374f2b3426`. Два исходных отказа отражены в `task-8-native-launch-fix2-red.log:26,51`. В итоговых журналах — 16/16 направленных проверок, 32 pass и 3 opt-in skip в host suite, 2/2 реальных N2-проверок за 86.428 с. Повторный запуск тех же suite для этого ревью не потребовался.

**Граница физической проверки.** На этой macOS второй attach того же image вернул «Ресурс занят». Таблица сохранила только первое устройство, затем оно снято обычным detach (`task-8-native-launch-fix2-attach-probe.log:1–6`). Одновременное существование двух разных устройств одного image проверено управляемой моделью ОС.


## T8 N3 initial independent review

Base f15d8d735a63cab057ce05074a54d089990233fc; full913f93089af376db39b128cb9f0a073b8014910a61edae3f82fe78c1f63866d9. Three reproduced cases across two shared Important topics; fix1 pending.

### N3 spec review

# Независимое ревью N3

**Spec compliance — ❌. Task quality — Needs fixes.** В reader воспроизведены два противоречивых native-журнала и отказ на ранее допустимом v2. Первое противоречие оставляет запланированной паре положительную классификацию.

База `f15d8d735a63cab057ce05074a54d089990233fc`, временный кандидат `b2ba1839dfcd71a27e22a97e6903a851612ac635`. SHA-256 полного патча `913f93089af376db39b128cb9f0a073b8014910a61edae3f82fe78c1f63866d9`. Сверены режимы и хеши всех 16 рабочих файлов с манифестом.

## Замечания

1. **Important. Неоднозначное соответствие запланированной пары проходит reader с положительной классификацией.** `automation/runner/saved-run-result.ts:413`, `:429`, `:464`. Учитываются полные ключи попыток, однако нет проверки двух записей одного ID, файла и проекта в одной фазе с разными testId. В изолированной проверке исходный sealed первый pass был принят. Добавлена одна запись в unmatchedTests с теми же ID/file/project/phase, другим допустимым testId, `outsidePlan:true`, `evidence:null`, `evidenceMissing:'phase-correlation-unavailable'` и пересчитанной классификацией. `readSavedResult(bytes, 'publication')` вернул исходной паре `outcome:'passed', evidenceApplicable:true`. Для такого входа collector помечает членство неоднозначным, а builder не выбирает ни один из двух совпадающих raw tests (`phase-attempt-evidence.ts:138`, `run-result.ts:284`). В reader проверять неоднозначное членство при native positive с учётом записей вне плана и границы фазы. Сохранить законные наблюдения из другой фазы и обычную историю retry в одной записи.
2. **Important. Одной записи достаточно для одновременных native positive и явной отметки дубля.** `automation/runner/saved-run-result.ts:329`, `:429`, `:465`. У sealed первого pass выставлены `processReason:'duplicate-attempt'`, пустые processes, null observedAt и пересчитана классификация. Публикационный reader принял positive immutable-native-image и confirmed revision. Классификация стала неприменимой из-за A1, но журнал всё ещё считает SHA и редакцию подтверждёнными. В producer этот конкретный reason означает известную коллизию полного ключа, для которой native candidate отсутствует (`phase-attempt-evidence.ts:174`). Отвергать native positive при этой отметке, даже когда в архиве сохранилась только одна копия. Отдельно оставить допустимой независимую комбинацию source verified и обычного observation-missing.
3. **Important. Изменилась классификация исторического headerless v2 на Darwin/arm64.** `automation/runner/saved-run-result.ts:90`, `:299`, `:450`. Для unknown source классификатор выбирает строгий lowercase native-формат по runtime и платформе. До N3 валидация confirmed revision принимала 40 hex в обоих регистрах. В изолированной проверке headerless v2 содержал работающий A1, unknown source с причиной source-loader-unavailable, candidate и confirmed из 40 заглавных B. Раньше единственной причиной неприменимости был source-loader-unavailable. Теперь классификатор дописывает revision-unconfirmed, и reader отвергает архив при сравнении сохранённой классификации. Контекст строгой native-формы задаёт проверенный заголовок. Сохранить прежнюю проверку для headerless форм и native 64-hex с заголовком.

## Проверенное поведение и границы

Один проход по патчу. Для трёх указанных рисков дочитаны границы функций классификации, обхода записей и финального сопоставления, а также определение синтетической фикстуры. Проба вызвала только reader и классификатор на данных в памяти, с временными HOME/TMPDIR и отключёнными dotenv и transpiler cache. Для проверки использовался результат оригинального JSON-сериализатора, а доступ к внешним системам отсутствовал.

В патче штатный currentAttempt формирует отдельный claim, collector убирает служебные аннотации из тестов и попыток и учитывает внеплановые raw-ключи. Координатор сопоставляет phase/cliPid/workerPid с окончательной host-квитанцией до buildRunResult. В saved evidence форма immutable-native-image использует imageSourceSha256. Опубликованный SHA читается через общий accessor. Патч сохраняет независимую текущую проверку checkout и защиту от зачёта flaky как строгого первого pass.

Проверены итоговые логи кандидата и соответствующие утверждения физических тестов. Host — 32 pass и четыре opt-in skip. Отдельный штатный native gate — три pass. Наблюдаются настоящий WebKit, отказ ожидания A на варианте B, изменение spec SHA в C, EROFS, новый worker на retry и восемь чтений оригинала после detach. Bun — 246 pass и четыре skip, 3156 assertions. Лог typecheck содержит вызов tsc, exit 0 указан в отчёте исполнителя. Полные прогоны повторно не запускались. Исправление нужно в строгом reader и его направленных тестах.

### N3 code review

## Соответствие заданию

**Не принято.** Reader пропускает положительные native-факты при неоднозначной привязке пары и меняет классификацию ранее допустимого v2 без native-заголовка. Обе ошибки воспроизведены на байтах синтетических результатов через `readSavedResult(bytes, 'publication')`.

Проверен патч из 16 файлов на базе `f15d8d735a63cab057ce05074a54d089990233fc`, SHA-256 `913f93089af376db39b128cb9f0a073b8014910a61edae3f82fe78c1f63866d9`, временный кандидат `b2ba1839dfcd71a27e22a97e6903a851612ac635`.

## Что подтверждено

- Worker формирует native-аннотацию в `automation/runner/native-execution.ts:243`. Коллектор обрабатывает неоднозначность внутри фазы в `automation/runner/phase-attempt-evidence.ts:139` и `:177`. Перед записью результата координатор проверяет присутствие точной тройки phase/CLI/worker в host confirmation в `automation/runner/run.ts:458`.
- Публикатор использует один accessor для журнала, проекции и сверки всех попыток в `automation/runner/publish-run.ts:106`, `:279`, `:434`. Сохраняется различие между `imageSourceSha256` и direct `observedSha256`.
- Физическая фикстура проверяет штатный runner, исход и повтор с новым worker, исходные bytes после detach, а также прогретый внешний cache и выполнение разных вариантов helper/spec. См. `automation/checks/native-provenance-host.test.py:1312`, `:1372`, `:1429`. В журналах кандидата указаны 3/3 физических теста, 32 host pass и 4 opt-in skip, 246 Bun pass и 4 skip. Команда TypeScript завершилась без диагностик по отчёту и журналу. См. `task-8-native-attempt-final-native.log:159`, `task-8-native-attempt-final-host.log:72`, `task-8-native-attempt-final-bun.log:288`, `task-8-native-attempt-final-typecheck.log:1`. Учтённые собственные mount и процессы освобождены, см. `task-8-native-attempt-cleanup.log:2`.

## Замечания

1. **Important — подтверждённая неоднозначная пара в сохранённом v2.** `automation/runner/saved-run-result.ts:436` и `:465` проверяют уникальность полного raw-ключа. Проверка обхода `unmatchedTests` в `:464` упускает неоднозначность самой пары. В направленной проверке валидная первая попытка получила соседнюю внеплановую запись с теми же operation/phase/case/file/project, но с другим testId и пустым evidence. Reader принял эти bytes и сохранил целевой паре `outcome=passed, evidenceApplicable=true`. В такой фазе координатор помечает оба результата как выбранные по одним и тем же полям в `automation/runner/run.ts:325`, а штатный сборщик обязан отнести оба к неоднозначным в `automation/runner/run-result.ts:284`. Другой контроль с одним сохранённым ключом, явным `processReason=duplicate-attempt` и положительными native source/revision также принят. Причина duplicate уже прямо противоречит положительному факту, даже если исходный дубликат отсутствует в архиве. Сверить привязку native-positive с членством всех retained test records в той же фазе и выбранной паре, включая unmatched. Отклонять native-positive при явном duplicate. Различать повтор в том же test record, внеплановые данные из других фаз и действительно неоднозначные записи. Добавить обе порчи в проверку reader до клиента.
2. **Important — несовместимость со старыми v2.** В `automation/runner/saved-run-result.ts:90` неизвестный source на Darwin arm64 переключает проверку revision на новый lowercase native-формат по одному лишь типу runtime. Исторический v2 без заголовка допускает также 40-значные SHA в верхнем регистре по `:170`. Направленный контроль передал такой подтверждённый SHA и unknown source с исторической причиной `source-drift`. Reader отклонил оригинал, поскольку пересчёт дописал `revision-unconfirmed`, а `:450` требует точного совпадения classification. Передавать контекст проверенного nativeExecution в классификацию или применять подходящую проверку формы после валидации контекста. Контроли должны сохранить прежнюю классификацию headerless v2 и существующие native-64 roundtrip.

## Оценка качества

**Требуются исправления.** Первая ошибка оставляет пригодную для публикации классификацию у противоречивого архива. Вторая препятствует чтению ранее допустимых bytes.

Вне контекста патча проверены только обрезанные участки сборки, обхода и пересчёта классификации, чтобы установить членство пары и исторический формат SHA. Один изолированный Bun-процесс выполнил контроль валидного первого pass и три описанных варианта на данных в памяти. Сетевые сервисы, аккаунты и закрытые файлы не использовались.


## T8 N3 independent fix1 acceptance

### N3 spec fix1

# Повторное ревью N3, fix1

**Spec compliance — ✅. Task quality — Approved.** Все три замечания к исходному N3 закрыты.

Кандидат `c268b89abe2e3334083d8c61ccccd658804c1008`. Проверена дельта двух файлов с SHA-256 `9d84af6426dc8a1c3e47d22580c82745e995deb74586293129234ccdf1b02de4`.

| Замечание | Вердикт | Основание |
| --- | --- | --- |
| Неоднозначное соответствие запланированной пары | **ADDRESSED** | В `automation/runner/saved-run-result.ts:477` каждому подтверждённому сочетанию фазы, ID, файла и проекта должен соответствовать ровно один test record. Обход учитывает записи из unmatchedTests. Повторные попытки внутри одного record учитываются однократно. Тест в `automation/checks/cross-browser-publication.test.ts:403` отвергает вторую запись той же фазы с другим testId до обращения к клиенту и принимает наблюдение другой фазы. |
| Явный дубль сохранил native positive | **ADDRESSED** | `automation/runner/saved-run-result.ts:439` отклоняет confirmed revision при duplicate-attempt. Проверка охватывает положительный native source, для которого reader требует тот же confirmed commit, и самостоятельное подтверждение revision при unknown source. Тест сохраняет положительный source при обычном observation-missing и отклоняет отмеченную дублем единственную запись. |
| Исторический headerless v2 с uppercase 40-hex revision | **ADDRESSED** | `automation/runner/saved-run-result.ts:92` сохраняет прежнюю проверку 40-hex для unknown source. Наличие native header продолжает включать отдельную строгую валидацию при чтении. Сверка на N2 и тесты fix1 подтверждают чтение тех же исходных bytes и прежней классификации для direct, source-drift и source-loader-unavailable. |

Сверены журналы проверок. RED дал 1 pass и 4 fail, контроль старого формата на N2 — 3 pass. На fix1 направленный набор дал 9 pass, смежный — 172 pass, 2291 assertions. Реальный native gate прошёл за 59,543 с. В логе четыре чтения исходного результата после detach. Полный warmed-cache gate относится к первоначальному N3, producer и host в дельте fix1 отсутствуют. Review базируется на сравнении дельты и журналов.

### N3 code fix1

## Соответствие заданию

**Принято. Оба исходных замечания закрыты, все три случая — ADDRESSED.** Повторное ревью охватывает дельту fix1 из двух файлов, SHA-256 `9d84af6426dc8a1c3e47d22580c82745e995deb74586293129234ccdf1b02de4`, кандидат `c268b89abe2e3334083d8c61ccccd658804c1008`.

| Случай первого ревью | Вердикт и основание |
| --- | --- |
| Неоднозначная пара в пределах фазы | **ADDRESSED.** Reader учитывает уникальные сочетания phase/ID/file/project отдельно для каждой записи теста. Проверка выполняется после обхода плановых и unmatched записей. Retry внутри одной записи учитывается один раз. Тест меняет testId внеплановой записи и проверяет отказ до обращения к клиенту. Перенос соседней записи в другую фазу сохраняет допустимый первый pass. `automation/runner/saved-run-result.ts:415`, `:453`, `:477`. `automation/checks/cross-browser-publication.test.ts:403`. |
| Явный дубль при единственном сохранённом ключе | **ADDRESSED.** Проверка confirmed revision отклоняет `duplicate-attempt`; положительный native source проходит через ту же проверку благодаря обязательному совпадению revision с commit заголовка. Тест покрывает обе формы, пустой список вызовов клиента и допустимый независимый source при `observation-missing`. `automation/runner/saved-run-result.ts:435`, `:439`. `automation/checks/cross-browser-publication.test.ts:431`. |
| Совместимость с headerless v2 Darwin/arm64 | **ADDRESSED.** Для unknown source и 40-значной редакции классификатор снова применяет историческую проверку регистра. Строгий reader продолжает проверять Git-формат по наличию native-заголовка. Контроли проверяют исходные bytes и классификацию для direct, `source-loader-unavailable` и `source-drift`. `automation/runner/saved-run-result.ts:92`. `automation/checks/cross-browser-publication.test.ts:459`. |

## Доказательства

На исходном N3 результат направленных проверок составил 1 pass и 4 fail. На принятом N2 три исторических формы прошли. На fix1 все девять направленных проверок прошли. Четыре затронутых набора дали 172 pass, 2291 проверку и 0 fail. Typecheck завершился с кодом 0 по отчёту. Физический запуск WebKit прошёл за 59,543 с. Журнал содержит четыре чтения исходного результата после detach для первого pass, retry, fail и потери supervisor. Физический A/B/C с прогретым кешем подтверждён исходным N3. [RED](task-8-native-attempt-fix1-red.log) · [N2](task-8-native-attempt-fix1-base-control.log) · [GREEN](task-8-native-attempt-fix1-directed.log) · [Bun](task-8-native-attempt-fix1-final-bun.log) · [Typecheck](task-8-native-attempt-fix1-typecheck.log) · [WebKit](task-8-native-attempt-fix1-native.log)

## Оценка качества

**Approved.** Исправления устраняют оба нарушения на общей границе чтения. Новых дефектов в дельте fix1 не выявлено.


## T8 pure coverage independent acceptance

BASE2c7eb4c; full patch af3a3321ff98c706eea8b3a0ac2b6ade86c0a4793f0313fd9122010cff4d71eb. Controller read both complete reports, verified file/patch hashes and strict forward/reverse applicability; empty index, matrix/historic files preserved. No product claims.


### task-8-coverage-spec-review.md

### Spec compliance

✅ Первые три пункта T8 выполнены. Проверен двухфайловый патч к `2c7eb4cc5698553f7aec4464326e63a39f81ef69`. Вычисленный SHA-256 патча совпадает с заданным `af3a3321ff98c706eea8b3a0ac2b6ade86c0a4793f0313fd9122010cff4d71eb`.

- `automation/runner/cross-browser-coverage.ts:38` принимает текущий план и нормализованные наблюдения. Проверка ожидаемых ключей отклоняет setup и дубли. Отбор по ожидаемому ключу исключает посторонние факты. `automation/checks/cross-browser-coverage.test.ts:34` проверяет точную сводку для 1 из 4 пар, идемпотентность и 4 из 4.
- `automation/runner/cross-browser-coverage.ts:29` проверяет UTC-момент, а выбор актуального наблюдения на строке 56 учитывает исход и применимость при равенстве времени. Более поздний однозначный факт вытесняет конфликт. Невалидное время оставляет затронутую пару неопределённой. UUID и путь артефакта сохраняются во входном контракте и не участвуют в выборе победителя.
- `automation/runner/cross-browser-coverage.ts:66` собирает списки в порядке плана, различает отсутствие наблюдения и наблюдавшийся not-run и требует непустого полного покрытия. Точечно проверен риск ложного зачёта через общий предикат. В `automation/runner/saved-run-result.ts:132` только применимый passed возвращает true. Второй точечный контроль, `automation/runner/planning.ts:23`, подтвердил значение общего setup ID. Патч касается двух оговорённых файлов, изменений продуктовых ID, UUID и ручных критериев в нём нет.
- `task-8-coverage-red.log:7` фиксирует ожидаемую ошибку отсутствующего модуля. `task-8-coverage-green.log:25` фиксирует 20 успешных тестов и 45 проверок, `task-8-coverage-report.md:35` сообщает успешный typecheck, `task-8-coverage-service.log:315` фиксирует 274 успешных, 5 пропущенных, 0 упавших. Существующие прогоны использованы без повторного запуска.

### Cannot verify from diff

⚠️ Для приёмки потребителя остаются проверки проекции. Завершённой паре соответствует конец попытки, interrupted и not-run — фиксация операции, в том числе после завершённой ранней попытки. Потребитель проверяет привязку ID, роли, пути, UUID, SHA артефакта и попыток, целевую редакцию и среду. `task-8-coverage-report.md:14` и `task-8-coverage-report.md:16` явно сохраняют эти обязательства. Синтетические retry-проверки используют время готового наблюдения. Для отдельной продуктовой приёмки нужны актуальные результаты всех N × 4 пар. В `task-8-coverage-report.md:44` зафиксированы лишь 1 424 строки not-run. Сервисное выполнение и пропуски не дают продуктового результата.

### Strengths

В `automation/checks/cross-browser-coverage.test.ts:41` исходы проверяются в обоих порядках ввода. Примеры с равным моментом в двух формах UTC и с более новым наблюдением покрывают случаи, когда сортировка по строке или UUID дала бы другой ответ. На `automation/checks/cross-browser-coverage.test.ts:144` сохранённые retry-истории проходят через настоящий ридер, классификатор и accessor SHA.

### Issues

- Critical — отсутствуют.
- Important — отсутствуют.
- Minor — `task-8-coverage-green.log:5` и `task-8-coverage-green.log:22` показывают буквальный `%s` в параметризованных названиях. В логе нельзя напрямую прочитать значение каждого аргумента. При следующей правке можно дать каждой строке таблицы одно сформированное имя. Проверяемые значения и итог тестов от этого не зависят.

### Assessment

**Task quality — Approved.** Выбор актуального наблюдения и подсчёт покрытия соответствуют контракту чистого агрегатора. Изменения исходников для прохождения этого гейта не требуются.


### task-8-coverage-code-review.md

# T8. Code review агрегатора покрытия

## Соответствие требованиям

- ✅ Бриф для первых трёх пунктов T8 выполнен. Патч содержит оба заявленных файла. SHA-256 патча `af3a3321ff98c706eea8b3a0ac2b6ade86c0a4793f0313fd9122010cff4d71eb` совпал, дифф в пакете идентичен патчу. База `2c7eb4cc5698553f7aec4464326e63a39f81ef69`.
- ✅ Агрегатор использует только ожидаемые ID/браузеры. Он отклоняет setup и повтор ключа в продуктовом плане, сохраняет порядок ожидаемых пар в обоих списках и требует непустой полный план. Пропущенная запись идёт в `missing`, наблюдавшийся `not-run` в `unresolved`. `automation/runner/cross-browser-coverage.ts:38`, `automation/runner/cross-browser-coverage.ts:63`.
- ✅ Для зачёта требуется строгий `browserCheckbox(...) === true`. Сверен контракт общего предиката, поскольку от него зависит зачёт позднего `failed`, `flaky`, `blocked`, `skipped`, `interrupted`, `not-run` и неприменимого pass. `automation/runner/cross-browser-coverage.ts:69`, `automation/runner/saved-run-result.ts:132`.
- ⚠️ Нормализация архивов и основная приёмка всех N × 4 пар остаются у потребителя. Граница явно обозначена в типе входа и в отчёте. Из этого патча нельзя подтвердить выбор времени конца попытки для `passed/failed/flaky`, времени операции для `interrupted/not-run` и `blocked/skipped` без завершённой продуктовой попытки, принадлежность к целевой редакции и среде, ID/роль/путь/UUID, SHA архива и каждой попытки, проверку подмены под одним operationId и сохранение ручных критериев. Эти условия проверяются при интеграции с текущим планом. Инфраструктурные прогоны учитываются отдельно. `automation/runner/cross-browser-coverage.ts:5`, `task-8-coverage-report.md:12`.

## Сильные стороны

- Сравнение как моментов UTC сохраняет эквивалентность форм записи. Метка конфликта сохраняется только на максимальном моменте, новый однозначный факт её вытесняет, а некорректное время оставляет затронутую пару неопределённой. UUID, путь артефакта и порядок чтения не участвуют в выборе. `automation/runner/cross-browser-coverage.ts:29`, `automation/runner/cross-browser-coverage.ts:48`.
- Тесты сверяют точные сводки, проходят оба порядка конфликтующих фактов и проверяют две формы сохранённого ретрая через `readSavedResult`, `classifyPair` и `verifiedSourceSha256`. Видимый `passed: true` не превращает ни один из этих ретраев в зачтённый строгий pass. `automation/checks/cross-browser-coverage.test.ts:32`, `automation/checks/cross-browser-coverage.test.ts:48`, `automation/checks/cross-browser-coverage.test.ts:140`.
- Проверил риск применения истории публикации как входа. Принятый `savedPairCurrentProblem` зависит от каталога текущей публикации и проверяет факты, для которых определено значение поля. `compareBrowserHistory` работает с квитанциями и текущим состоянием полей. Агрегатор отделён от обоих путей. `automation/runner/publish-run.ts:452`, `automation/runner/publish-run.ts:560`, `automation/runner/cross-browser-coverage.ts:1`.
- Проверил риск побочных действий от импорта `setupId` через планирование. Ссылка на setup строится из статического каталога на уровне модуля, функция использует только свои входы. `automation/runner/planning.ts:23`, `automation/catalog/entries.ts:5`, `automation/runner/cross-browser-coverage.ts:38`.
- Сохранённые логи показывают целевой RED по отсутствующему импорту, GREEN с 20 пройденными тестами и 45 проверками, вывод `tsc --noEmit` и 274 пройденные сервисные проверки с пятью явно отмеченными пропусками. Повторный запуск для этого ревью не потребовался. `task-8-coverage-report.md:33`.

## Замечания

- Критических, важных и мелких замечаний к двум файлам патча нет.

## Оценка

**Качество задачи — Approved.** Расчёт линейный по числу входных пар и наблюдений. Агрегатор сохраняет границу доверия между подготовкой доказательств и подсчётом покрытия.


Controller disposition of cross-task verification: archive projection/time normalization/current target and N x4 acceptance are explicit remaining consumer/acceptance obligations, not supplied by this pure function. Scope preserved in task-8-coverage-projection-preflight.md. Minor log title placeholders remain queued for that next test edit.


## Canonical native first product: independent fact review

Controller read full canonical audit/build and exact first-product report, separately matched image/receipt/manifest/tree and originalresult safe fields/hash. Source2c7eb4c, operation905ecaa5-a6b8-4016-be56-d605edc910a9. This records runtime integration and historical outcomes, not manual DOM-NAV acceptance or laterrevision coverage.

# T8. Независимая сверка первого продуктового прогона N3

**Вердикт — факты локального прогона подтверждены. Блокирующих расхождений в отчёте нет.** Для операции `905ecaa5-a6b8-4016-be56-d605edc910a9` на `2c7eb4cc5698553f7aec4464326e63a39f81ef69` подтверждены четыре первые попытки подготовки `SM-0000` и четыре первые продуктовые попытки `SM-0001`. Каждая пара имеет `passed` и `evidenceApplicable: true` по строгому классификатору этой редакции. Проверяемый запуск шёл с `2026-11-30T23:51:41.965Z` до `2026-11-30T23:52:45.508Z`. Сохранённые данные подтверждают выполнение цепочки canonical native Runner на данном commit и восьми парах. [Отчёт](task-8-native-first-product-report.md) · [Квитанция](task-8-native-first-product-receipt.json)

**Блокирующее ограничение для приёмки DOM-NAV.** В точном Git blob `SM-0001-chats-section.spec.ts:22` выражение `/\/chats(?:[/?#]|$)/` принимает полный URL с `/calls?next=/chats`, у которого pathname равен `/calls`. Проверил совпадение выражения из Git независимо, без запуска браузера. Это недостаток критерия, а фактический конечный pathname исторических попыток из сохранённых данных не установлен. Отчёт и квитанция явно ограничивают вывод исполнением Runner. Ручная приёмка DOM-NAV, доказательство прохождения усиленного критерия и покрытие будущей редакции остаются открыты. [Отчёт с ограничением](task-8-native-first-product-report.md)

## Сверка результата

| Профиль A1 | Версия, канал или build | `SM-0000`, launcher / browser PID | `SM-0001`, launcher / browser PID |
| --- | --- | --- | --- |
| Google Chrome | `159.0.8154.34`, `chrome` | `61718 / 61718` | `61740 / 61740` |
| Microsoft Edge | `158.0.4370.45`, `msedge` | `61767 / 61767` | `61817 / 61817` |
| Playwright Firefox | `157.0`, `firefox-1555` | `61872 / 61872` | `62070 / 62070` |
| Playwright WebKit | `27.2`, `webkit-2370` | `62083 / 62089` | `62119 / 62125` |

- `plan.json`, итоговый `result.json`, агрегат `playwright.json` и восемь `phases/*.json` согласованы по набору пар. По фазовым результатам и агрегату у каждой пары ровно одна прошедшая попытка. Ключ попытки в итоговом результате совпал с фазовым фактом по operation, phase, project, test ID, worker index и `retry: 0`. У каждой пары один проверенный процесс роли `worker`, фактический профиль совпадает с запрошенным. В агрегате 8 expected, 0 unexpected, flaky и skipped. Операция завершилась без сигнала с exit 0 по host, Runner и Playwright. [Полная сводка и пути к оригиналам](task-8-native-first-product-receipt.json)
- Итоговый header содержит `sealed: true` и `launchRef: abf3e007-37fe-4722-a7a5-623d0acb2ffd`. Header согласован с build по commit, tree, image, project/deps/lock/Bun digests и платформе. Для восьми записей `nativeExecution.inputs` скоуп совпал с сохранённым планом и допуском. У каждой попытки итоговые `revision.candidate` и `revision.confirmed` равны полному commit N3, а `source` содержит `verified`, `immutable-native-image`, общий launchRef и оба SHA исходника. SHA рассчитаны независимо из Git blobs и совпали с project manifest образа, catalog и header. Подготовка — `6326968dac1d0254f8365e72020e1c70dd5d7782369982269effb3d3f0b7aac0`. Продукт — `506ab0ed47bbfaf9a5569287b005351e4400a6ecd7e124dd69ce082b026ce516`. [Каноническая сборка](task-8-native-canonical-build.md) · [Аудит входов](task-8-native-canonical-audit.md)
- Восемь фазовых файлов содержат предварительные `source.status: unknown` и `revision.confirmed: null` при тех же ключах и A1. Это соответствует порядку записи в точном `automation/runner/run.ts` на строках 361–363 и 455–468. Runner сохраняет фазовый файл, затем получает seal и обновляет сопоставленные факты к моменту записи `result.json`. Для подтверждения происхождения используется итоговый результат.
- Продуктовая команда в `product-start.json` содержит `--local`. Native v2 reader принял `publicationState: local`, `published: false`, `docId: 0`, пустой `journal` и ноль unmatched. В сохранённом дереве операции отсутствует квитанция публикации. Вывод о локальном завершении опирается на артефакты этой операции. Текущее внешнее состояние Juxt вне скоупа.
- Исторические `list.exit` и `check-env.exit` содержат `0`. Пересчёт строк `list.log` дал 4 setup и по 356 продуктовых записей на профиль, всего 1 428 в 357 файлах. `check-env.log` подтвердил доступность четырёх профилей и приведённые версии. `product-live.json` и `product-cleanup.json` зафиксировали подключение образа, PID host и координатора и освобождение lock операции. На момент проверки PID этой операции, её подключение и временный каталог отсутствовали. Этот вывод относится только к сохранённым идентификаторам операции. [Квитанция диагностики и очистки](task-8-native-first-product-receipt.json)

## Сохранность и команды проверки

Оригиналы лежат в `/Users/t1/R7/R7-Autotests4.0/private/runs/run/2026-11-30T23-51-41-965Z_905ecaa5-a6b8-4016-be56-d605edc910a9`. Исторические логи лежат в `/Users/t1/R7/R7-Autotests4.0/private/t8-native-first-product.o40ZrwcM`. Инвентарь, размер и SHA-256 **29 файлов операции и 11 файлов исторических логов** совпали с квитанцией. У каталога логов режим `0700`, у каждого файла `0600`. Проверенная квитанция имеет SHA-256 `bb0435dee2dcc53342793c011cd083ca8a877616674df27e0b765d5ee2b7e8da`.

| Артефакт | Пересчитанный SHA-256 |
| --- | --- |
| `result.json` | `12bd2d8cf0bc4179198d5f22d4e3a74995e8c2424e5a356faeb3e129e4e263ac` |
| `plan.json` | `a41b11ed89d58a1d4cbd5acc912a666365fc8b2e4d5f84263731511cbe7f2c8f` |
| `playwright.json` | `dfafd281bdf953729950adc5976a8e371261f409168925e802eb696909258ae1` |
| `report.md` | `1ca18e1fd5738180777fda088ac45a17ecfdedadcee6c835c386725cd18dd721` |
| `report.html` | `89c302c5a8bc94bbd888d8ec058a211e8c0b113915e250286966c6878821a949` |

- `/usr/bin/git rev-parse "$revision^{tree}"`, `/usr/bin/git show "$revision:$file"` и `/usr/bin/git archive --format=tar "$revision"` использованы для tree, обоих контрольных blobs и точного архива reader. Tree `87232648c1ba654d015e3a0ea32a9f7ec227812c` и archive SHA `947cbbfbb2cd09051f2c512a211ad53ebf9c77886984861b150b9b02b766dbf4` совпали с квитанцией сборки.
- `/usr/bin/python3 -IB -` с `hashlib.sha256`, `pathlib` и `json` использован для инвентаризации, привязок пар, размеров и SHA артефактов. Пересчитаны SHA `image.dmg`, `build.json`, `manifest.json`, `launch-admissions.json` и канонические SHA разделов `project`, `deps`, `payload` как JSON с сортированными ключами, ASCII и разделителями `(",", ":")` без пробелов. Все совпали. В допуске одна запись с восьмью парами.
- Временный архив Git использован для независимого `readSavedResult(bytes, 'publication')` и повторного `classifyPair` для каждой из восьми пар. Команда `bun --no-install --no-env-file --config="$scratch/automation/native/bunfig.toml" "$scratch/fact-reader.ts" "$run/result.json"` запущена на проверенном Bun SHA из сборки с отдельными `HOME` и `TMPDIR`, `R7_NO_DOTENV=1` и `BUN_RUNTIME_TRANSPILER_CACHE_PATH=0`. Девять контрольных файлов локальных Playwright и dotenv совпали с frozen manifest. Reader завершился с exit 0, вернул тот же объект bytes. Повторное чтение с диска и хеш файла после reader совпали. В этом вызове `publication` — режим строгого чтения.
- `/bin/ps -p <PID операции> -o pid=` и `/usr/bin/hdiutil info -plist` проверены по PID, образу и mount path из квитанции. Дополнительный product, browser и операции публикации для этого ревью не запускались.



## T5 DOM-NAV initial independent gates: fixes required

BASE6dde90e, source14cb33b33df645407407d21acfa0e0500b547b39c91c18c44f6132768ad63d46. Initial176contract passes are insufficient for source acceptance: four unique Important topics below. Controller read full reports, checked affected owners, reread fix-loop and resumed original writer for round1/5; no commit/acceptance yet.


### task-5-dom-navigation-spec-review.md

### Spec compliance

❌ **Needs fixes.** SM-0007 принимает панель с одной цифровой клавишей, SM-0008 принимает оставшееся открытым окно. Оба нарушения авторских ожиданий воспроизведены запуском исходных specs через stock Playwright на двух новых loopback-страницах Chrome.

Проверен пакет на базе `6dde90e21c85df40de397cd7bf4e0b99b45dc741`. SHA-256 исходного patch совпадает с `14cb33b33df645407407d21acfa0e0500b547b39c91c18c44f6132768ad63d46`. Девять файлов включают шесть изменённых specs, два владельца контрактов и каталог. В каталоге изменены только шесть `sourceSha256`. ID, обе связи UUID и авторские поля девяти кейсов сохранены. Для каждого требуется один П1, исходное ручное предусловие «нет» сохраняется. [Срез](task-5-dom-navigation-review-package.md#L6) · [Связи и критерии](task-5-dom-shell-scope.md#L9)

### Сильные стороны

- SM-0001–0003 проверяют ручную последовательность кликов и точный pathname. Для «Чатов» и «Контактов» подсказка привязана к области переписки. SM-0004 ищет три названия именно внутри раскрытого меню. Проверки отклоняют ошибочный путь в query и посторонний текст на странице. [Specs](task-5-dom-navigation-review-package.md#L64) · [Причины отклонений](task-5-dom-navigation-review-package.md#L530)
- Для неизменённых SM-0005, 0006, 0009 обвязка вызывает исходные specs. Она по отдельности проверяет оба возврата логотипом, ввод и очистку, открытие и закрытие меню через его подложку. Общие specs работают с Page и Locator. Сервер моделирует интерфейс, продуктовые результаты через API не создаются. [Вызов CLI](task-5-dom-navigation-review-package.md#L272) · [Кейсы](task-5-dom-navigation-review-package.md#L556) · [Подложка](task-5-dom-navigation-review-package.md#L491)
- Stock Playwright выбирает конкретный файл и профиль. В отрицательном исходе проверяются фактический статус, exit, количество результатов и предшествующих шагов, номер шага с единственной ошибкой, файл и сообщение. Итоговые логи дают 44 успешных контракта на каждый профиль, в сумме 36 положительных и 140 ожидаемых отказов. Проверены коммерческие каналы Chrome и Edge, Firefox и Playwright WebKit. Каталог прошёл 7 точных проверок, отчёт содержит успешные typecheck и lint. Аудит зафиксировал выход 176 браузерных PID и отсутствие временных директорий. [Проверка результата](task-5-dom-navigation-review-package.md#L305) · [Идентичность и очистка](task-5-dom-navigation-cleanup.json#L2) · [Каталог](task-5-dom-navigation-catalog-exact.log#L12) · [Статические проверки](task-5-dom-navigation-report.md#L81)

### Замечания

**Critical** — отсутствуют.

**Important**

1. `tests/web-pc/smoke/SM-0007-dialer-panel.spec.ts:25`. Поиск каждой цифры отдельно допускает совпадение всех десяти поисков на одном и том же `li.js-dialer-button`. Для точечной проверки в обычной закрытой панели размещён единственный такой `li` с десятью видимыми соседними `span`, содержащими точные подписи от 0 до 9. Рабочий значок открывал панель с ожидаемой подсказкой. Зарегистрированный SM-0007 в проекте chrome вернул `passed, exit 0, expected 1, skipped 0`. Инвариант должен связывать цифры с десятью различными наблюдаемыми элементами клавиш. Например, после существующих проверок видимости проверить число различных узлов в объединении десяти локаторов. Добавить отрицательный вариант со всеми подписями на одной клавише. Для этого достаточно наблюдаемого класса, поведение при нажатии цифры и роль button в ручной критерий не входят. [Срез](task-5-dom-navigation-review-package.md#L187) · [Имеющиеся мутации](task-5-dom-navigation-review-package.md#L450) · [Ручная строка](task-5-dom-shell-scope.md#L17)
2. `tests/web-pc/smoke/SM-0008-group-creation-window.spec.ts:33`. После отмены единственная проверка зависит от сохранения класса `.popup--group-settings`; прежние независимые проверки видимого заголовка и поля удалены. В точечной проверке «СОЗДАТЬ» открывала обычную форму, а «ОТМЕНИТЬ» снимала только этот класс с видимого `div.popup`. Окно, заголовок «Создание группы», поле и кнопка отмены оставались на экране. Зарегистрированный SM-0008 в chrome вернул `passed, exit 0, expected 1, skipped 0`. Сохранить привязку действий к окну и при закрытии дополнительно проверять исчезновение его содержимого через независимые от исчезающего класса признаки. Добавить воспроизведённую мутацию к контракту. [Удалённые и новые проверки](task-5-dom-navigation-review-package.md#L224) · [Мутация отмены в текущем контракте](task-5-dom-navigation-review-package.md#L485)

Обе точечные проверки выполняли исключительно однажды соответствующий исходный spec с `--config automation/checks/fixtures/dom-navigation.playwright.config.ts --project=chrome`, без setup и с пустой сессией. Каждая использовала отдельный сервер на 127.0.0.1 и временный outputDir. Серверы остановлены и директории удалены. Существующий набор из 176 контрактов повторно не запускался.

**Minor** — отдельных замечаний нет.

### Что нельзя подтвердить по срезу

- Все **36 продуктовых пар SM-0001–SM-0009** на этой редакции имеют статус **not-run**. Ранний SM-0001 на `2c7eb4cc5698553f7aec4464326e63a39f81ef69` подтверждает работу инфраструктуры. Засчитывать в продуктовую матрицу можно только исполненные успешные пары подходящей редакции. Исходы blocked, skipped, not-run и interrupted остаются отдельными. [Порядок приёмки](task-5-dom-shell-scope.md#L42) · [Результат раннего запуска](task-8-native-first-product-report.md)
- В отдельном наблюдении Chrome у П1 значок набора номера отключён. Видны структурные данные скрытой панели, включая `li.js-dialer-button` и вложенные подписи. Открытая панель на стенде и обработка перекрытия SM-0009 на каждом продуктовом профиле остаются предметом будущего прогона. Успех синтетического WebKit не подтверждает Safari, отдельный Chromium не подтверждает Chrome. [Наблюдения](task-5-dom-navigation-observation.md#L7) · [Профили](task-5-dom-navigation-cleanup.json#L2)

### Оценка качества

**Needs fixes.** Отрицательные варианты корректно выявляют ряд прежних ложных успехов. Два независимо воспроизведённых случая по SM-0007 и SM-0008 требуют исправления до допуска исходников партии.


### task-5-dom-navigation-code-review.md

### Spec compliance

❌ **Исходники требуют исправлений.** В SM-0007 один цифровой элемент может удовлетворить ожиданиям для всех десяти кнопок. Несколько отрицательных контрактов принимают ошибку другой проверки того же шага. При отдельном сбое выдачи fixture SM-0003 может получить ложный зачёт rejection. База `6dde90e21c85df40de397cd7bf4e0b99b45dc741`, SHA-256 проверенного патча `14cb33b33df645407407d21acfa0e0500b547b39c91c18c44f6132768ad63d46`.

### Подтверждено

- В каталоге изменены только шесть `sourceSha256`. ID, UUID, связи, число аккаунтов, авторские поля и общий для четырёх профилей исходный сценарий сохранены. Конфигурация выбирает файлы настоящих specs, а обвязка проверяет один файл, ID в названии, проект, единственную попытку и отсутствие retry. См. `task-5-dom-navigation-review-package.md:6`, `automation/checks/fixtures/dom-navigation.playwright.config.ts:15`, `automation/checks/dom-navigation-contracts.test.ts:66`.
- SM-0001–3 ожидают точные pathname. В SM-0001/3 область переписки, в SM-0004 боковая панель и в SM-0008 открытая форма ограничивают поиск наблюдавшимися контейнерами. Действия выполняет Playwright. В SM-0007 сохранён запрет клика по отключённому значку П1. См. `task-5-dom-navigation-review-package.md:69`, `:94`, `:116`, `:148`, `:164`, `:206`, `task-5-dom-navigation-observation.md:7`.
- Четыре проекта выбирают engine/channel штатного профиля. Сохранены фактические Chrome, Edge, Playwright Firefox и Playwright WebKit, 36 положительных и 140 ожидаемых отказов. Обвязка проверяет чистое завершение PID, закрывает loopback-сервер и удаляет временный каталог. Итоговый аудит зафиксировал 176 завершённых PID и ноль оставшихся каталогов. Семь точных проверок каталога, typecheck и lint прошли по предоставленным логам. См. `automation/checks/fixtures/dom-navigation.playwright.config.ts:31`, `automation/checks/dom-navigation-contracts.test.ts:84`, `:118`, `task-5-dom-navigation-cleanup.json:1`, `task-5-dom-navigation-catalog-exact.log:1`, `task-5-dom-navigation-report.md`, раздел «Каталог и замороженный срез».

### Замечания

**Critical** — отсутствуют.

**Important**

1. `tests/web-pc/smoke/SM-0007-dialer-panel.spec.ts:25` выбирает кнопку заново для каждой подписи. Если внутри одного видимого `li.js-dialer-button` разместить десять видимых `span` с цифрами, каждая итерация найдёт тот же `li` и одну нужную подпись. Пользователь увидит одну кнопку. Этот контрпример следует из обоих локаторов. Нынешний мутант `dialer-static-digits` удаляет класс со всех элементов и такую разметку не проверяет (`automation/checks/dom-navigation-contracts.test.ts:208`). Добавить отрицательный вариант со слитыми подписями и проверить соответствие каждой цифры отдельной видимой кнопке, сохранив проверку видимости её точной подписи.
2. `automation/checks/dom-navigation-contracts.test.ts:286`, `:311`, `:324`, `:331` проверяют подстроку имени родителя в полной диагностике `toBeVisible`. Сохранённые ошибки показывают фактическое пересечение. Matcher `sidebar-inert-reopen` принимает ошибку `sidebar-titles-outside`, когда sidebar уже открыт. Matcher `dialer-inert-open` принимает ошибку `dialer-static-digits`, когда панель уже открыта. См. `task-5-dom-navigation-final-chrome.log:61`, `:64`, `:88`, `:91`. Та же проблема у SM-0008 с потомками popup. Сверять точный locator упавшего assert и требуемое состояние, например всю строку `Locator:` с учётом допустимых форматов четырёх профилей. Закрепить отклонение уже сохранённой диагностики другого мутанта.
3. `automation/checks/dom-navigation-contracts.test.ts:38`, `:43`, `:65`, `:302` не связывают получение документа с успешным выполнением renderer fixture. Конкретный случай — ошибка генерации HTML для `/calls` при `missing-contacts-link`. HTTP 500 на этом URL сохраняет ожидаемый pathname шага 1. В шаге 2 стоковый SM-0003 ждёт отсутствующую ссылку и получает ровно предусмотренный `TimeoutError: click`. Ошибка сервера Bun остаётся вне `report.errors` дочернего Playwright. Существующий фильтр корректно отсеивает ошибки запуска браузера, но такой сбой fixture зачтёт. Регистрировать ошибки выдачи документов в процессе, который владеет сервером, и требовать их отсутствия до зачёта результата. Узкий контроль — 500 вместо HTML только на втором документе этого сценария.

**Minor** — отдельных замечаний нет.

### Границы проверки

⚠️ Для этой редакции все 36 продуктовых пар остаются `not-run`. Скрытая разметка Chrome у П1 подтверждает CSS-владельца кнопок, открытая панель и действия на ней на стенде остаются непроверенными. Ранний SM-0001 на `2c7eb4cc` подтверждает инфраструктуру того запуска. Стенд, аккаунты и Juxt при ревью не вызывались. См. `task-5-dom-navigation-observation.md:9` и раздел «Продуктовая приёмка» в `task-5-dom-navigation-report.md`.

Для проверки риска перекрывающихся диагностик сопоставлены четыре сообщения сохранённого лога Chrome с фактическими matcher. Для остальных двух замечаний приведены статические контрпримеры. Повторных прогонов не выполнялось.

### Assessment

**Task quality — Needs fixes.** Повторное ревью требуется для соответствия «цифра → отдельная кнопка», однозначности причины rejection и обработки ошибок fixture.



## T5 DOM-NAV independent fix1 acceptance

Final full6ffa2e9af0145f23e689cdd4662ec2f5635bd111fd0b174611e9d94df3d0d913, delta019d4454ec72c61616d8a6449a140d7bb34d46df59e34bdceb40e75753e36d06. Four Important topics addressed, both original Astra full scoped re-reviews read/approved. Controller verified nine currentfilehashes, full/delta/original, strict forward/reverse and emptyindex. Initial176 superseded by final200 actualcontracts (36positive/148causalSpecreject/16harnessguard) with nofail/skip, catalog7/type/lint0. Product36pairs stillnotrun; no success inferred from optin skips or early2c observations.


### task-5-dom-navigation-spec-rereview-1.md

### Spec compliance

✅ **Approved для исходников DOM-NAV Fix 1.** Все четыре замечания устранены. Ручные действия, критерии, ID, UUID, связи и число аккаунтов сохранены. В каталоге изменились только два хеша затронутых specs. Повторно сверены SHA-256 полного среза, delta и обоих манифестов. База `6dde90e21c85df40de397cd7bf4e0b99b45dc741`, полный срез `6ffa2e9af0145f23e689cdd4662ec2f5635bd111fd0b174611e9d94df3d0d913`, delta `019d4454ec72c61616d8a6449a140d7bb34d46df59e34bdceb40e75753e36d06`. [Изменения каталога](task-5-dom-navigation-fix1-review-package.md#L7) · [Манифесты](task-5-dom-navigation-report.md#L164)

| Замечание | Вердикт и доказательство |
| --- | --- |
| SM-0007 принимает один общий элемент клавиатуры | **ADDRESSED.** Для каждой из десяти цифр проверяются видимость клавиши и точной подписи. Объединение локаторов должно содержать десять различных узлов. Один общий узел даёт фактический счётчик 1. Дополнительные клавиши `*` и `#` не влияют на счётчик. Проверка использует наблюдавшийся `li.js-dialer-button`. Клик остаётся только на значке открытия панели. [Spec](task-5-dom-navigation-fix1-review-package.md#L295) · [Мутация и ожидаемая диагностика](task-5-dom-navigation-fix1-review-package.md#L224) |
| SM-0008 принимает снятие класса с оставшегося на экране окна | **ADDRESSED.** До отмены spec запоминает узел открытого окна. После отмены ожидает скрытия контейнера, исходного узла, заголовка и поля. Последние две проверки независимы от CSS-класса. Снятие только класса останавливает шаг на видимом исходном узле, штатное удаление окна проходит. Ссылка освобождается в `finally`. [Spec](task-5-dom-navigation-fix1-review-package.md#L315) · [Оба поведения формы](task-5-dom-navigation-fix1-review-package.md#L108) |
| Ошибка дочернего элемента принимается за отказ ожидаемой проверки контейнера | **ADDRESSED.** Полные строки ошибки, локатора и состояния сравниваются после нормализации. Сообщения о потомках sidebar, dialer и формы отклоняются на том же ручном шаге. Три проверки обвязки требуют диагностировать фактически сломанный дочерний локатор. [Сопоставление](task-5-dom-navigation-fix1-review-package.md#L130) · [Три подмены](task-5-dom-navigation-fix1-review-package.md#L255) |
| Ошибка renderer на `/calls` засчитывается как отсутствие ссылки в SM-0003 | **ADDRESSED.** Сервер фиксирует исключение с URL и возвращает 500. Владелец сервера проверяет ошибки выдачи документов до разбора ожидаемого отклонения spec. Направленный контроль требует исходное сообщение о сбое на `/calls`, даже если дочерний процесс попал в предусмотренную ошибку клика. [Сервер](task-5-dom-navigation-fix1-review-package.md#L48) · [Приоритет ошибки](task-5-dom-navigation-fix1-review-package.md#L66) · [Контроль](task-5-dom-navigation-fix1-review-package.md#L267) |

### Проверки и качество

Направленный Chrome RED воспроизвёл шесть ложных зачётов и завершился с кодом 1. Направленный GREEN прошёл все шесть с кодом 0. Итоговые логи Chrome, Edge, Playwright Firefox и Playwright WebKit содержат по 50 исполненных контрактов. Всего 36 положительных вариантов spec, 148 ожидаемых отклонений spec и 16 проверок отказа обвязки. Итоговые прогоны дали ноль пропусков и падений, завершились все 200 браузерных PID. Каталог прошёл семь проверок. Typecheck и lint прошли после удаления лишней директивы lint. Это изменение комментария предшествовало SM-0008 в каждом из четырёх полных запусков. [RED](task-5-dom-navigation-fix1-red.log#L111) · [GREEN](task-5-dom-navigation-fix1-green-focused.log#L23) · [Профили и очистка](task-5-dom-navigation-fix1-cleanup.json#L2) · [Каталог и статические проверки](task-5-dom-navigation-report.md#L146)

**Task quality — Approved.** Новых регрессий в рассмотренном diff четырёх файлов не обнаружено. Сохранённые результаты отвечают на исходные контрпримеры. Для повторного ревью дополнительные тесты не потребовались.

### Что остаётся непроверенным

Все 36 продуктовых пар SM-0001–SM-0009 для этой редакции остаются **not-run**. Ранний SM-0001 на `2c7eb4cc` подтверждает инфраструктуру того запуска. В наблюдении Chrome у П1 значок набора номера отключён. Скрытая разметка подтверждает принадлежность подписей к клавишам, открытая панель на стенде остаётся непроверенной. Статусы blocked, skipped, not-run и interrupted не дают продуктового зачёта. [Наблюдение](task-5-dom-navigation-observation.md#L9) · [Продуктовая приёмка](task-5-dom-navigation-report.md#L173)


### task-5-dom-navigation-code-rereview-1.md

### Spec compliance

✅ **Approved для исходников DOM-NAV FIX1.** Все четыре замечания получили статус **ADDRESSED**. База `6dde90e21c85df40de397cd7bf4e0b99b45dc741`, полный патч `6ffa2e9af0145f23e689cdd4662ec2f5635bd111fd0b174611e9d94df3d0d913`, дельта четырёх файлов `019d4454ec72c61616d8a6449a140d7bb34d46df59e34bdceb40e75753e36d06`. В дельте каталога обновлены два `sourceSha256`. [Пакет повторного ревью](task-5-dom-navigation-fix1-review-package.md#L7)

| Замечание | Вердикт и основание |
| --- | --- |
| SM-0007 засчитывал одну клавишу с десятью подписями | **ADDRESSED.** Для каждой из десяти цифр spec проверяет видимые клавишу и точную подпись, затем требует десять различных DOM-узлов в объединении этих локаторов. Набор из одной общей клавиши даёт 1, дополнительные клавиши `*` и `#` остаются допустимыми. [Spec](task-5-dom-navigation-fix1-review-package.md#L295) · [Мутация и положительная разметка](task-5-dom-navigation-fix1-review-package.md#L91) |
| Проверка причины отказа принимала ошибку потомка | **ADDRESSED.** Matcher сверяет полные строки вида assert, локатора и состояния. Для sidebar, dialer и формы три независимые подмены требуют конкретного сообщения о чужом локаторе на том же ручном шаге. Ошибка старта не удовлетворяет этим контролям. [Matcher](task-5-dom-navigation-fix1-review-package.md#L130) · [Контроль подмены](task-5-dom-navigation-fix1-review-package.md#L255) |
| HTTP 500 при генерации `/calls` засчитывался в SM-0003 | **ADDRESSED.** Сервер фиксирует ошибку renderer и URL в массиве текущей попытки. После завершения Playwright обвязка поднимает эту исходную ошибку до оценки ожидаемого отказа spec. Контроль требует ошибки для документа `/calls`. [Обработчик](task-5-dom-navigation-fix1-review-package.md#L48) · [Порядок проверок](task-5-dom-navigation-fix1-review-package.md#L63) · [Контроль](task-5-dom-navigation-fix1-review-package.md#L267) |
| SM-0008 принимал снятие класса с оставшегося видимым окна | **ADDRESSED.** До отмены spec запоминает открытый узел. После обычного клика он ожидает скрытия контейнера, исходного узла, заголовка и поля. Ссылка освобождается в `finally`. Удаление формы из DOM проходит положительный вариант, снятие CSS-класса оставляет исходный узел видимым и даёт ожидаемый отказ. [Spec](task-5-dom-navigation-fix1-review-package.md#L315) · [Fixture](task-5-dom-navigation-fix1-review-package.md#L108) · [Причина отказа](task-5-dom-navigation-fix1-review-package.md#L239) |

### Проверки и оценка

**Task quality — Approved.** Новых регрессий в пределах дельты не выявлено. В направленном Chrome-прогоне воспроизведены шесть ложных успехов, затем прошли все шесть исправленных проверок. В сохранённых полных прогонах Chrome, Edge, Firefox и WebKit прошли по 50 проверок. Всего 36 положительных вариантов, 148 ожидаемых отказов spec и 16 контролей самой обвязки. Записано завершение всех 200 PID и удаление временных каталогов. Семь точных проверок каталога, typecheck и lint прошли. Повторно браузеры при ревью не запускались. [RED](task-5-dom-navigation-fix1-red.log#L111) · [GREEN](task-5-dom-navigation-fix1-green-focused.log#L23) · [Итог по профилям и очистке](task-5-dom-navigation-fix1-cleanup.json) · [Статические проверки](task-5-dom-navigation-report.md#L151)

### Граница подтверждения

⚠️ Для принятого среза все 36 продуктовых пар остаются `not-run`. В Chrome у П1 наблюдался отключённый значок dialer. Скрытая разметка обосновывает селектор клавиш, но доступность открытой панели на стенде ещё предстоит проверить. [Наблюдение продукта](task-5-dom-navigation-observation.md#L9)
