# Первый запуск

1. Получите доступ к закрытому репозиторию GitHub и согласованному стенду. Актуальные Smoke и Regression находятся в ветке `release/cross-browser-navigation-9`. Для новой копии выполните обе команды.

   ```sh
   git clone --branch release/cross-browser-navigation-9 https://github.com/tivan-test/R7-Autotests4.0.git r7-autotests
   cd r7-autotests
   ```

   В существующей копии перейдите в её корень, получите опубликованную ветку и переключитесь на неё. Эти же команды обновляют копию перед следующей сборкой.

   ```sh
   git fetch origin refs/heads/release/cross-browser-navigation-9:refs/remotes/origin/release/cross-browser-navigation-9
   git switch release/cross-browser-navigation-9
   git merge --ff-only origin/release/cross-browser-navigation-9
   ```

2. Запустите Docker и проверьте, что доступны Git, сервер Docker и Compose.

   ```sh
   git --version
   docker info --format '{{.ServerVersion}}'
   docker compose version
   ```

3. Создайте файл настроек по шаблону и локальные каталоги сессий и результатов.

   ```sh
   mkdir -p private/auth private/runs
   (umask 077 && cp -n .env.r7.example private/.env.r7)
   chmod 600 private/.env.r7
   ```

   Укажите выданные `BASE_URL` и `CORP_LOGIN_HOST` в `private/.env.r7`. Если владелец подтвердил контур из [automation/settings.env](automation/settings.env), оставьте оба значения пустыми.

   Для полного набора получите у владельца стенда выделенные аккаунты П1, П2 и П3. Запишите логин, пароль и отображаемое имя П1 в `R7_USER1_LOGIN`, `R7_USER1_PASSWORD`, `R7_USER1_FULL_NAME`, данные П2 — в соответствующие поля `R7_USER2_*`, данные П3 — в `R7_USER3_*`. Сверьте с владельцем отображаемые имена для каждой роли. Сценарии поиска проверяют точные имена П1 и П2, а сценарий выбора участников ищет П2 и П3 по заданным строкам. [Поиск участника](tests/web-pc/regress/RG-0108-find-group-member-by-name.spec.ts) · [Список после очистки поиска](tests/web-pc/regress/RG-0109-clear-member-search.spec.ts) · [Выбор П2 и П3](tests/web-pc/regress/RG-0277-assign-crown-to-only-second-participant.spec.ts)

   Для запуска по ID откройте файл из [каталога](automation/catalog/web-pc.json). Тег `@accounts-1`, `@accounts-2` или `@accounts-3` указывает, сколько аккаунтов участвует, начиная с первого. Сценариям личной переписки, которые открывают существующий чат под первым аккаунтом, также нужно имя адресата `R7_USER2_FULL_NAME` и доступный чат с ним.

   Проверьте предусловия выбранных сценариев. Для операций с файлами участникам нужны предусмотренные сценарием права на Диск и соответствующий редактор. Для [RG-0179](tests/web-pc/regress/RG-0179-expired-invite-rejects-third.spec.ts) Runner заранее создаёт приглашение на два часа и сохраняет квитанцию в приватном Docker-томе `r7-expiry`. Пока срок не истёк, только этот сценарий отмечается как заблокированный с датой готовности; остальные продолжаются. Следующий обычный запуск после указанного времени использует сохранённое приглашение и удаляет свою группу после проверки. Не удаляйте том между подготовкой и проверкой.

   Список тестов и режим `--local` доступны без токена Juxt. В этой ветке запуск и возобновление публикации через Runner ожидают адаптации к текущим колонкам реестра. Для прогонов используйте `--local`.

4. Соберите Runner из опубликованной версии. Архив Git содержит только файлы выбранного коммита, поэтому локальные правки и приватные настройки остаются на компьютере. Имя образа берётся из Compose, а полный SHA попадает в отчёт через `R7_BUILD_REVISION`. Если используете несколько копий, задайте каждой свой `COMPOSE_PROJECT_NAME` в окружении терминала.

   ```sh
   (
     set -e
     r7_revision=$(git rev-parse --verify 'origin/release/cross-browser-navigation-9^{commit}')
     r7_image=$(docker compose --env-file private/.env.r7 config --images)
     git archive --format=tar "$r7_revision" |
       docker build --load --platform linux/amd64 --file docker/runner/Dockerfile --tag "$r7_image" \
         --build-arg "R7_BUILD_REVISION=$r7_revision" -
   )
   ```

   После обновления ветки повторите сборку. `./run-tests` использует уже собранный образ.

5. Посмотрите доступные ID и выберите один тест или весь набор в Chromium. Runner сохраняет результаты локально и автоматически добавляет подготовку входа `SM-0000`.

   ```sh
   ./run-tests --list
   ./run-tests --local --ids SM-0001
   ./run-tests --browsers chromium --local
   ```

   Дождитесь завершения перед запуском другой команды с теми же аккаунтами.

6. Откройте `private/runs/run/<запуск>/report.html` в браузере. Путь в терминале начинается с `/app/`. На компьютере тот же каталог находится внутри рабочей копии. В отчёте видны попытки и доступные снимки экрана из `attachments/`. [Как прочитать отчёт](README.md#как-прочитать-отчёт) · [Таблицы Juxt на GitHub](automation/snapshots/README.md)

## Где посмотреть и изменить тест

Исходники находятся в каталогах [подготовки входа](tests/web-pc/setup/), [Smoke](tests/web-pc/smoke/) и [Regression](tests/web-pc/regress/). Если изменили зарегистрированный файл `.spec.ts` или `.setup.ts`, вычислите его SHA-256. В примере для `SM-0003` замените путь на путь к изменённому файлу.

```sh
shasum -a 256 tests/web-pc/smoke/SM-0003-contacts-section.spec.ts
```

В [каталоге](automation/catalog/web-pc.json) найдите запись по `id` и `file` и замените её `sourceSha256` на хеш из вывода команды. Повторите для каждого изменённого файла теста.

После изменения тестов или Runner пересоберите рабочий образ и проверьте каталог командой `--list`. Runner сверит хеши с файлами в собранном образе. Пустое значение `R7_BUILD_REVISION` помечает такую сборку в отчёте как непроверенную редакцию.

```sh
R7_BUILD_REVISION= docker compose --env-file private/.env.r7 build runner
./run-tests --list
```

После успешной проверки списка запустите нужные тесты по шагу 5. Для следующего прогона опубликованной версии снова получите ветку по шагу 1 и соберите образ из архива по шагу 4.

## Подготовка новых автотестов

Регистрация новых тестов и операции автоматизации кампании в этой ветке временно приостановлены. Кандидат хранится отдельно от активных сценариев и связан с UUID ручной строки. Для допуска обязательны успешный фактический прогон, независимое ревью и документ-эталон Juxt с реальными PNG по шагам. [Руководство manual-to-auto](.agents/skills/manual-to-auto/SKILL.md)
