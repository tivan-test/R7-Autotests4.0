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
