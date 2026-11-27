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
- [ ] Integration: refresh catalog hashes, run full service checks/typecheck/lint, build Docker, run actual setup and affected selections when resources permit, verify report/readback/dates, independent final review, commit/publish authorized branch and record factual outcome.
