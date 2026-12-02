#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
if [ "$#" -gt 2 ]; then
  echo 'Usage: build-image.sh [revision [image-tag]]' >&2
  exit 2
fi
revision=$(git rev-parse --verify --end-of-options "${1:-HEAD}^{commit}")
image=${2:-}
if [ -z "$image" ]; then image=$(docker compose --env-file /dev/null config --images runner); fi
git_commit=$(git cat-file commit "$revision" | base64 | tr -d '\n')
git_tree=$(git cat-file tree "$revision^{tree}" | base64 | tr -d '\n')
git archive "$revision" | docker build --file docker/runner/Dockerfile --tag "$image" \
  --build-arg "R7_BUILD_REVISION=$revision" --build-arg "R7_GIT_COMMIT=$git_commit" --build-arg "R7_GIT_TREE=$git_tree" -
