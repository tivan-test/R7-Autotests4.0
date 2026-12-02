#!/bin/bash
set -eu
exec 9>>/app/private/runs/.runner.lock
if ! flock -n 9; then
  echo 'Уже выполняется Runner с этим каталогом результатов. Дождитесь его завершения.' >&2
  exit 75
fi
forward=()
for key in R7_DOCKER_DAEMON_ARCH R7_YANDEX_EXECUTABLE JUXT_TOKEN_CODEX BASE_URL CORP_LOGIN_HOST R7_USER{1,2,3}_{LOGIN,PASSWORD,FULL_NAME}; do
  if [[ -v "$key" ]]; then forward+=("$key=${!key}"); fi
done
exec /usr/bin/env -i PATH=/usr/local/bin:/usr/bin:/bin TZ=Europe/Moscow R7_RUNNER_RUNTIME=docker \
  HOME="$(mktemp -d /tmp/r7-home.XXXXXXXX)" TMPDIR="$(mktemp -d /tmp/r7-tmp.XXXXXXXX)" \
  BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 PLAYWRIGHT_BROWSERS_PATH=/ms-playwright "${forward[@]}" \
  /usr/local/bin/bun --no-install --no-env-file --config=/app/automation/native/bunfig.toml /app/automation/runner/run.ts "$@"
