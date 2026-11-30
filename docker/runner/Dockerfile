FROM mcr.microsoft.com/playwright:v1.64.1-noble

COPY --from=oven/bun:1.4.4 /usr/local/bin/bun /usr/local/bin/bun
RUN install -d -m 0700 /run/r7-expiry
WORKDIR /app
COPY package.json bun.lock ./
RUN bun --no-env-file install --frozen-lockfile
RUN bun --no-env-file node_modules/@playwright/test/cli.js install chrome msedge
COPY playwright.config.ts eslint.config.mjs tsconfig.json ./
COPY tests ./tests
COPY automation ./automation

ARG R7_BUILD_REVISION
RUN printf '%s\n' "$R7_BUILD_REVISION" > /etc/r7-runner-build-revision
ENV R7_BUILD_REVISION=${R7_BUILD_REVISION}

COPY docker/runner/entrypoint.sh /usr/local/bin/r7-runner
ENTRYPOINT ["/usr/local/bin/r7-runner"]
