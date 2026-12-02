# Исправления независимого ревью

> **For agentic workers:** Use superpowers:executing-plans for each assigned task; changes have independent file ownership and a final integrated review.

**Goal:** Исправить подтверждённые находки ревью и запуск Runner, сохранив смысл ручных сценариев и фактические результаты.

**Architecture:** Существующие Playwright, Docker и Juxt сохраняются. Проверки усиливаются по пользовательскому результату. Подготовка дополнительных ролей изолируется; неподготовленные пары остаются в полном плане как blocked. Долгая ссылка подготавливается отдельно с приватной квитанцией; ожидание не занимает worker и не выдаётся за исполнение.

**Tech Stack:** Bun, TypeScript, Playwright, Docker Compose, Juxt MCP.

**Spec:** Запрос владельца от 27 ноября и независимое ревью GPT-6.2 Sol исходной версии e175abe.

## Constraints and approach

- Владелец поручил автономное исправление всех находок после независимого ревью; дополнительное согласование реализации не требуется.
- Не менять авторские поля ручных кейсов, ID, UUID; пересчитать хеши изменённых specs.
- Сохранять свежий UI-вход и проверку защищённого ответа, без обхода авторизации.
- Не создавать продуктовые успехи для пропущенных/ожидающих сценариев, не обновлять их даты.
- Проверять реальные действия, не менять часы/ответы продукта ради зелёного отчёта.
- Удалять только подтверждённые собственные объекты; при неоднозначности сохранять квитанции.
- Альтернативы: глобальные повторы/увеличение timeout не устраняют изоляцию ошибок; API-подмена окна/сохранения не доказывает ручной контракт. Выбраны адресные UI-проверки и явная подготовка ресурсов.

## Review focus

- Ошибка П3 не блокирует сценарии П1/П2; ошибка П2 блокирует только требующие его пары.
- Надпись о сохранении до ввода не мешает проверке реально сохранённого содержимого.
- Отрицательный сценарий не зеленеет из-за отсутствующего/перемещённого селектора.
- Pending/consumed/failed receipt не превращаются в успешную проверку истечения.
- Возобновление публикации старого отчёта сохраняет защиту от стороннего редактирования.

## Tasks

- [x] Assertions: RG-0142, RG-0192, SM-0123, RG-0240, RG-0131, RG-0242, SM-0109, SM-0068/0090, RG-0295. Verify concrete negative/valid DOM fixtures; retain independent recipient and cleanup checks.
- [x] Native chooser: generalize isolated Xvfb/GTK helper for real opening/cancel in SM-0062–65 and RG-0287; retain type, trusted event and no-send semantics. Verify native helper in Docker and lint/typecheck.
- [x] Runner: independent required-role preparation, bounded redacted role/step/HTTP diagnostics and PNG; retain original plan/blocked facts and execute setup. Behavioral tests for missing configuration and each failed role.
- [x] Expiry: persist preparation under private mounted queue, stage healthy roles, exclude pending pair from worker execution with explicit reason; consume ready receipt and retain actual server-time check. Tests for receipt lifecycle and unaffected selections.
- [x] Reporting: publish redacted cleanup failures, preserve historical resume bodies, intrinsic PNG size, preparation diagnostics; focused regression tests.
- [x] Integration: refresh catalog hashes, run full service checks/typecheck/lint, build Docker, run actual setup and affected selections when resources permit, verify report/readback/dates, independent final review, commit/publish authorized branch and record factual outcome.

## Verified outcome · 27 November 2026

- Independent review: GPT-6.2 Sol reviewed the original findings and corrective diffs, including receipt dispatch recovery and the deployed `/api/v2/Auth/login` endpoint.
- Tested code: `8b5f55fde14a2d27274eff51491c3b64ca2a44c7`, published to `coverage/web-pc-campaign`; 16 registered spec fingerprints refreshed.
- Clean Git-archive Docker image: 219 service checks passed, no failures or skips; TypeScript and ESLint passed inside that image. These are checks of the automation, not 219 successful product scenarios.
- Actual Docker run `a677e12c-932b-45d5-b115-b545dd954a09`: SM-0000 made two real attempts; both received HTTP 500 from corporate POST `/api/v2/Auth/login`. SM-0001, RG-0122 and RG-0142 were blocked with zero attempts. Further product validation requires restored corporate login.
- [Runner report 3505](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3505): publication/readback confirmed; four PNGs loaded. The 720×620 images render at 720×620; larger images shrink to fit their container.
- Registry readback: only SM-0000 changed, last check `2026-11-27T10:03:01.006Z`; the other 356 rows retained their result fields. Local detailed evidence is in `private/campaigns/web-pc-01/review-fixes-20261127/`.
