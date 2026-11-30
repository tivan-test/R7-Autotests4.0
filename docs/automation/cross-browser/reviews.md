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

