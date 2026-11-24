FROM mcr.microsoft.com/playwright:v1.64.1-noble

COPY --from=oven/bun:1.4.4 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
RUN bun --no-env-file install --frozen-lockfile
COPY playwright.config.ts ./
COPY tests ./tests
COPY automation ./automation

ARG R7_BUILD_REVISION
ENV R7_BUILD_REVISION=${R7_BUILD_REVISION}

ENTRYPOINT ["bun", "--no-env-file", "automation/runner/run.ts"]
