# R7 cross-browser: состояние и передача агенту

## Текущий checkpoint — 02.12.2026: движки на сервере, первая десятка опубликована

Рабочий checkout:
`/Users/t1/R7/R7-Autotests4.0/.superpowers/worktrees/cross-browser-navigation-9`.
Ветка `release/cross-browser-navigation-9`. Исполняемая принятая редакция
`5984bf4dbf7d3ee1df8205cdc32d5d1483bb0792` опубликована в GitHub. После неё
сохраняется документационный checkpoint со свежим экспортом результатов;
точный финальный HEAD и состояние — в
`private/engine-runner-20261202/final-checkpoint.json` и `git log -2`.
Другие worktrees не менялись. Ранее существовавший untracked
`docs/superpowers/progress/2026-12-01-web-pc-formatting-handoff.md` сохранён
и не включён в этот коммит.

Документация дополнительно согласована с текущим Runner: README и START
уточняют `--check-env`, режим публикации по умолчанию, выбранные галочки и
повторную отправку результата. Гайды Juxt 3285 и 3286 обновлены в существующих
документах и перечитаны; их названия, расположение и доступ сохранены.
Копии опубликованного содержания — `docs/automation/guides/tester.md` и
`developer.md`. Разделы приёмки новых кандидатов сохранены. До/после и
квитанции сверки — `private/guides-engine-20261202/`. Это правка документации;
код, каталог и результаты тестов в ходе неё не менялись, прогонов не было.

Актуальная команда пользователя: обычный серверный Runner проверяет через
движки, без локальной установки брендовых приложений. Chrome/Edge/Яндекс →
Chromium, Firefox → Playwright Firefox, Safari → WebKit. Общий Chromium
исполняется один раз для выбранных названий. Отчёт явно показывает оба
значения; это не доказательство запуска брендовых приложений. Прошедшая
применимая попытка ставит выбранную отметку, падение/flaky снимает; skipped,
blocked, отсутствие исполнения и невыбранные колонки не изменяют отметки.

### Принято и опубликовано

- SM-0001–SM-0010: 30/30 продуктовых попыток + 3/3 setup, все retry0 pass.
- Операция `dcfb1236-8329-4f46-b943-7652cfc788a8`,
  02.12.2026 18:25:30–18:28:40 МСК; точный source `5984bf4...`.
- Linux Docker arm64 без эмуляции, Playwright 1.64.1;
  Chromium 156.0.8078.80, Firefox 157.0, WebKit 27.2.
- Для 33 попыток подтверждены процессы, исходники и редакция образа.
  Повторная независимая проверка spec/evidence и code review приняты.
- 71 служебная проверка / 1117 assertions, TypeScript и diff check прошли.
  Условные проверки установленного Яндекса и приостановленная campaign suite
  не считаются прохождением; результаты указанного продуктового прогона без skips.
- Отчёт Juxt 3514 опубликован через штатный `--resume-publication`; квитанция:
  published=true, 50 confirmed pairs, 10 confirmed writes. MCP-перечитывание
  всех десяти строк подтвердило пять отметок и свежие даты. Защищённые тексты,
  ID, UUID и ссылки не изменились; строка SM-0000 не изменялась.
- Исходники сценариев и бизнес-каталог не менялись; новых ID/копий нет.
- Полный `--list --browsers all` нашёл 1023 записи в 341 файле. Это discovery,
  а не подтверждённое выполнение всех 340 продуктовых сценариев.

Публичные материалы: `docs/automation/cross-browser/engine-runner-acceptance.md`,
`engine-code-review-20261202.md`, `engine-spec-review-20261202.md` в той же папке.
Локальные доказательства:
`private/runs/run/2026-12-02T15-25-30-255Z_dcfb1236-8329-4f46-b943-7652cfc788a8/`.
Команды, build/preflight/run/export logs, before/after Juxt, независимый
readback: `private/engine-runner-20261202/`. Исходный образ сохранён также как
`r7-engine-runner:5984bf4`; его ID — в `final-image.txt`.

### Точное следующее действие

Продолжать T5/T8 со следующей партией **SM-0011–SM-0020**: сверить текущие
строки и исполнение/общие helpers; при необходимости адаптировать существующий
код; собрать проверенную Git-редакцию; прогнать `--browsers all`; затем сильные
независимые spec/code reviews партии, исправления, адресная проверка и публикация.
Остальные 330 продуктовых сценариев пока вне этой приёмки. Не запускать повторно
весь набор ради уже опубликованной первой десятки. Общая матрица остаётся OPEN.
Для следующей сборки использовать `./docker/runner/build-image.sh HEAD` после
сохранения предназначенной для запуска редакции. Для публикации сохранённого
прогона нужен его исходный образ; не ослаблять revision/manifest/stale guards.

### Что исправлено и сохранено

Независимое ревью обнаружило и подтвердило исправление трёх дефектов архивов:
legacy WebKit не переносится в Safari без явных engineTargets; старые квитанции
с шестью колонками читаются без переназначения; удаление engine-полей из result
при сохранённом engine-plan отклоняется. Перед финальным прогоном штатный
read-only export обновил устаревший снимок Juxt. После публикации экспорт
повторён для актуальных таблиц в Git. Приостановленная автоматизация campaign
не включена в приёмку и не должна использоваться для регистрации кандидатов.

Первый новый preflight обнаружил стандартный readonly mount Docker init —
добавлено узкое разрешение. Партия `6a669fc2...` заблокировалась после SM-0001
из-за R7_NO_DOTENV в основном Runner; источник исправлен, worker guard сохранён.
Она не принята и не опубликована. Успешные пилот `a1177d8d...` и партия
`d1a43102...` остаются локальной историей; опубликован только финальный dcfb1236.
Все отчёты и исходный diff сохранены, старые результаты не переписаны.
Установленный ранее агентом Яндекс перемещён в
`/Users/t1/.Trash/Yandex-Codex-20261202-174227.app`; данные профиля не удалялись.
Старые STOP и branded checkpoints ниже — история, не текущая команда остановки.

## СТОП пользователя — 02.12.2026, после запуска batch1

Работа остановлена по прямому указанию пользователя. Пользователь уточнил:
прогоны должны выполняться серверным Runner, предпочтительно через движки;
установка фактического Яндекс Браузера на локальный Mac оказалась нежелательным
расширением. Следующее действие — обсудить выбор движков/настоящих браузеров и
честное обозначение результатов. Не возобновлять прогоны без команды пользователя.

Операция batch1 `954eecb6-bbc6-448f-a271-aaa1eb033881` прервана SIGINT.
В логе есть 13 завершённых продуктовых пар из 40, итогового result.json нет.
Партия НЕ принята, результат не публиковался. Дочерние процессы завершились,
native mount снят; оставшаяся блокировка PID14790 подтверждена как принадлежавшая
этой операции и освобождена после проверки отсутствия процесса. Приватная
квитанция: `private/cross-browser-resume-20261202/stopped-checkpoint.json`.

Сохранённые завершённые пилоты Linux/native SM-0001 остаются отдельными фактами.
Последние source changes остаются незакоммиченным рабочим diff; candidate object
`f3aed8841a9cdb051151d6b3e30f31d35b3c4da2` удерживается локальной ссылкой
`refs/codex-checkpoints/yandex-native-20261202`. GitHub и Juxt не изменены.
Установленный `/Applications/Yandex.app` пока сохранён; его удаление не выполнялось.

Новые изменения native/Yandex/publisher ещё не прошли итоговое независимое ревью.
Пилот Linux ранее принят только как ограниченный эксперимент. Полная совместимость
Яндекса, batch1 и весь кроссбраузерный план не завершены.

## Активное продолжение — 02.12.2026

Checkout: `/Users/t1/R7/R7-Autotests4.0/.superpowers/worktrees/cross-browser-navigation-9`.
Ветка `release/cross-browser-navigation-9`, исходный HEAD `91521b26f54a497876bca0da0e1777a626e00d54`.
Существующий untracked `2026-12-01-web-pc-formatting-handoff.md` сохранён.
Пользователь подтвердил T6 pilot SM-0001, затем исходный план партиями по 10
существующих тестов и сильное независимое ревью после реализации и прогонов.
Новые бизнес-сценарии/ID не нужны. Удалённые тесты не восстанавливать.

Проверка publisher обнаружила устаревшие обязательные колонки WebKit/Chromium.
Запись false поддерживается, но публикация в нынешнюю схему требует исправления T7.
До принятия исправления — локальные прогоны, без выдуманных браузерных отметок.

Обнаружен более поздний T6 отчёт в
`/Users/t1/R7/R7-Autotests4.0/private/t6-product-20261201-m3ya9n5e/task-6-experimental-product-report.md`:
две экспериментальные операции, частичные raw passes и failures; compatible
не установлен, источник попыток unknown. Старые разделы ниже неполны в этой части.

Пилот Linux завершён: операция `aa277ab5-2bb1-4ea2-8096-55f9941755bf`,
SM-0000 + SM-0001 retry0 passed; experimental, evidenceApplicable=false.
Независимый Astra high reviewer принял scoped spec/code/evidence; отчёт
`.superpowers/sdd/2026-11-30-r7-cross-browser/yandex-pilot-review-20261202.md`.
Замечание об устаревшем гайде исправлено.

Native Яндекс установлен из официального arm64 DMG: 26.11.0.2030, Apple Developer
ID Yandex LLC, Team 477EAT77S3, bundle ru.yandex.desktop.yandex-browser.
Добавлены проверка подписи, process binding и адресная передача пути в launcher
и Playwright. Первый sealed запуск выявил потерю verified binding, исправлено
через RED/GREEN. Операция `b307b7d1-a422-496d-b969-69fecd3cac64` — blocked, не успех.
Повтор `473185c5-b85d-460a-9cbc-812366cf1a34`: setup + SM-0001 retry0 passed;
process/source/revision verified, единственное оставшееся ограничение —
yandex-compatibility-unconfirmed. Каталог совместимости по-прежнему пуст.

Текущий кандидат `f3aed8841a9cdb051151d6b3e30f31d35b3c4da2` создан как Git object
без продвижения ветки для immutable сборки. Его изменения ещё не приняты ревью.
Native image `b68e1325e2a78c5a4c114266ba83c922382d0fa85fbbda9fdf8fbbbbb3fcc8b9`,
store `/Users/t1/R7/R7-Autotests4.0/private/t6-native-20261202`.
Разрешён только scope SM-0000..SM-0010 × пять профилей для согласованных прогонов.
Это разрешение запуска кандидата, а не приёмка готового покрытия.

Проверки: Yandex/environment 41 pass; publisher 62 pass; связанные
catalog/attempt/publication 73 pass, 3 opt-in skip; host 17 pass; typecheck 0.
Команды/логи/переданные тексты Juxt: `private/cross-browser-resume-20261202/`.
Начат batch1 SM-0001..SM-0010, core all local из sealed candidate.
Точное следующее действие: дождаться batch1-core, затем выполнить batch1-yandex
experimental local и сильное независимое ревью десяти строк + изменений Runner.
Галочки и даты Juxt в этом продолжении ещё не менялись.

## Partial release checkpoint - 2026-12-01

This release stops at the independently accepted T5 DOM-NAV batch, SM-0001 through SM-0009. Tested source: `34bec4e6ff169b8aff0538d3f2beea5e98ce69bc`; operation `08e48a4d-ad46-4804-bc1c-c5e746238e1b`; 36/36 product pairs and 4/4 setup passed at retry0. Only these 9 cases are the confirmed release scope. Other existing source files remain dependencies or unaccepted-for-release cases. Full T5/T8 acceptance remains OPEN.

User amendment 01.12.2026: registry uses browser names only. Safari column represents the explicitly agreed WebKit engine check; actual runtime identity stays WebKit. Removed WebKit/Chromium columns must not be recreated. This supersedes older table-label rules for this publication, without claiming the Apple Safari application ran. The old automated publisher is not yet adapted to this amendment; use local execution until that follow-up is independently accepted.

Release branch: `release/cross-browser-navigation-9`. [Scope, evidence and usage](../../automation/cross-browser/navigation-9-release.md). Product code in this branch is the exact tested source; only release documentation was added. This partial release does not accept or publish unfinished PROFILE/APPEARANCE changes.

Published and read back: GitHub branch `release/cross-browser-navigation-9`, initial commit `6f14702cae53a0cc7d651d45a381c27bdee389e0`; registry 3282 updated only SM-0001..SM-0009 with 36 browser marks and exact source links. [Publication receipt](../../automation/cross-browser/navigation-9-publication.md). Work on further scenarios remains paused. No fresh product execution is claimed by this documentation update.


Обновлено: 1 декабря 2026, 03:05 МСК (00:05 UTC). Рабочий журнал обновляется после каждого законченного шага.

## Latest live update: DOM-NAV source accepted, preparing commit

HEAD before commit `6dde90e21c85df40de397cd7bf4e0b99b45dc741`. DOM-NAV final source `6ffa2e9af0145f23e689cdd4662ec2f5635bd111fd0b174611e9d94df3d0d913`, delta `019d4454ec72c61616d8a6449a140d7bb34d46df59e34bdceb40e75753e36d06`, nine owners (six specs, catalog, two contract files). Both independent Astra scoped fix1 gates APPROVED, full reports read. Four Important topics closed. Final200contracts (36positive/148specnegative/16harnessfault controls) pass all4core, exactcatalog7/type/lint0, no active source/testhandles. Initial14cb patch preserved; controller verified full/delta/current9hashes/forward+reverse/index. Preparing exact9source+5docs commit; originalwriteridle. Product36pairs remain open.

Canonical early N3 local operation905ecaa5-a6b8-4016-be56-d605edc910a9 remains independently verified runtime proof on2c only (foursetup+fourSM1observedfirstpass; oldURLassert caveat). Partialacceptance.md+reviews preserve safe facts; matrix untouched/noJuxtresultwrites. Separate setup-only Chrome operationa3cc6ec0-5c29-4169-b00f-60abd975fbab refreshed expiredP1 state for readonlyprofile observation, zero product. Account not reserved; recheck currentlock before nextrealrun.

Runtime actor /root/native_canonical_audit prepares source-readonly delta audit for fixedDOM-NAV nineIDs+foursetup=40scope entries; targetcommit unknown until this commit, no build/admission/product GO yet. Next controller reads preflight, supplies acceptedcommit, builds fresh ownstore retaining originalN3 image/admission untouched, checksenv and runs36pairs underordinaryP1lock; actualdisabledSM7 kept as observedfailure/blocker, no weakening.

Mandatory consumer task-8-coverage-acceptance-brief.md ready for next source task while runtime boundedrun proceeds; then remaining T5 parties. DOM-PROFILE8 task-5-profile-brief.md + exactscope/actualreadonlyobservation ready and fullyread, no sourceGO; appearance9 separatelater. All runtimeobserver resources released at lastcheck. Prior sections below are historical.

## Active checkpoint: coverage accepted, canonical first-product in progress

N3 committed `2c7eb4cc5698553f7aec4464326e63a39f81ef69`. Pure coverage two-file patch `af3a3321ff98c706eea8b3a0ac2b6ade86c0a4793f0313fd9122010cff4d71eb` accepted by independent Astra spec and Sol code review. RED missingmodule, GREEN20/45, typecheck0, companion274pass/5opt-in skips/0fail. Preparing explicit2source+3docs commit. SDD task-8-coverage-report.md and both full reviews preserved. Minor literal parameter placeholders queued for the next projection/test edit. Normalization/target applicability/archival integrity/export remain open, with fully read task-8-coverage-projection-preflight.md.

Canonical N3 image `ee8b83541d91e4a35edf68f7c915572c21acaf2091d3bf76c6857f071d009ebb`, project manifest `1db9b840176d5897a79a9958eae54d171d14c8360f4de52e511556510f54efe5`, retained physical store `/Users/t1/R7/R7-Autotests4.0/private/t8-native-canonical-2c7eb4c.l2ZZVqra`. Audit/build full reports read, controller independently checked image/receipt/manifest/tree hashes. Exact eight-scope SM0000/SM0001 core admission authorized and written; sole product actor `/root/native_canonical_audit` (Sol high). Diagnostics session59407, private logs `/Users/t1/R7/R7-Autotests4.0/private/t8-native-first-product.o40ZrwcM`. Product allowed only after diagnostics and fresh shared lock owner check; P1 authorization persists. No result yet, all1424matrix rows remain not-run. Do not poll/kill agent-owned handle or detach its mount. Read task-8-native-first-product-report.md and receipt when READY.

Next source after coverage commit: fresh Sol for task-5-dom-navigation-brief.md + task-5-dom-shell-scope.md (nine IDs,36pairs); exact criteria/negative controls ready. DOM-PROFILE/APPEARANCE scope115lines now fully read, later separate batches. Source writer and product actor must not compete for accounts. Later revisions do not inherit early2c product passes without verified equivalence. Prior checkpoint sections below are historical.

## Текущий checkpoint — N3 принят, подготовка коммита

N3 принят независимыми spec/code-review после fix1. Три воспроизведённых случая reader закрыты: неоднозначная пара, явный duplicate, совместимость headerless uppercase40. Полные отчёты сохранены в reviews.md и SDD `task-8-native-attempt-{spec,code}-rereview-1.md`. Открытых Critical/Important N3 нет.

Финальный source patch `461a5e841911033c03d20af027502137fef52b645d307b2d86ae29f885a1775c`, 16 путей; delta fix1 `9d84af6426dc8a1c3e47d22580c82745e995deb74586293129234ccdf1b02de4`, два файла. Временный candidate `c268b89abe2e3334083d8c61ccccd658804c1008`: affected172pass/0fail/0skip, typecheck0, свежий normal native1/0skip за59.543с и четыре чтения original bytes после detach. Producer/host/cache неизменны после исходного actual3/0skip за145.106с с warmed A/B/C и сигналами; исходный Bun246/4skip/0fail, host32/4 opt-in skip. Пропуски не считаются успехом.

Controller прочитал оба полных re-review, сверил все16 файлов, оба патча/reverse, пустой индекс и отсутствие R7 mounts. Временные ресурсы убраны; активных проверок/handles нет. Source frozen. N3 подтверждает native-механизм, но ещё не означает текущий product pass: канонический input audit/admission/build и продуктовые пары остаются отдельным шагом.

После коммита N3 — короткая независимая инфраструктурная партия `task-8-coverage-brief.md`/preflight, параллельно подготовить допуск канонического runtime перед продуктом. Затем продолжить партии T5, начиная с прочитанного `task-5-dom-shell-scope.md` (DOM-NAV9,36пар); named-stickers/expiry готовы, profile/appearance scope готов, но controller его ещё не прочитал целиком. Все1424 продуктовые пары остаются not-run. Реальные аккаунты разрешены пользователем, перед использованием проверять текущего владельца общей блокировки.

## Читать сначала

1. Действующие AGENTS.md реального checkout.
2. [Спецификация](../specs/2026-11-30-r7-cross-browser.md).
3. [План](../plans/2026-11-30-r7-cross-browser.md).
4. Этот файл, затем существующие `docs/automation/cross-browser/baseline.md`, `inventory.json`, `reviews.md` и `matrix.csv`. Верхние таблицы содержат актуальное состояние; нижние датированные записи сохраняют историю.

## Текущая точка остановки

| Поле | Факт |
|---|---|
| Этап | N2 committed f15d8d7. N3 принят после fix1; подготовлен отдельный коммит. Coverage и канонический runtime допуск — далее, затем оставшиеся партии T5 и продуктовая матрица |
| Архитектура | Согласованы TypeScript + Playwright; Chrome/Edge/Firefox/WebKit; Yandex spike; Selenium только отдельным будущим решением |
| Репозиторий | `https://github.com/tivan-test/R7-Autotests4.0` |
| Исходная ветка | `coverage/web-pc-campaign` |
| Прочитанный HEAD | `8f5d0f6c3a1b123e6b0fbd14973b845ea20bc247` |
| Локальный checkout | `/Users/t1/R7/R7-Autotests4.0/.superpowers/worktrees/web-pc-01` |
| Ветка реализации | `feat/cross-browser-playwright` |
| Коммит реализации | HEAD `f15d8d735a63cab057ce05074a54d089990233fc`; T0 4a2915e; T1 1bc2e12; T2 26e845b; T3 f4fe7a4; T4 source80a2069/evidence07db067; T5 CLIP-INVITE17f679f, Native c031e10, Media446eab6, Clipboard529e7bf, Officec5297e7, Reactionsad2ed86; T6 06fffff; T7A1 96ecf4c; T7A2 3133992; T7B fe99c7d; T7C1 7b4c9a8; T7C2 43a2c34; T8N1 00701f5; T8N2 f15d8d7 |
| Незакоммиченные изменения | N3 frozen16 source/test + controller plan/handoff/reviews подготовлены к явному коммиту. Индекс пуст; 429 исторических untracked сохранены |
| Продуктовые прогоны этой работы | Не выполнялись |
| Изменения Juxt этой работы | 30.11 20:44 UTC: добавлены только пустые boolean WebKit и Chromium в 3282; 357/367 полных строк и прежние схемы/связи совпали before/after. Receipt task-7-migration-receipt.json; независимый post-review PASS task-7-migration-readback-review.md. Browser-результаты не публиковались |
| Независимое ревью реализации | T0–T4 и все перечисленные закоммиченные партии T5 приняты. Открытых Critical/Important этих партий нет; Minor — в `final-review-queue.md` |
| Следующий точный шаг | Закоммитить принятый N3 по манифесту, записать SHA, дать coverage source GO по готовому brief/preflight. До продукта выполнить канонический input audit/admission/build. Затем DOM-NAV и другие партии T5 с независимым ревью. Реальные продуктовые пары пока not-run |
| Блокеры выполнения | WebKit Linux не открывает native chooser; drawing SDK/DOM identity не подтверждены; для продуктового запуска нужен образ с актуальным кодом. Принуждение Chromium в 9 media specs исправлено в 446eab6 |

Разрешение пользователя: «займи аккаунты если тебе нужно» после вопроса об эксклюзивности П1/П2/П3. Аккаунты разрешено занять для продуктовых прогонов; повторного разрешения не требуется. П1 занят штатной блокировкой на время setup-only операции b61bb0ee, затем освобождён: процесс завершён, lock отсутствует. П2/П3 в этой операции не использовались. Перед следующим запуском снова проверить локальные процессы и владельца общей блокировки; чужие процессы/lock не удалять. Разрешение не подтверждает техническую готовность или успешный продуктовый запуск.

Не переносить старый гибридный дизайн из `outputs/r7-cross-browser-design.md`: он заменён текущей спецификацией. Не считать исторические Chrome/Safari галочки подтверждением branded Chrome/real Safari. Не принимать исторические числа кейсов за текущий каталог.

Подготовленные независимые задачи: SDD `task-5-named-stickers-scope.md` и `task-5-expiry-scope.md` готовы для последующих последовательных партий T5. Native build/launch N1/N2 реализованы и независимо приняты. Активный N3 добавляет отдельное основание immutable-native-image, привязку worker `_requireFile` и `TestInfo.file`, финальный seal и самодостаточный reader; этот вывод нельзя записывать как прямой `observedSha256`. Пока N3 не принят, положительного source/revision proof нет. Rosetta guest-main-unverified остаётся отдельным блокером применимости.

## Трекер задач

| Задача | Реализация | Spec-review | Code-review | Доказательство/коммит |
|---|---|---|---|---|
| T0 Baseline, inventory, критерии | done | accepted | n/a: документы | `4a2915e`; reviews.md |
| T1 Реестр браузеров | done | accepted | accepted | `1bc2e12`; reviews.md |
| T2 Projects и выбор пар | done | accepted | accepted | `26e845b`; reviews.md |
| T3 Аккаунты и сессии | blocked: продуктовая приёмка | accepted | accepted | `f4fe7a4`; реальные прогоны ждут актуального подтверждённого runtime; T5 media исправлен |
| T4 Среды и preflight | done | accepted incl runtime | accepted | `80a2069`; image c3f9691c…; native/Docker4/4 |
| T5 CLIP-INVITE (первая партия) | source accepted; product blocked | accepted native/Linux | accepted | `17f679f`; 40 product not-run |
| T5 Native picker (3 связанные категории) | source accepted; product blocked | accepted round3 | approved round3 | `c031e10`; 44 product not-run |
| T5 Media (9 сценариев) | source accepted; product blocked | accepted | accepted | `446eab6`; worker20/20, 5 Bun checks; 36 product not-run |
| T5 Clipboard message/description | source accepted; product blocked | accepted round3 | accepted round3 | `529e7bf`; последняя регрессия 16/16; 8 product not-run |
| T5 Office Word/Slides | source accepted; product blocked | accepted round1 | accepted, EOF round2 | `c5297e7`; 12/12 contracts; 12 product not-run |
| T5 DOM-MESSAGE-REACTION | source accepted; product blocked | accepted round1 | accepted round2 | `ad2ed86`; 20/20 contracts + RG-0192 4/4 после каждого исправления; 16 product not-run |
| T6 Яндекс spike / gate | source committed; product blocked | accepted round2 | accepted round2 | 06fffff; final T6+env34/34; совместимость не установлена |
| T7 Juxt и история результатов | A1 96ecf4c; A2 diagnostics3133992; B fe99c7d; C1 7b4c9a8; C2 committed43a2c34 | C2 accepted round2 | C2 accepted round2 | Full783f5df7…; original8+new2 closed; affected210/type0, independentcode6/spec3; actual source unknown/revision null. Additive migration verified, live product/replay open |
| T8 Полная матрица и документация | N1 committed00701f5; N2 committedf15d8d7; N3 in-progress | N1/N2 accepted; N3 pending | N1/N2 accepted; N3 pending | N2 final90708d31…; host32/actual2, Bun16/type0; N3 brief/preflight/rebase ready; coverage brief ready; full product0/1424 |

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

Добавлять каждую попытку с реальными значениями, включая провалы подготовки. Setup-only наблюдение ниже не является продуктовой приёмкой.

| Время | operationId | SHA / image | Команда | Браузеры/версии | Пар план/факт | Итог | Артефакт | Juxt readback |
|---|---|---|---|---|---|---|---|---|
| 30.11 21:05:57–21:06:36 UTC | b61bb0ee-a3de-4e7f-a55d-d390ff9e5362 | checkout 7b4c9a8, общие зависимости; source unknown, revision null | `./run-tests --runtime native --ids SM-0000 --browsers all --local` | Chrome159.0.8154.34, Edge158.0.4370.45, Firefox157.0, WebKit27.2 | setup4/4; product0/0 | exit0; 4 setup passed с первой попытки, evidenceApplicable=false | `private/runs/run/2026-11-30T21-05-57-755Z_b61bb0ee-a3de-4e7f-a55d-d390ff9e5362/`; SDD task-3-native-setup-observation.md | published=false |

Полные результаты хранить в предусмотренных Runner каталогах `private/runs/`; в этот файл не копировать секреты и storageState. Для передачи между машинами обеспечить доступ к приватным артефактам разрешённым способом, иначе указать evidence unavailable. Отсутствующий артефакт нельзя заменить воспоминанием агента.

## Последний synthetic runtime N2

Финальный N2 fix2: временный candidate f8a9f785…, host32/3 opt-in skip, оба N2 opt-in отдельно2/0skip за86.428с. Pass/retry/fail, PNG, host confirmation, lock в обе стороны, сигналы активной фазы и финализации130/143, потеря host с pass/unknown прошли. Report/логи и frozen90708d31… прочитаны, независимые spec/code-review приняты; коммит f15d8d7. Все собственные устройства, процессы и временные roots убраны, активных handles N2 нет. Синтетика не создаёт продуктовый зачёт.

В первоначальном добавочном dotenv unit-тесте ошибочный индекс argv передал undefined вместо temporary settingsDirectory и запустил штатное чтение private env в отдельном child. Исполнитель сообщил отсутствие вывода/сохранения реальных значений, внешних запросов и изменений; тест показывал только boolean и dummy-пробы. Guard явного временного пути и изоляция env harness исправлены и проверены до ревью. Production defaults сохранены; событие раскрыто в task-8-native-launch-report.md. Не перечитывать реальные env ради проверки этого события. Аккаунты/SUT/Juxt в synthetic прогонах не использовались.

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

## Historical initial checkpoint (superseded by later entries)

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

## Active T3 checkpoint 2026-11-30T11:41:24.134633+00:00

HEAD/base T3 `e935edd` (T2 code26e845b, documentation checkpoint e935edd). `/root/t3_implementation` Sol high received GO to implement exact task3 + recorded scope. All actual product runs/Juxt publication remain deferred until runtime/preflight/lock readiness T4; T3 code can be independently accepted/committed with its product checkbox open. `/root/t4_implementation` Sol high is READ-ONLY preparing lock/actual-browser evidence scope, no launches/builds/tests/edits. Next: T3 RED/GREEN/report, independent Astra spec and code review, fix rounds then commit; continue T4 to unblock real-browser verification.

Runtime lock evidence: T4 read-only agent confirmed cross-kernel flock is NOT coherent on current Docker Desktop bind mount (both cross-runtime challengers acquired exit0; same-runtime controls refused75). Own throwaway artifacts cleaned; actual runner locks untouched. New native/Docker entrypoints must share atomic directory guard, Docker retains legacy flock. Native product acceptance requires concrete no-old-runner cutover/exclusivity; no bypass flag authorized. User question pending: are configured P1/P2/P3 reserved exclusively across other machines/old runners? Continue code/build/service work, do not infer an answer from elapsed time and do not launch products until confirmed.

## T3 review checkpoint 2026-11-30T11:50:29.125835+00:00

HEAD e935edd. T3 implementer /root/t3_implementation (Sol high): 23 scoped source/test files, diff task-3-review.diff, report task-3-report.md in SDD workspace. Focused 27 pass/128 assertions, typecheck/lint/catalog pass; full explicit-path service suite session43390 in progress (owned by implementer). Independent spec reviewer /root/t3_spec_review Astra high active. T4 read-only preparation complete, no implementation GO. /root/t5_scope Sol high preparing batch map read-only; no source/test launches. No products or Juxt writes. Controller owns these docs; preserve prior 429 untracked campaign entries. Next: collect T3 verdict and suite, fix/review, independent code-review, commit scoped changes; then T4.

T3 review update: full service suite finished 302 pass / 4 skip / 1 fail, 307 tests, 3327 assertions, 200.47s. Sole failure: diagnostics fixture omitted new browserId field; fixing exact assertion. Clipboard and Word checks passed this run, earlier nondeterminism remains documented for T5. Spec reviewer found plain-Error URL/avatar timeout bypassing same-profile renewal; fix round1 active with original implementer. Full suite process ended; only scoped correction checks follow. No product or publication evidence.

T3 fix round1 ready: explicit UI wait timeout returns unconfirmed readiness, storage serialization/write failures remain outside probe catch; exact browserId diagnostic expectation corrected. RED reproduced, GREEN28/130 assertions, diagnostics4/218 assertions, typecheck0. Narrow task-3-fix1.diff; full task-3-review-final.diff. Spec scoped re-review /root/t3_spec_review and full independent code-review /root/t3_code_review (Astra high) running. No product tests, no active full-suite process, no commit yet.

T3 round2 active: spec found waitForURL default load added false failure for slow decorative image; code reviewer found post-launch setup self-block overwrote missing/skipped status. Both targeted fixes with regression checks assigned to original implementer, no commit. T4 remains prepared but not started; T5 scope read-only.

## T3 code closeout 2026-11-30T11:58:51.299764+00:00

Independent Astra spec/code accepted final task-3-review-final-fix2.diff against e935edd. Original timeout, introduced load wait and post-launch setup status overwrite fixed with RED/GREEN. Final accounts6pass and preparation/diagnostics18pass; typecheck/lint/diffcheck0. Full suite before fixes302pass4skip1fail, exact diagnostic failure fixed and targeted verified; no new fullsuite claim. Product checkbox intentionally open pending T4/exclusive P1/P2/P3. Commit subject `fix: scope account preparation to selected browser`. No active tests, no product objects/receipts/publication. Next GO T4, source readiness first then exact clean-SHA image build after reviewed commit.

## Active T4 checkpoint 2026-11-30T11:59:42.955163+00:00

T3 committed f4fe7a4487337bd3df277db9406821011068549b (26 scoped files including docs). /root/t4_implementation Sol high received GO from this BASE: exact task4 scope plus run-lock.ts/narrow env.ts. Controller owns docs. First code/preflight without auth, independent review and commit; only then exact clean-revision image build. No product/Juxt until user exclusivity and runtime/cutover readiness. T5 read-only map ready: task-5-scope.md/task-5-assignment.json in SDD,64 batches356unique IDs,1424corepairs; verified IDs/source hashes/manual+registry UUIDs/criteria. Priority risks10native skips,RG0285hiddenChromium,RG0294CDP,clipboard negative hang. Corrected: RG0122 shares drawing helper but does not itself call CDP. No active test processes at T3closeout.

T4 RED preparation underway; additional narrow run-attempt-diagnostics test seam authorized for synthetic preflight only, production has no CLI/env bypass. T7 scope-only actor found legacy campaign evidence/coordinator and web-pc-snapshot consumers requiring later contract adaptation. Additive schema IDs and non-CAS update limitations are under read-only analysis; no Juxt mutation or invented success. User asked continue after limits refresh; work proceeds, account-exclusivity confirmation still pending.

T4 precommit observations (not reviewed clean-revision acceptance): scrubbed native probe actual Chrome159.0.8154.34, Edge158.0.4370.45, Firefox157.0/r1555 available, WebKit missing, aggregateexit1/codeRevisionnull. Actor reports atomic guard cross-runtime contenders75 both directions, release/reacquire0,0700/0600 ownership preserved. Focused6pass/typecheck/lint0; synthetic diagnostics+SIGTERM check pending. Pinned Playwright WebKit-only cache installation authorized to remove missing-binary blocker; no package/lock upgrade/product launch. Exact logs/report forthcoming.

T4 stable-source review started: /root/t4_spec_review Astra high, exact 11-source/test-path task-4-source.diff. Final exact ./automation checks still owned by implementer; pinned WebKit cache install ongoing. No product readiness claim; Docker image build follows independent source reviews/commit.

T4 lock investigation supersedes earlier legacy-compatibility wording: fd9/FLOCK survives exec Bun, but independent Docker mounts can have different VirtioFS lock domains even for same hostfile; legacy flock can fail to exclude across those containers. New atomic guard is authoritative. Before product acceptance in BOTH native/Docker, drain all old local holders/containers and confirm account exclusivity; mixedold/new unsupported. Additional Docker/Docker guard proof pending. This is deployment limitation, not a passed legacy interlock.

T4 fixround1 stable:4initial spec findings fixed, finalexact14pass318assertions/typecheck/lint/shell/diffcheck0. Nativeall4/4emptyprofile0; WebKitr2370installed. Review artifacts task-4-fix1.diff/task-4-before-fix1.diff/task-4-source.diff/report; environments.md new. /root/t4_spec_review scoped and /root/t4_code_review independent full review (Astrahigh) running. No active tests reported; no sourcecommit/Dockerbuild/products/Juxt. Legacyfd retention proven but exclusion unreliable even samevisibledev/inode; reason not solelydomain mismatch, atomicguard authoritative.

T4 code-review identified two additional important issues: unverified ambient R7_BUILD_REVISION in native evidence/artifacts and discovery outside cancellation scope. Fixround2 assigned to original actor; exact SHA provenance or null, cancellation must end before further setup. No T4 commit/build yet. Prior spec4findings closed, sourcegate reopened for these corrections.

T4 round2 RED captured task-4-fix2-red.log:2fail/0pass for provenance/discovery cancellation before correction. Full code report task-4-code-review.md confirms only these2Important. Added narrowrun-result.ts to unified provenance scope; originalactor still sole implementer. Preserve all429prioruntracked snapshot entries.

## T4 source closeout 2026-11-30T12:31:13.068766+00:00

Independent Astra spec/code accepted task-4-after-fix2.diff vsf4fe7a4, all6findings closed across2rounds. Final15targetpass331assertions+planning9pass100, typecheck/syntax/diffcheck0; native4/4available, realdiscoverySIGTERM143/SIGINT130. Full reports now durable reviews.md; environments.md holds nativeobservations/cutoverlimits. Sourcecommit subject `feat: verify browser runtime before product runs`; SHA nextcheckpoint. T4 Dockerbuild/checkenv checkboxes remain open. Next exactarchive Linuxamd64 build and imageID+embeddedrevision+actualbrowserevidence. No products/Juxt, account-exclusivity question stillpending. CurrentnativeSHA null from dirty/untrackedtree; optionally verify clean committed source in separate temporaryworktree without deleting429historicalartifacts.

## Active build/T5 checkpoint 2026-11-30T12:33:00.649703+00:00

HEAD80a20692c7e1ba8824940c42b7bec9e282080dae. T4 source committed16files, allspec/codefindingsclosed. /root/t4_implementation verification-only: exactgitarchive80a2069 Linuxamd64 Dockerbuild session81013, log .superpowers/sdd/2026-11-30-r7-cross-browser/task-4-docker-build-80a2069.log, dedicatedComposeproject r7-t4-80a2069/newtag; oldimage preserved. Also cleantemporarydetachedworktree nativeprobe authorized, noauth/privatefiles, removeownonly. No T4productioncodeedits; actor may append environments.md evidence. /root/t5_clip_invite Solhigh sole sourceimplementer BASE80a2069, first10IDCLIP-INVITE only; task-5-clip-invite-scope/report forthcoming, full64batchmap initialization docs/automation/cross-browser/adaptation-batches.md. Controllerowns plan/handoff/reviews. ConcurrentT5synthetic work safe because Dockerbuilduses immutablearchive; no product/Juxt. Exclusiveaccounts question stillpending. Next collectbuildpreflight and batchreport, independentreviews beforecommit; preserve allprior429untrackedartifacts.

T4 clean-native verification succeeded at exact80a2069: temporarydetachedworktree had onlyignoredper-package dependencylinks/no privatedirectory/scrubbedenv; all4available, exit0, environment andallbrowserevidence exactSHA. Ownworktree removed, log task-4-native-exact-80a2069.log. Dockerbuild reached finalexport; actualDockerpreflight stillpending.

T4 actualDocker verification reported success: exactarchive80a2069 buildexit0, dedicatedimage r7-t4-80a2069-runner:latest, localID sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756,linux/amd64; embeddedrevision80a2069/Bun1.4.4/PW1.64.1. Exactarchivedwrapper check-envall scrubbedisolatedCompose exit0, all4available, Ubuntu24.04x64,daemonARM64/DockerDesktop29.9.2,emulationtrue. Oldimagef23687 preserved. Runtime report/docsbeingfinalized then independentartifactgate; no product/Juxt. Newimage is dedicatedproject, defaultoldprojecttag not yetdeployed/cutoverpending.

## T4 complete / T5 active 2026-11-30T12:40:19.783412+00:00

T4source80a2069 and runtime independentlyaccepted by /root/t4_spec_review; allT4checkboxesclosed. NativecleanexactSHA4/4, Dockerexactarchive4/4/exit0; imagec3f9691c… Linuxamd64/ARMdaemon emulationtrue. Runtime report/review now durable reviews.md. Controllerdefaultcutover proof task-4-default-cutover.json: defaultweb-pc-01-runner nowverifiedsameimage; oldf23687 image retained. dockerps empty/noRunner/no guard checked beforetag; this doesnotconfirmothermachinesaccountavailability. T4allownprocesses/worktree/tempscleaned, stagedimagekept. T5actor /root/t5_clip_invite sole sourceimplementer, knownscope10cases, nativeclipboard ordinaryawait validatedChrome/Edge/Firefox, WebKitcharsetdiagnosisongoing; adaptation-batches.md initialized. No products/Juxt, all1424productpairsnot-run. Next batchreport and independentreviews, thencommit. Pendinguserexclusiveaccounts remainsrequired beforeactualT3/T5acceptance.

T4 factualdocs committed07db067 (image remains exactsource80a2069). T5CLIP-INVITE firstbatch realhelper WebKitRED then explicitHTMLcharsetfix4profileGREEN; combinedDOCX5pass/assertionfile12pass/catalog5pass/typecheck/lint0 reported, stable report/diff pending independent review. 40productpairsnot-run. No sourcecommit yet.

## T5 CLIP-INVITE code closeout 2026-11-30T12:54:07.517493+00:00

Independent Astra spec (includingLinuxfacts) and Solhigh code accepted4filebatch; no blockingfindings. Native4clipboardprofiles+diagnosticChromiumDOCX5pass; Linux3ROoverlay on imagec3f9691c5pass45assertions43.65s, noauth/network, containerremoved. Originalhelperspecs/catalog unchanged except sharedlocaleditor UTF8, sourceSHAregisteredfiles unchanged. Newmap356IDs64batches validated. Sourcecommit subject `fix: preserve invitation clipboard contract across browsers`. All40productpairsnot-run; globalT5notcomplete. Deferredminor:lastunfinishedpollretrydiagnostic, finalreviewpointerreviews.md. /root/t5_native_scope Astra completedread-only11cases44pairscope and realLinuxfeasibility: bundledChromiumbaseline4pass; brandedChromeCancel/filterproven; Edge/FirefoxshowOSwindowsbutoldcontrollerrejectstitles; WebKitbutton→inputclick noOSwindow/events. No productruns. Nextfreshnativeimplementer, samecriteria/noCDPfallback/nofakeCancel.

## Active T5 native checkpoint 2026-11-30T12:57:42.589230+00:00

HEAD17f679f618eabefc2124ce0e9f350e13f18ff3fc. CLIP-INVITE committed7scopedfiles(includingmap/docs), independentAstra spec+Solqualityacceptednative/Linuxsynthetic,40productsnot-run. Fresh /root/t5_native_implementation gpt-6.2-astra high GO on sharednative3category/11casebatch BASE17f679f; reads task-5-native-scope.md thenwrites exactimplementation-scopebeforeedits. Onlycodeimplementer, no product/Juxt/commits/subagents. Controllerownsplan/handoff/reviews, actorbatchdocs/fixtures/specs/catalogchecks. T4verified/defaultDockerimagec3f9691c stillsource80a2069 (doesnotincludeclipboardcommit); sourceoverlays onlysynthetic and explicitlylabelled. NextcollectnativeRED/GREEN/report, review, scopedcommit. Newproductimage requiredlater; userexclusiveaccounts questionstillpending.

T6 read-only prep: Yandex binary absent in knownhostpaths/exportedenv and verifiedDockerpackage/canonicalpath; no launchedYandex. Newcompatibilityrecords must include exact osVersion plusos/arch/browser/PW; missingactualversion cannotmatch, no fabricatedrecord. task-6-scope.md forthcoming. T5nativepreedit implementation scope saved; actor investigates actualdialog ratherthanAPI substitutions.

Additional ordered prerequisite: nine media specs still explicitly override channel to chromium (RG0066/67/68/0118/0136/0137/0140/0141/0142), confirmed by rg. T5media batch must correct routing before real T3 RG0066 branded-profile acceptance. T6read-onlyscope complete task-6-scope.md with osVersiongate/experimental publication-protection plan and missingbinaryfacts. No productruns; userexclusivity stillpending.

Nativegroup ongoing: physicalWebKitinput/label/button noOSchooser; possiblemissingportal/backendunderdiagnosis. Bounded isolatedtemporaryderivedimage/aptprobe authorized ifevidencewarrants, noverified/defaultimage mutation orPW/Bunupgrade, noauth. Chrome/Edge/FF dialogrole/transientPID observed. OldhelpermeaningfulRED omittedCancelwasaccepted; currentChrome7contractchecks passed, restpending. Sourcefilesnotreviewedyet.

Native reviewcheckpoint: task-5-native-review.diff f11e03d… exact18paths andreportready, finalLinuxprofileschecksongoing(Chrome8/8,Edgeinprogress). /root/t5_native_spec_review Astrahigh reviews. PortalA/Bscratch085b1c7 foundbackendworksforGTKcontrolbutWKnoOSrequest; no sourceDockerfilechange. Mediaread-onlyscopeready9cases task-5-media-scope.md; nextafter nativeaccepted. No products/Juxt or nativecommit yet.

## Native picker: принятый checkpoint — 2026-11-30T14:19:56.865523+00:00

Checkout: `/Users/t1/R7/R7-Autotests4.0/.superpowers/worktrees/web-pc-01`, ветка `feat/cross-browser-playwright`. HEAD до коммита — `17f679f618eabefc2124ce0e9f350e13f18ff3fc`. Сохранены все 429 прежних untracked записей, индекс перед staging пуст. После трёх раундов исправлений независимо приняты 18 файлов трёх связанных категорий / 11 сценариев. Полный reviewed diff SHA-256 `29426667c002b32e69fe80ce2d61fd4a25b315a22422a65dbe9eadba306862fc`; текущие исходники побайтово сверены с ним. Затем контроллер обновил только три строки статусов карты и свои документы.

Команды, результаты, критерии, исправления и ограничения сохранены в `docs/automation/cross-browser/reviews.md`, разделе Native picker. Полный отчёт: `.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-native-report.md`. Последние independent gates: `task-5-native-spec-rereview-3.md` и `task-5-native-code-rereview-3.md`; source-close cleanup отдельно принят в раунде 2. Финальная правка: по 3 новых и 4 связанных pass в Chrome/Edge/Firefox, ещё 3 Chrome; typecheck/lint/diff check — 0. WebKit visible — 1 fail, прежняя калибровка folder также fail. Все 44 native и все 1424 core продуктовые пары остаются not-run; продукт и Juxt не затрагивались.

Локальные проверки использовали image c3f9691c с source80a2069 и read-only overlays. Default image по-прежнему не содержит текущую партию; перед продуктовым запуском собрать точную принятую редакцию. Эксклюзивность аккаунтов всё ещё не подтверждена. Дополнительный обязательный порядок: исправить 9 media specs, принуждающих Chromium, до реальной приёмки T3 RG-0066. Нативный WebKit Linux и неизвестная делегация поля в продукте остаются документированными ограничениями.

Следующее действие после scoped commit: свежий implementer T5 media. Подготовлены `task-5-media-scope.md` и `task-5-media-probe-report.md`: в изолированном Linux c3 все 4 профиля дали 8/8 живых наборов audio/audio+video; остановленные треки ended. WebKit показал кадр 640×480 в отдельной пробе с доверенным кликом; первая 0×0 сохранена, единственная причина различия не заявляется. Все процессы/контейнеры пробы закрыты. Это capability, а не доказательство Playwright Test worker routing или 36 продуктовых пар.

Дальнейшие read-only карты в SDD: `task-5-drawing-scope.md` (RG-0294/CDP, RG-0122 общий helper, 8 пар); `task-5-remaining-clipboard-scope.md` (4 партии, 5 ID, 20 пар); `task-6-scope.md` и `task-6-binary-prep.md` (официальный Linux DEB найден в метаданных; подпись/пакет/установка/запуск не проверены); `task-7-scope.md`; `task-8-scope.md`. Они не являются реализацией или принятыми продуктовыми результатами.

Для итогового whole-branch review сохраняются Minor: диагностика последней clipboard-попытки из CLIP-INVITE и молчаливый выбор первого значения `R7_NATIVE_PROFILE` из Native picker. Все сохранённые native-команды использовали один явный профиль. Архивы исходных diff, фиксов и логов остаются в SDD workspace; промежуточные события этого продолжения сохранены в progress.md, здесь оставлен актуальный компактный checkpoint.

## Коммит Native picker и начало Media — 2026-11-30T14:22:05.800824+00:00

Native picker сохранён в `c031e109406ddd0673e2587f08d6b1999ef68ae9` (`fix: preserve native picker contract across browsers`), ровно 21 файл: 18 файлов партии и 3 документа контроллера. Перед записью 17 файлов вне metadata карты побайтово совпали с reviewed diff; в карте после ревью обновлены только статусы трёх строк. Staged paths проверены точно, diff check завершился с кодом 0. После коммита tracked tree был чистым, все 429 прежних untracked записей остались. Push/merge не выполнялись. Запись коммита: `.superpowers/sdd/2026-11-30-r7-cross-browser/task-5-native-commit.json`.

Свежий `/root/t5_media_implementation`, модель gpt-6.2-sol high, получил GO на 9 сценариев медиапартии по `task-5-media-scope.md` и `task-5-media-probe-report.md`. Сначала точный pre-edit scope, затем meaningful RED маршрутизации реального Playwright Test worker и общая media fixture с подтверждёнными тестовыми устройствами. Отчёт — `task-5-media-report.md`. Это единственный исполнитель исходников; контроллер ведёт plan/handoff/reviews. Product/auth/Juxt по-прежнему не выполняются, 36 media pairs not-run.

## Независимая подготовка среды T6 — 2026-11-30T14:27:29.870903+00:00

`/root/t6_scope` (Sol high) получил разрешение построить отдельный диагностический Linux amd64 образ поверх точного T4 image c3f9691c, используя официальный Yandex stable 26.11.1.1112-1. До установки обязательны проверка подписи InRelease, связанного SHA-256 пакета и simulation зависимостей. Запрещены замена default tag, обновление стека/core browsers, host packages, private mounts и продуктовые действия. После сборки — только штатный T4 identity/launch/close preflight с явным executablePath, в одноразовом network-none контейнере. Это проверка среды, не реализация T6 gate и не принятие совместимости. Отчёт: `task-6-environment-probe-report.md`; точный image ID и handles будут записаны по мере выполнения. Исходники образа останутся 80a2069, перед продуктом нужен актуальный образ.

Единственный исполнитель production остаётся `/root/t5_media_implementation`. Его точный pre-edit scope сохранён в `task-5-media-implementation-scope.md`. Explicit-path контроль — синтетический Chrome с настоящим Chrome, без подмены Yandex.

## Media GREEN and T6 build - 2026-11-30T14:32:38.330634+00:00

Media RED: old Chrome and Edge workers both launched /ms-playwright/chromium-1248/chrome-linux64/chrome (Chromium 156.0.8078.80), exit 1 from actual executable validation; task-5-media-red.log. Current MEDIA-ROUTING: 5/5 projects, 30 assertions, four core profiles plus an explicitly named Chrome executablePath project. Each verified three independent contexts, insecure-origin rejection, native audio/audio+video tracks and ordinary/late track cleanup. Typecheck/lint exit 0 reported; related checks and final report/diff remain in progress. Dedicated automation/checks/cross-browser-media-worker.test.ts is approved to isolate this Linux contract. Evidence uses explicit source overlays on immutable c3 base, not a clean build of the current commit.

T6: official InRelease signature verified by gpgv exit 0, key fingerprint 224974DB7FED6DECB7D855EF60B9CD3A083A7A9A. Signed index and downloaded DEB match pinned version/size/SHA. APT simulation: 0 upgrades, 0 removals, only Yandex and squashfs-tools additions. Build session 16997; Docker CLI PID 93652; tag r7-t6-yandex-diagnostics:26.11.1.1112-1-t4; context /tmp/r7-t6-yandex-0SlsjUqD/context; log task-6-yandex-docker-build.log. Exact command is in task-6-environment-probe-report.md. One bounded network-none preflight is authorized after package attestation, with main media checks completed. Before resuming, inspect this operation rather than repeating it or killing unknown processes. Default image and repository dependencies remain unchanged.

Media initial spec review: `task-5-media-spec-review.md`, reviewed diff8a0b0202 (18 paths). Routing/capture evidence accepted as synthetic; two pre-existing manual-criteria gaps require repair in this batch: RG-0136 lacks initial received-video proof; RG-0142 accepts zero target reaction controls. Controller ruled that the binding manual criteria override routing-only implementation scope; extend exact files before fix1 and preserve identity/hash contracts. No media commit.

T6 environment probe finished. Diagnostic image sha256:cc1945b27dd7e8d3b13412f6305f6b54542c24438f3ddde9ad4963bd85d89563, tag r7-t6-yandex-diagnostics:26.11.1.1112-1-t4. Report task-6-environment-probe-report.md and unchanged task-6-yandex-preflight.json preserve signature/hash/package provenance, exact build and preflight commands. First build16997 failed on local APT --no-download behavior; controlled offline reproduction and recovery are documented. Final build73710 and attestation/preflight/cleanup all exit0. Package delta is exactly Yandex26.11.1.1112-1 and squashfs-tools. Official process identity and one headless launch/close passed T4; no process/container left. Temporary context, host DEB and base alias removed; diagnostic image remains, default c3 unchanged. BrowserVersion26.11.1.1112 is verified package version. The field engineVersion26.11.0.0 is only the Browser.version protocol string; actual Chromium build was not established. This is not compatible status, product spike or an independently accepted T6 implementation. T6 gate/allowlist and representative product attempts remain pending.

## Current checkpoint - 2026-11-30T16:02:23.202532+00:00

Checkout: /Users/t1/R7/R7-Autotests4.0/.superpowers/worktrees/web-pc-01
Branch: feat/cross-browser-playwright. Current HEAD:529e7bf46871f24c22c5cd2073e6c6827db9f5f7.

Media is committed446eab6 (24exactpaths), following independent spec/code acceptance. Final source snapshot70fe75f2; 5Bun/38assertions/20PWchecks in isolatedLinux, defaultDarwin5skip and explicitguardfail.9specs/36productpairsnotrun. See durable reviews.md and SDD task-5-media-report.md/task-5-media-commit.json.

Clipboard pair RG0193/RG0264 source accepted by BOTH independent Astrahigh reviewers after3fixrounds; original implementerSolhigh. Final7path reviewed diffd8c1ed6b9359ab59641e2c3136b41b8d5fd75ae2146410fe5dfd970cfa28bdb8, latest2path fixfd1d8a743c90bb8fa3e1f10f70a5bfb35c68bfba950db4eaeae263b282f51843. Findings fixed: rawNBSPfalseempty/paddedfalseexact, childspan assumption missingactualdirecttext, discardedinlinebody suffix. Bothroles now require fullvisiblebody excluding archive-backed footer/status, unique actualrowID, rawempty/rawpastedtext, actualnativeclipboard and onecopyclick. FinalMESSAGE12pass324assertions4core; Description4core proof retained at unchangedSHA. Catalog5/type/lint/diff/discovery0; default16skip; missingFirefox/explicitDarwin fail. All8productpairsnotrun. SDD task-5-clipboard-pair-report.md, {spec,code}-rereview-3.md, controller-manifest-fix3.json, source/fix snapshots and allRED/GREEN logs preserved. Clipboard batch committed529e7bf, exact11paths; sourcehashes matchedreview, indexempty andtrackedtreeclean aftercommit. Noactiveclipboardcontainer;429historicalgroupeduntracked preserved. See task-5-clipboard-pair-commit.json.

Exact next action: continue active /root/t5_office_clipboard_implementation (Solhigh), GO delivered atBASE529e7bf. It is the sole sourcewriter. Read task-5-office-clipboard-implementation-scope.md and original task-5-remaining-clipboard-scope.md Office sections. Office3cases RG0241/RG0242/RG0292,12productsnotrun,4sourcepaths provisionallyaccepted. ScopeBASE mustbe529e7bf; verify currentsharedAPI. Its oldscope says rerun8previousclipboardcontracts; actual currentfile has16, so rerun ALL16 if sharednative-clipboard-source changes. No repeated unchangedT4wholepreflight needed forsynthetic; actual4profileprocesslogs required. Sourcewriter onlyone. Separate reviews/fixes/commit follow. /root/t5_remaining_contract_map finished read-only reuse/gap mapping:52remainingprimarybatches/317IDs, report task-5-remaining-contract-map.md. Suggested nextafterOffice: DOM-MESSAGE-REACTION, named-pack subsetSM0068/SM0090, then expiryRG0179. No acceptance implied.

T6 preparation: diagnosticYandex imagecc1945b2 uses source80a, signedofficial26.11.1.1112-1 verified and identity/launch/closepassed. Defaultc3 unchanged. New network-none blank-page UAprobe exit0, noleftovers: nativeYandex advertisesLinux/YaBrowser; configuredprojectUA advertisesWindows/Chrome withoutYaBrowser. Exact TS/shell/log/JSON/report task-6-yandex-ua-probe*. Mainconfig unchangedfrom80a. ControllerRuling recorded in task-6-scope.md: preserve nativeUA fordesktopprofiles, retainviewport/inputdefaults, verify setup/productconsistency inT6. No sourcefixyet. Identity staysprocess/package; protocol26.11.0.0 and UAChrome154 do not establish actualChromiumbuild. Gate/experimentalpublicationbarrier/compatible allowlist remainpending; no productspike or compatiblefact.

T7 source drift refreshed by independentAstra at446eab6: read task-7-scope-refresh.md WITH originaltask-7-scope.md afterT6actualinterfacesland. Use T4evidence/fullplan but bindactualprocess toattempt; loneobservedattempt2/pass mustnotbe stablegreen. Validate version/evidence/experimentalflag beforeexternalwrites. T8scope remains prepared.

Product auth/run/Juxt stillunrun. ExclusiveP1/P2/P3 acrossmachines/legacyrunners notconfirmed; unansweredasyncquestion is not approval. All1424coreproductpairsnotrun. DefaultDocker c3/source80a needs accepted-source rebuild beforeproduct. NativeWebKitLinuxOSchooser unavailable; drawing SDK/DOMidentity unverified. Continue independent source tasks whiletheseacceptanceboundaries remainopen.

DeferredMinors forfinalwholebranchreview: CLIP-INVITE unfinishedpoll diagnostic; NativeCSVprofile silentlyfirst; MediaVIDEO-BASELINE outermarker; Clipboarddescriptionhelpername fixed220. See final-review-queue.md and originalreports. No push/merge.429historical groupeduntracked entries preserved. Intermediate checkpoints from this continuation were condensed here; fullchronology remains progress.md and reports, with acceptedMedia checkpoint also inGit446eab6.

Clipboard pair sourcecomplete commit529e7bf46871f24c22c5cd2073e6c6827db9f5f7 exact11paths reviewedsource7samehash, metadata4updated. Trackedclean/indexempty aftercommit;429historicalgroupeduntracked unchanged; no push. GO Office originalSolhigh actor BASE529e7bf, fourapprovedsourcepaths, RG0241/RG0242/RG0292, 12productsnotrun; sharedtransportchange requires ALL16priorclipboardcontracts. Exactnextaction inspectOfficeRED/GREEN/report, thenindependentreviews. Remainingcontractmap completed52batches317IDs, pendingcontrollerreadbeforeusing recommendations.

Office: исходный отчёт завершён, контроллер сверил patch `bf483aff700180bc926a178ed4c121756cc2ff5d8431b57f11da1b870e7c87b4`, hashes и логи. RED: 4 pass / 8 fail; GREEN: 12/12, 420 assertions; прежние clipboard-контракты: 16/16, 392 assertions. Процессы завершены. Typecheck/lint/catalog/discovery и диагностика отказов сохранены в `task-5-office-clipboard-report.md`.

Текущее точное действие: дождаться исправления раунда 1 от `/root/t5_office_clipboard_implementation` (Sol high), затем вернуть изменение независимому spec-reviewer `/root/t5_office_clipboard_spec_review` (Astra high). Его `task-5-office-clipboard-spec-review.md` нашёл Important: повторные физические paste не обоснованы наблюдением асинхронного Office copy. Сохраняемый прежний poll читал clipboard без повторного действия. Исполнитель меняет только Office `copyFreshText` на одну вставку после copy и явный отказ при пустом значении/sentinel; контракт должен проверять ровно две вставки с учётом начальной калибровки. Нужны RED против принятого на ревью снимка и GREEN в четырёх профилях. После spec acceptance — отдельный свежий code-review, исправления и scoped commit. Все 12 продуктовых пар остаются `not-run`.

Следующий исполнитель `/root/t5_message_reaction_implementation` (Sol high) закончил read-only подготовку `task-5-message-reaction-implementation-scope.md`; исходники и проверки начнёт только после GO и коммита Office. Четыре сценария: SM-0119, RG-0190/0191/0192, 16 продуктовых пар `not-run`. `/root/t6_implementation_scope_refresh` (Astra high) параллельно сверяет подготовленный T6 с текущими API, без правок и запусков. Эти подготовки не являются приёмкой.

## Принятие исходников Office

Оба независимых ревью приняли окончательный diff `3081b599911e51270ddac405b49d50ba42ee8fa42c87a409053042c4123f9613` после раунда 1. В GREEN — 12/12, 456 assertions; 36 серий по четыре доверенных события. Два файла исправления: `copyFreshText` и его контракт. Общий `withCopiedText` остался побайтово прежним, поэтому результат 16/16 предыдущих clipboard-контрактов применим. Подробности и команды — `task-5-office-clipboard-fix1-report.md`, независимые gates — `task-5-office-clipboard-spec-rereview-1.md`, `task-5-office-clipboard-code-review.md`; controller manifest `task-5-office-clipboard-controller-manifest-fix1.json`. Minor о непокрытой отдельной пустой вставке передан в итоговое ревью; текущая реализация пустоту отклоняет. Все 12 продуктовых пар остаются `not-run`.

Точное следующее действие: scoped commit четырёх исходных файлов и пяти документов контроллера, записать SHA; затем GO подготовленному `/root/t5_message_reaction_implementation`. До GO source frozen, индекс пуст. Условия продукта не изменились: эксклюзивность П1/П2/П3 не подтверждена, auth/product/Juxt не выполнялись. Старые 429 grouped untracked записей сохраняются, push/merge не выполнялись.

T6 read-only сверка завершена: перед реализацией прочитать `task-6-current-implementation-scope.md` вместе с исходными brief/scope. Там перечислены передача закреплённого executable во все фазы, fail-closed при отсутствующей привязке, сохранение experimental до probe и при прерывании, ранний resume-барьер до token load и центральный барьер публикации. Это подготовка, не реализация T6.

## Текущий checkpoint после коммита Office

HEAD `c5297e7bd78f56f3b189228e6920190610b4ab8f`, ветка `feat/cross-browser-playwright`, checkout `/Users/t1/R7/R7-Autotests4.0/.superpowers/worktrees/web-pc-01`. Коммит Office содержит ровно 9 путей: 4 source и 5 документов. Перед записью все source hashes совпали с итоговым manifest-fix2; финальный diff `a2598777d1540cf095a12e0c9307275b84b4ac77bd6b08a686139aae2a947af9`. Ревьюер отдельно принял удаление ровно одного лишнего LF. Проверка индекса прошла, после коммита tracked tree был чист, 429 прежних grouped untracked сохранены. Запись — `task-5-office-clipboard-commit.json`. Push/merge не выполнялись.

GO получил `/root/t5_message_reaction_implementation` (Sol high), это единственный исполнитель исходников. Выполняет `task-5-message-reaction-scope.md` и `task-5-message-reaction-implementation-scope.md` на базе c5297e7. Точное следующее действие: дождаться `task-5-message-reaction-report.md`, сверить дифф и результаты, отправить на отдельные независимые spec/code-review, исправить замечания и сделать scoped commit. Source helpers менять только при доказанной неисправности; корректное исходное поведение во всех профилях сохранять. Все 16 продуктовых пар этой партии и все 12 Office пар остаются `not-run`; exclusivity/auth/product/Juxt ограничения выше действуют.

Уточнение команд discovery: `./run-tests --list` по умолчанию использует Docker/Compose и подключает `private/auth` и `private/runs`, несмотря на диагностический режим. Исполнитель реакций обнаружил это после выполнения list (16 product + 4 setup registrations); setup, продукт и авторизация не выполнялись, чтение секретных данных не наблюдалось. Эта команда не соответствует ограничению партии «без private mounts», отклонение сохранено в отчёте. Для дальнейшего mount-free discovery использовать `R7_NO_DOTENV=1 ./run-tests --runtime native --list …`. Изолированные синтетические контейнеры реакций имеют только согласованные source overlays. Не смешивать их доказательство изоляции с обёрткой discovery.

## Реакции закоммичены; начат независимый T6

`ad2ed86d335fc9b05cad00348b0542ea8a828feb` содержит один файл контрактов и четыре документа. Перед записью source hash совпал с принятым `e4e41d0b…`, полный diff `cffce017…`; staged set и diff check проверены, после коммита tracked tree чист, прежние 429 untracked сохранены. Запись `task-5-message-reaction-commit.json`. Независимые gates: `task-5-message-reaction-spec-rereview-1.md` и `task-5-message-reaction-code-rereview-2.md`. Исходные 20 контрактов прошли, финальный RG-0192 отдельно 4/4, остальные части неизменны. Все 16 продуктовых пар `not-run`.

Следующий actor `/root/t6_yandex_implementation` (Sol high) получил GO на базе ad2ed86. Требования: `task-6-brief.md`, `task-6-scope.md`, `task-6-current-implementation-scope.md`, `task-6-implementation-scope.md`. Gate: точная проверенная identity, пять полей совместимости с osVersion и буквальный пустой каталог; явный экспериментальный Yandex local; маркер в плане/результате при blocked/interrupted; запрет публикации до токена и до любых внешних действий; canonical executable во всех фазах; native UA с сохранёнными viewport/input. T7 schema/actual-attempt evidence отдельно, без расширения этой партии. Истинные продуктовые проверки не разрешены до эксклюзивности аккаунтов.

Решение о порядке: пока T5 product acceptance блокирована, после ограниченной партии реакций выполнять независимые T6/T7. Остальные T5 партии, drawing и native ограничения не закрыты и не пропускаются. Не помечать всю T5 завершённой. Source writer один, контроллер ведёт документы. Перед остановкой сохранить актуальные handles и точное следующее действие.

T6: исходный RED на ad2ed86 дал 2 pass / 14 fail по отсутствующим gate, флагу, привязке, native UA и защите публикации. Точные pre-edit paths добавлены в `task-6-implementation-scope.md`; новая проверка `automation/checks/cross-browser-yandex.test.ts`, синтетический Runner в `automation/checks/fixtures/yandex-runner/`. Исполнитель вводит внутренний `R7_YANDEX_VERIFIED_EXECUTABLE` для дочернего процесса, отдельный от входного пути проверки. Родитель не должен доверять уже имеющемуся значению этой переменной; discovery остаётся без бинарника/аккаунтов. Итоговый API и доказательства пока не приняты, source работа продолжается.

Для T7 выполнено только чтение схем Juxt 3282/3288 в 16:58:52 UTC: 19 колонок реестра, 14 ручного каталога. Отдельных WebKit/Chromium нет, Safari существует и сохраняется. Снимки `task-7-live-schema-3282.json`, `task-7-live-schema-3288.json`, пояснение `task-7-live-schema-note.md` в SDD. Строки и галочки не изменялись, write tools не вызывались. Перед фактической миграцией проверить актуальную схему ещё раз. Это не продуктовый прогон и не приёмка T7.

T6 исходный отчёт завершён: `task-6-report.md`, 18-path `task-6.patch` SHA-256 `4aaa94368b7a953effe56a9c182983203d8f227ed77bc47e20e1e0ac56567d9f`, controller manifest сохранён. Содержательный RED 2/14, GREEN 18/18 (225 assertions), соседние 66 pass + 5 честных Media skip, typecheck/lint/list pass, неправильный путь blocked. Исходный spec-review Astra (`task-6-spec-review.md`) нашёл Important: после добавления корректной записи JSON выводит `status: string`, и run.ts не компилируется (TS2345). Каталог на диске остаётся `[]`; воспроизведение подставляет запись только в память TypeScript compiler host. GO fix1 дан первоначальному Sol actor. Дополнительный независимый SIGTERM после probe подтвердил все 13 утверждений о сохранении маркеров.

T7 `/root/t7_publication_implementation` (Sol high) готовит read-only `task-7-implementation-scope.md`; source GO не дан. Для трудной части фактических PID обычного Playwright worker и дополнительных native-picker браузеров отдельный `/root/t7_process_evidence_design` (Astra high) готовит минимальное решение в `task-7-process-evidence-design.md`. Не принимать preflight/UA/launchOptions за доказательство конкретной продуктовой попытки. Обе подготовки не меняют source, продукт или Juxt.

## T6: исправление после независимого code-review

Spec round1 принят: `task-6-spec-rereview-1.md`, полный патч `55d8f595e81b6ddd7f82c6eb9544f1c8709e9184fd07dd0edcf17c49b76643bd`. Первая корректная запись проверена реальным TS compiler host, 0 diagnostics. GREEN `task-6-catalog-green.log`: 20 pass / 234 assertions. Отдельное Astra code-review `task-6-code-review.md` воспроизвело два Important: реальный stopServer после ошибки close и успешного kill возвращает available; статический JSON import ломает даже отдельный Chrome при синтаксически повреждённых байтах. Round2/5 передан первоначальному исполнителю. До повторного ревью новые изменения не приняты; коммита T6 нет.

Следующее действие: получить отчёт round2 с RED/GREEN и full/fix-only patches; независимые узкие spec/code re-review; проверить все 18 source hashes, untracked whitespace и scoped commit. Code-review Minor о синтетическом повторе Runner перенесён в final-review-queue: доказательство живого процесса второго worker относится к T7, текущий тест не выдаётся за это доказательство.

T7: контроллер прочитал `task-7-process-evidence-design.md` и принял направление version-pinned observer Playwright 1.64.1 с public per-attempt annotations. Это решение по исходникам, не проверенный runtime. Обязательны реальные изолированные blank-context проверки связи Browser → ChildProcess → OS image, Linux WebKit wrapper/ELF и native-picker additional process. При неизвестном API/образе сохранять фактический исход, но не применять галочку. `/root/t7_publication_implementation` уточняет scope только чтением; `/root/t7_process_evidence_design` готовит последовательные границы партий T7 в `task-7-batch-seams.md`. Source GO обоим не дан. Эксклюзивность аккаунтов, продуктовые прогоны и Juxt writes остаются открытыми; исторические 429 untracked не затрагивать.

T6 source complete 2026-11-30T17:29:59.310889+00:00: commit06fffff0e3dfc23f76abc45f3764c8cc86acaba6, exact21paths (18 reviewedsource +3controllerdocs), full25f67c90 hashmatched; trackedclean/indexempty/429historicaluntracked. Record task-6-commit.json. Both independent spec/code rereview2 accepted; code reviewer independently3regressions/11assertions; implementation34/296 final. Spike blocked/catalog[]/allproductsnotrun/noJuxtwrites. No push/merge.

T7A prep on newBASE06fffff: source-transform proposal corrected because R7Playwright worker uses Bun; Node PW_TEST_SOURCE_TRANSFORM not applicable. Sol/Astra converged on worker-config Bun.onLoad returning exact original Buffer with scoped canonicalfile witness and disabled runtime transpiler cache, noepilogue; must prove real CLI/worker/retry/warmedcache before accepting sourceproof. Process/source/revision separate; providerunknown cannot change productoutcome. Source GO pending final task-7a-implementation-scope.md.

T7A1 GO original Sol high /root/t7_publication_implementation BASE06fffff. Controller read full task-7a-implementation-scope.md, approved bounded process observer/phase collector/config/native helper and exact checks; no schema/publisher/source-loader yet. Source/revision remain unknown. Need actual ordinary CLI attribution Linux/macOS core + native additionalbrowser, not just mocks; late observer cannot cross attempts. Report task-7a1-report.md then independent reviews.

Parallel independent temp-only A2 feasibility probe /root/t7_process_evidence_design (Astra high): real installed Bun/PW worker, exact Buffer onLoad, retry/BOM/CRLF/cache/negative, no browsers/sourcechanges/private/SUT/Juxt. Artifacts task-7a2-loader-probe*. Separate readonly Sol /root/t5_named_stickers_scope prepares exact SM0068/SM0090 criteria/contracts for futureT5; no source or tests. One sourcewriter preserved.

T7A2 feasibility report read by controller: task-7a2-loader-probe-report.md. Real macOS Bun1.4.4/PW1.64.1 stock CLI, lossless UTF8 string with original-byte roundtrip passed BOM/CRLF/Cyrillic/emoji and real retry. Worker0 observed/executed A despite disk B; worker1 observed/executed B; all3annotations correlated to spec.id/worker/retry. Nohook control same outcomes/source null. RawBuffer parsefailure retained. InvalidUTF8 and guaranteed warmed-cache cases not yet executed. No productionA2/revision proof/productpass.

T7A1 Linux emulation constraint: actual c3 local browser contexts expose /proc/PID/exe=/run/rosetta/rosetta, not guestELF. Mainwriter investigates live metadata; Astra adviser read-only task-7a1-rosetta-design.md requested. Maps pathname alone insufficient; preserveunknown unless exactmain guestidentity proven. NativeMac core positive path stillindependent.

T7A1 Rosetta ruling: saved Linux image/maps probes only establish trustedfile mapped in emulatorPID; main guest ELF not independently confirmed. No mapsfallback/heuristic auxv implementation in A1. Preserve guest-main-unknown for emulatedc3 and actual outcomes, do not claim verifiedbrowser. NativeMac positive + emulatedLinux honestunknown/nativehelper correlation/lifecycle remain required. NativeLinuxprovider unverified absent actualnativeLinuxrun. Defaultimage unchanged. See task-7a1-rosetta-design.md (Astra read-only).

RemainingT5 read-only scope ready and read by controller: task-5-named-stickers-scope.md forSM0068/SM0090,8productnotrun. Only proposedcheckpath assertion-contracts.test.ts; existing4contracts+3new exactthumbnail/freehistoryclose/independentmessageID+Socket.IO proof, realcriteria/UUID/SHA preserved. BaselineolderChromium/Chromeonly; no newtests/source changes. Separate futureGO afteractivewriter; no T5completion claim.

Rosetta bounded offline diagnostic GO to Astra adviser within authorized project scope: inspect kernel auxv PHDR/ENTRY vs translator/expectedguest ELF on exact owned Playwright PID; if translator/unreadable stop unknown, only candidatepositive permits one mappedELFdecoy control. Networknone, no private/SUT/source mounts, no privileged/global changes or production source. Artifacts task-7a1-rosetta-probe-report.md. A1 solewriter continues conservative unknown, no dependency on probe success.

Rosetta diagnostic report read/accepted as limited observation: task-7a1-rosetta-probe-report.md. Exact connectedChrome PID stablebirth, kernel7.0.14-linuxkit, auxvPHDR/ENTRY/commonbias match AArch64translator; expectedx86Chrome mappings exist but bothanchorsfalse. Oneisolated c3 launch, no mounts/network/private, stderr0, ownedcontainerremoved. Stopcondition reached; no decoy/heuristics/newidentitysupport. CurrentdefaultDockeractualbrowser attemptidentity cannot be confirmed by this provider. Retain guest-main-unverified ratherthanmislabel, productpassnotestablished.

A1 early native Chromium smoke GREEN: 1pass/20assertions, nativepicker1skip onmacOS; typecheckfirst0. This only proves initial context/phase/retry wiring, not fullA1acceptance. Remainingcore/negative/lifecycle checks and independentreviews pending.

T7A1 verification in progress: writer reports nativeMac core+diagnosticChromium15 process observations across setup/retry verified with no pending; source/revision unknown. c3 core all5profiles explicitguest-main-unverified. Initial nativehelper container withoutinit failed existing Xvfbgroupteardown; repeated unchangedhelper with --init likeproductionpassed. Controller read final task-7a1-linux-native.log:3pass/62assertions,1filteredskip; distinct headedChromium/WebKit process keys bothguest-main-unverified. No cleanupcodeworkaround. Need finalreport/frozenpatch/independentreviews beforeacceptance.

T7A1 READY sourcefrozen BASE06fffff: task-7a1-report.md read; fullpatch55048bytes/11paths SHAa2ba904cbce3fbc23c58cb0c565bc162fb7550e496d7d4928eac208ed4bbc8da, perfilehash/reverse/index verified; task-7a1-controller-manifest.json saved. FinalMac3pass1Linuxskip170assertions; exactLinuxinit4pass192; exactneighbors79pass5Mediaopt-inskip1976; type/lint/nativeList1428pass; noactiveprocesses. ActualOS-timeoutnotforced; pendingcollectornegativecovered. Original no-initteardownfailure preserved, originalcleanupunchanged.

Fresh independent Astrahigh /root/t7a1_spec_review and /root/t7a1_code_review active, no sourceeditsuntilfindings. OriginalSol /root/t7_publication_implementation only readonlyA2scope on currentinterface, successfullosslessUTF8probe supplied. Nextreviews→fixloop ifImportant→scopedcommit, thenA2GO. Allproductsnotrun/noJuxtwrites/noPush.

T7A1 spec review requires changes (task-7a1-spec-review.md): collector accepts arbitrary WebKit image/missingbuild asverified; looseDate.parse preserves path-bearingtimestamp and fixedabsoluteRosettaimage violatesphase safe-fieldcontract. Independent realWebKit3pass1skip66, extraMacpythonexecdenial keepssetuppassed/processunknown. Code review independently reproducedoverlappingfindings, finalreportpending installrootcheck. Sourcefrozen, originalwriterA2prepready, nofixGOuntilcombinedfindings. Controller rereadfix-loop.

Scope ruling explicit forB/C: A1 may record actualYandexpackageversion differing from preflight as an identityfact; compatibility/applicability must recheck exact actualtuple with admitted/catalogrecord beforeanycheckbox (including ordinaryruns). Reviewer syntheticversion26.1→26.2 illustratesdrift. Do not treat identityverified as compatibilityverified; A1source/revisionunknown/publisherunchanged.

T7A1 fix round1/5 GO originalSol after bothformalreviews read: code4Important (registryroot/revision derivedafterrealpath; incoherentidentityfields; unredactedtimestamp/spec.id; livenesscheckbeforeasyncmetadata), spec2overlap plus staticabsoluteRosettatoken. Sourcebasea2ba904c; targetedRED/GREEN/currentaffectedrealprofiles needed, thenindependentscopedrereviews. MinorOS-timeoutdirectedcoverage deferredfinalqueue. A2scope ready/read, noA2sourceGO. Cleanfixturerevision cannotbeconfirmed ifobserver/helpers importedoutside cleanroot;429historicalentries preserved.

T7A1 fix1 READY/frozen: full12paths66074bytes SHA3177c087cdd23b5f3ec102a904fb427da6d0a991f17bb0b7c74bee3aff4a163f; fix7paths44621bytes SHA540df4ecfa2bc3c6e17b244947ba6836284c60aac11dbe6f83995877d5449057. Controller read appendedreport/commands/results, verified12hashes/full+fixreverse/indexempty; manifest task-7a1-controller-manifest-fix1.json. RED4fail +phase3pass1fail; finalMac6pass1Linuxskip173, Linux6pass1Macskip149, Runner/env/T6 38pass590,type0. Sharedpureidentitycontract in browser-evidence added as12thpath; sourceA2notstarted. Originalindependentreviewers resumedscopedfix1; await task-7a1-{spec,code}-rereview-1.md, thenfixifrequiredor15pathsource+docscommit. Noactivecontainers/tests.

T7A1 source complete 2026-11-30T18:10:47.447281+00:00: commit96ecf4cda00846369c2a2db86ec0c82abf5015a6 exact15paths (12reviewedsource+3controllerdocs), allhashes matched3177c087; trackedclean/indexempty/429historicalentries. Record task-7a1-commit.json. Both scopedrereviewsaccepted; independent spec7collectorcases+WebKit5pass2skip111, codeFirefoxcache5pass2skip92. All4Importantclosed; MinorOStimeoutdeferred. Source/revisionA1unknown,Rosettaguestunknown; no product/Juxt/push.

Fresh Solhigh /root/t7a2_source_implementation GO A2 BASE96ecf4c, solewriter. Read approvedtask-7a2-implementation-scope.md andlosslessUTF8probe, updateexactpreeditpaths. NativecleanfixturecannotconfirmwholeRunnerrevisionwithoutsideimports; node_modulesversionalone notimmutablebytes. Dockerbuildmarker/overlayonlycandidate/null. Actualloaderhashsameworker/context independentofprocess; invalidUTF8/warmedprivatecache realtestsrequired. NoA2schema/publisher/campaign/Composechanges. Nextreceive task-7a2-report.md→freshindependentreviews→fixes→commit. Currentcontrollerplan/handoffmetadatauncommitted. RemainingT5namedstickersscopeREADY forlatersequentialparty, noGO.

T7B read-only scope refresh delegated to /root/t7b_result_scope_refresh Astrahigh at96ecf4c whileA2solewriteractive. Focus localv2/legacyreader/classification/reportconsistency andcentralpreexternalbarriers; Cregistry/PATCH/campaignswitchlater. File task-7b-implementation-scope.md. No source/tests/externalcalls inprep.

A2 pre-editbaseline96ecf4c verified429historical. Native dependencybyte provenance notestablished; currentorcleanfixturewithoutsideimports cannotpromoterevision. Writer willretainnull ratherthaninventmanifest. Stock Playwright request-context TestInfo boundary proposed for source-onlysyntheticfixture(no requests), regularbrowsercontexts stillindependentfacts; verifyrealpipeline inA2review.

T7A2 meaningfulRED task-7a2-red.log reported0pass5fail: actualCLI baselinealreadyprovesdifferentworkerPIDs,A→diskB→retryB andprivatewarmedcache containingcompiledvariantA; failedmissingloadedsourcefacts asintended. Provider/collectorimplementationnowactive. NoA2acceptanceyet.

T7Bscope guardruling: preserve priorT6 BunRunnerpretokenboundary; Composeenvfiledeliveryknown/documented, no wrappersecretredesignjustrediscovery. B boundedprechecks mustprotectunsupportedv2/invalidlegacy beforeowningBunpublicationtoken/RPC/mutations, andambiguouslegacycheckboxwrites; Cschema/PATCH/fullcampaignswitchlater. Askprecisepaths ifmorechangesessential, notunboundedCfrontload.

Controller read complete task-7b-implementation-scope.md (46 long lines, SHAe128d4357736e9248583b7cace03a7b0327e442c86604e89c9765299b6c1be81). ReadyafterA2 acceptedAPI. B holds localv2/legacyreader/classifier andcentralBunpublisher/campaignprechecks; legacyhistoricaljournal/replay/digest/receiptbytepreservation withNOmoderncheckbox/status/dateupdates. v2publicationblockeduntilC beforeowningBuntoken/RPC/claims. Originalplan+setup/fullattemptfacts retainedbeforemerge. ActualYandextuple vscompatiblecatalog plusindependentprocess/source/revision, lonepassretry1 incomplete. HostComposeenvdeliveryexcluded; Cschema/PATCH/readback/strictcampaignswitchlater. NoBsourceGOyet.

A2 invalidUTF8control found matchedBunonLoadundefined/null throws ratherthanstockdelegation. Controller permits boundedprequalification/resolution strategy, no namespace/import.meta/relativeimport changes silently, no replacementnormalization. Candidatevalidbytes maybecapturedbeforeload butwitnessonlywhenactualhookreturnscontent; driftunknown. Failedcallbackbehaviorpreserved.

Controller read task-8-build-provenance-scope.md READY read-only. FutureT8 minimalDockerchain: exactGitarchive input→independentlycheckedprojectTreeSha/imagefrozeninstall→content-addressedactualcontainer inspect+readonlyroot/no-codeoverlays→boundedprivatehostreceipt and verifyExecutionRevision. TrustexistinglocalGit/Docker/tools, no signing/remoteattestation/hostile-root model. Mutabletag/ARG/envSHA/currentoverlaycannotconfirm; oldresultsunchanged. Thisneedsownsource/tests/reviews beforeuse, notimplemented/buildnotrun, doesnotfixRosettaguestidentity. A2/Bcontinuewithrevisionunknown.

A2 reports5stockCLI/sourcechecksGREEN afteronResolvequalification preservesstockinvalidUTF8loader; separateBunprobe relativeimports/import.meta.url matchstock. NormalRunnerintegrationRED missingphasecachepolicy captured; wiringphase/provenanceboundariesnext. No finalA2report/reviewyet.

A2 progress: normalRunner+source9pass412assertions; cleanGitcandidate remainsrevisionnull dueunverifieddependencybytes, helperdrift preserved asreasonwhileloadedsourceverified. ExplicitnativeChrome passed BOTH process/source correlated tosameattempt; samefilequeryaliasambiguity preservesstockfinish. Finaltypecheck/Docker c3overlaycheck inprogress; patch/manifestnotyetreviewready. NoA2acceptance/commit.

T7A2 DONE_WITH_CONCERNS sourcefrozen9paths SHA58cbbd094b22e4200b5684f9ccbbe64ffea0309941f43ee26cafbe11ef93974a; controllerreadcompletefinalreport/manifest andverified9sizeshashes/reverse/indexempty, savedtask-7a2-controller-manifest.json. Exactnativesource9pass1Docker-onlyskip106; oldcombined11pass428 before2test-onlyadditionsruntimeunchanged; neighbors42pass3optskip393,type0,allDiscovery1428/357.

UNRESOLVED frozenDockerfull task-7a2-docker-final.log:8nonbrowsercasespass,lastChromiumnoresult; at1m54 onlyinit+Bunparent,noCLI/browser,causeunknown. Handle81401 exit137 afterownedcontainerd92ab5530510 stop-t3; isolatedsameChromium handle97439 exit0 1pass7asserts DOES NOT erasehang. task-7a2-docker-cleanup.log confirmsbothcontainersremoved,noactivehandles. PriorfullDocker7pass1skip97 remainshistoricalseparate. NofullfrozenDockerGREENclaim.

Fresh Astrahigh /root/t7a2_spec_review and /root/t7a2_code_review reviewingfrozenpatch, codeexplicitlyownsindependenthangassessment. Originalwriteridle. FutureSol /root/t7b_result_implementation read-onlypreflight(task-7b-preflight.md), noGO/source/tests. NextreceiveA2reviews→fixloopifImportant→commit;BonlyafteracceptedA2. RevisionfullbuildunknownseparatelimitT8scopeREADY, no fakeconfirmation.

A2 both independentformalreviews read: task-7a2-spec-review.md +task-7a2-code-review.md, oneoverlappingImportant. Real sameworker reload afterdiskA→B and ownrequire.cacheeviction: stockrequire/importfile/importquery allB/pass vsproviderA/fail. Existingwarmalias onlyresolve notsecondload; onLoadclosure retainsfirstcontents afterwitnessinvalidated. OriginalwriterGO fixround1/5 afterfix-loopread; requirepermanentreloadregression incllateinvalidUTF8/missingfile, preservedoutcome/identity, no globalpluginwipe/lossynormalization/newnamespace. Iftransparentproviderinfeasible reportunknownfallbackforcontrollerruling. Sourcebase58cbbd09,noacceptedA2commit.

Code reviewer independently reran exactfullDocker with96s hostbound/processpoll:9pass1native-onlyskip107assertions,35.06s exit0, task-7a2-code-review-docker.log. Original137/causeunknownretained, no rootcauseclaim; no additionalCritical/Important/Minorbesidesreload. Spec repeated8pass2optskip100 andtworeloadcontrols; plainnocontexttesthasunknownsource (documentedlimitation).

Controllerread task-7b-preflight.md: READYfutureSol /root/t7b_result_implementation. Earlycampaigninitialize maycapture/recoverqueuebeforelock; localresultadmissionbeforeinitialize, selectedsetrevalidationunderlockbeforecheckTables/intent/push, preservepublishedlegacyhistorybutnofreshGitclosure/registry. NoBGO untilA2acceptedcommit/finalAPIs.
