FROM mcr.microsoft.com/playwright:v1.64.1-noble

COPY --from=oven/bun:1.4.4 /usr/local/bin/bun /usr/local/bin/bun
RUN install -d -m 0700 /run/r7-expiry /app/private/auth /app/private/runs
WORKDIR /app
COPY package.json bun.lock ./
RUN bun --no-env-file install --frozen-lockfile
COPY playwright.config.ts eslint.config.mjs tsconfig.json ./
COPY tests ./tests
COPY automation ./automation
COPY docker ./docker

ARG R7_BUILD_REVISION
ARG R7_GIT_COMMIT
ARG R7_GIT_TREE
RUN printf '%s\n' "$R7_BUILD_REVISION" > /etc/r7-runner-build-revision && \
    bun --no-install --no-env-file automation/runner/docker-image-manifest.ts

ENTRYPOINT ["/app/docker/runner/entrypoint.sh"]
