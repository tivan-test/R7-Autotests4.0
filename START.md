# Первый запуск

1. Получите доступ к репозиторию на GitHub и согласованному стенду, а также настройки тестового аккаунта 1. Клонируйте проект и перейдите в его корень. Если вы уже в своей рабочей копии, переходите к шагу 2.

   ```sh
   git clone https://github.com/tivan-test/R7-Autotests4.0.git r7-autotests
   cd r7-autotests
   ```
2. Запустите Docker и проверьте, что доступны сервер и Compose.

   ```sh
   git --version
   docker info --format '{{.ServerVersion}}'
   docker compose version
   ```

3. Создайте файл настроек по шаблону. Для первого запуска создайте локальные каталоги сессий и результатов.

   ```sh
   mkdir -p private/auth private/runs
   (umask 077 && cp -n .env.r7.example private/.env.r7)
   chmod 600 private/.env.r7
   ```

   Подставьте выданные значения `R7_USER1_LOGIN`, `R7_USER1_PASSWORD` и `R7_USER1_FULL_NAME`. Укажите выданные `BASE_URL` и `CORP_LOGIN_HOST` или очистите эти два значения, если владелец подтвердил контур из `automation/settings.env`. Файл и сохранённая сессия содержат приватные данные. Для этих запусков достаточно аккаунта 1 и доступа к стенду.

4. Подключите файл настроек и соберите Runner. Для параллельной работы с несколькими копиями задайте каждой свой `COMPOSE_PROJECT_NAME`.

   ```sh
   export COMPOSE_ENV_FILES=private/.env.r7
   docker compose config --services
   test -z "$(git status --porcelain)" && R7_BUILD_REVISION="$(git rev-parse HEAD)" docker compose build runner
   ```

5. Запустите одну проверку или весь набор. У обеих команд подготовка входа запускается автоматически.

   ```sh
   docker compose run --rm runner -g 'SM-0001 '
   docker compose run --rm runner
   ```

6. Откройте в браузере `private/runs/run/<запуск>/report.html`. Путь в выводе Runner начинается с `/app/`. На компьютере тот же каталог находится внутри вашей рабочей копии. В отчёте указаны результаты и попытки, включая повторные. Снимки экрана при наличии лежат в `attachments/` внутри каталога запуска и видны в отчёте под соответствующей попыткой. [Таблицы Juxt](automation/snapshots/README.md) открываются прямо на GitHub.

Авторские тесты находятся в каталогах [подготовки входа](tests/web-pc/setup/) и [Smoke](tests/web-pc/smoke/).

После локального изменения тестов или Runner пересоберите образ и повторите нужную команду из шага 5. Для рабочей копии с незакоммиченными изменениями соберите образ без отметки о проверенной редакции.

```sh
R7_BUILD_REVISION= docker compose build runner
```

Чтобы записать в отчёт точную версию кода, сначала сохраните изменения в Git, затем выполните сборку из шага 4. Проверка чистоты связывает записанный в отчёте SHA с испытанным деревом.
