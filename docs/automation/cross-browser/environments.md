# Среды Runner для web-pc

`./run-tests --check-env --browsers all` запускает короткие проверки Chrome, Edge, Firefox и WebKit в Docker. Добавьте `--runtime native` для запуска тем же Runner на хосте. В проверке используются пустые профили. В ответе для каждого браузера указана доступность, для успешно запущенного процесса — версия, исполняемый файл и среда. Код 1 означает, что хотя бы один запрошенный профиль недоступен.

`./run-tests --list --browsers all` показывает план без запуска браузеров. Оба диагностических режима работают без приватных env-файлов и учётных данных. Для оценки прохождения web-pc нужен отдельный продуктовый прогон.

## macOS arm64

Проверка выполнена на macOS 15.7.7 arm64 с Bun 1.4.4 и Playwright 1.64.1. Runner записывает архитектуру процесса `arm64` и `emulation: null`, поскольку в native источник признака эмуляции отсутствует. Версии Chrome и Edge сверены с метаданными установленных приложений и работающими процессами. Версии Firefox и WebKit относятся к сборкам Playwright.

| Профиль | Браузер и версия | Сборка |
|---|---|---|
| `chrome` | Google Chrome 159.0.8154.34 | Стабильный канал `chrome` |
| `edge` | Microsoft Edge 158.0.4370.45 | Стабильный канал `msedge` |
| `firefox` | Playwright Firefox 157.0 | `firefox-1555` |
| `webkit` | Playwright WebKit 27.2 | `webkit-2370` |

На этом хосте WebKit сначала был недоступен из-за отсутствующей сборки. После установки из CLI закреплённого Playwright отдельная проверка WebKit завершилась с кодом 0.

```sh
env -i PATH="$PATH" HOME="$HOME" R7_NO_DOTENV=1 \
  bun --no-env-file node_modules/@playwright/test/cli.js install webkit
env -i PATH="$PATH" HOME="$HOME" R7_NO_DOTENV=1 \
  ./run-tests --runtime native --check-env --browsers webkit
env -i PATH="$PATH" HOME="$HOME" R7_NO_DOTENV=1 \
  ./run-tests --runtime native --check-env --browsers all
```

Проверка всех четырёх профилей в чистом временном Git worktree редакции `80a20692c7e1ba8824940c42b7bec9e282080dae` завершилась с кодом 0. Эту редакцию Runner записал в `codeRevision` для среды и каждого профиля.

В native `codeRevision` берётся из чистого Git checkout. При локальных изменениях или отсутствии подтверждённого Git checkout Runner записывает `null`. В Docker редакция читается из метаданных, записанных в образ при сборке.

## Docker Linux amd64

Compose запрашивает образ `linux/amd64`. Dockerfile использует Playwright image 1.64.1 и устанавливает Chrome и Edge через CLI той же версии. Версии брендовых браузеров зависят от пакетов на момент сборки. Playwright и Bun закреплены в конфигурации и lockfile.

Для проверки сборки используйте архив принятого коммита. Для другой редакции подставьте её полный SHA и отдельное имя Compose-проекта.

```sh
r7_revision=80a20692c7e1ba8824940c42b7bec9e282080dae
export COMPOSE_PROJECT_NAME=r7-t4-80a2069
r7_image=$(docker compose --env-file /dev/null config --images runner)
git archive --format=tar "$r7_revision" |
  docker build --platform linux/amd64 --progress plain --file docker/runner/Dockerfile \
    --build-arg "R7_BUILD_REVISION=$r7_revision" --tag "$r7_image" -
docker image inspect "$r7_image" --format '{{.Id}} {{.Os}}/{{.Architecture}}'
```

Проверка использовала скрипт и Compose из архива той же редакции, с пустыми каталогами авторизации, отчётов и квитанции.

```sh
env -i PATH="$PATH" HOME="$HOME" R7_NO_DOTENV=1 \
  COMPOSE_PROJECT_NAME=r7-t4-80a2069 R7_EXPIRY_VOLUME="$PWD/isolated-expiry" \
  ./run-tests --check-env --browsers all
```

Сборка и проверка завершились с кодом 0. Локальный образ `r7-t4-80a2069-runner:latest` имеет digest `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756`.

В образе проверены Ubuntu 24.04, Bun 1.4.4, Playwright 1.64.1 и метаданные редакции в `/etc/r7-runner-build-revision`. Docker Desktop 29.9.2 работал на daemon ARM64, а процесс Runner и образ имели архитектуру x86-64. Runner записал `emulation: true`.

| Профиль | Браузер и версия | Сборка |
|---|---|---|
| `chrome` | Google Chrome 158.0.8127.88 | `google-chrome-stable` 158.0.8127.88-1 |
| `edge` | Microsoft Edge 158.0.4370.45 | `microsoft-edge-stable` 158.0.4370.45-1 |
| `firefox` | Playwright Firefox 157.0 | `firefox-1555` |
| `webkit` | Playwright WebKit 27.2 | `webkit-2370` |

## Общие локальные результаты и блокировка

Native и текущий Docker Runner используют одинаковый физический каталог `private/runs` для результатов и блокировки. Когда другой Runner удерживает блокировку, новый изменяющий состояние запуск завершается с кодом 75. Обычное завершение, Ctrl-C и SIGTERM освобождают блокировку после остановки дочерних процессов и записи результатов. При аварийном завершении проверьте владельца `private/runs/.runner-active/owner` и отсутствие активных Runner и их дочерних процессов перед ручным восстановлением. Ключ PID может ссылаться на пространство имён контейнера.

Docker сохраняет дескриптор прежнего `flock` при передаче управления Bun. На проверенном Docker Desktop этот `flock` не обеспечивал взаимное исключение между macOS и контейнером и не давал стабильного исключения между контейнерами на файловой системе VirtioFS. Например, один временный файл отображался у владельца как device 43 inode 40, у претендента как device 46 inode 40, и оба захватили flock. Новая общая блокировка отклоняла конкурента с кодом 75 между macOS и Docker в обе стороны и между двумя отдельными контейнерами.

Смешанный запуск старых и текущих Runner на общем каталоге не поддерживается. Перед продуктовой приёмкой Docker или native разверните актуальный Docker образ, убедитесь в отсутствии старых локальных Runner и подтвердите эксклюзивность тестовых аккаунтов. Для других машин и каталогов эксклюзивность проверяется отдельно.

Для RG-0179 нужна приватная квитанция с отдельной файловой блокировкой. Docker использует mount `/run/r7-expiry`. В native совместимая блокировка этого ресурса пока не подтверждена, поэтому Runner помечает соответствующую пару как `blocked` и продолжает остальные проверки.

## Локальный образ по умолчанию

После независимой приёмки окружений Compose-проект рабочего checkout `web-pc-01` переключён на тот же проверенный образ: `web-pc-01-runner:latest` → `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756`. Поэтому в этом checkout `./run-tests --check-env --browsers all` выбирает проверенный Linux amd64 образ без дополнительного COMPOSE_PROJECT_NAME. До переключения локальные контейнеры и процессы Runner отсутствовали, общий guard не был занят. Старый ARM-образ сохранён по digest `sha256:f23687f70c1b264d24ee2fbaf7f212d34e3b603cae27f1c93fc90ca735ad4265`; никаких чужих контейнеров или данных не удалялось. Для продуктового запуска по-прежнему требуется эксклюзивность аккаунтов на всех машинах.
