#!/bin/sh
set -eu
# Docker invocations sharing this results directory also share the test accounts.
exec 9>/app/private/runs/.runner.lock
if ! flock -n 9; then
  echo 'Уже выполняется Runner с этим каталогом результатов. Дождитесь его завершения.' >&2
  exit 75
fi
exec bun --no-env-file automation/runner/run.ts "$@"
