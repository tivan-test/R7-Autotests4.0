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
