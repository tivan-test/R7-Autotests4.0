#!/bin/sh
set -eu
# Preserve compatibility with older Docker entrypoints on the same mount.
# Runner also acquires its cross-runtime guard before the account phase.
exec 9>>/app/private/runs/.runner.lock
if ! flock -n 9; then
  echo 'Уже выполняется Runner с этим каталогом результатов. Дождитесь его завершения.' >&2
  exit 75
fi
export R7_RUNNER_RUNTIME=docker
exec bun --no-env-file automation/runner/run.ts "$@"
