# Long Docker Runner Session Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement task-by-task.

**Goal:** Execute the full catalog beyond the observed 15-minute session lifetime and retain confirmed results on interruption.

**Architecture:** Keep login in the trusted coordinator. Execute one product/browser pair per Playwright process with unique artifacts, a 10-minute process budget and at least 11 minutes of authenticated cookie lifetime. Merge completed phase reports and persist a redacted checkpoint after each phase. Forward interruption to Playwright as SIGINT, with bounded forced termination.

**Tech Stack:** Bun, TypeScript, Playwright, Docker Compose.

**Spec:** User request for a full Docker run, accurate registry dates and report PNGs. Evidence: private/campaigns/web-pc-01/full-run-20261128/auth-time-metadata.json and review-runner-interrupt.md.

## Global Constraints

- Do not change product assertions or fabricate missing results.
- One active process uses shared test accounts at a time.
- Product workers use saved sessions; login remains in the coordinator.
- Keep source result/report immutable after finalization and use official publication.
- Existing worktree coverage/web-pc-campaign; main unchanged.

## Review Focus

- A role expires after initial setup: renew before its next product, including single-role runs.
- Renewal fails: retain earlier results and block only unstarted dependent products.
- A later phase passes after an earlier failure: preserve the earlier failed outcome.
- SIGINT/SIGTERM during a product: preserve Playwright completed attempts and original external signal.
- Forced shutdown or crash: retain completed phase checkpoints and distinct artifact directories.

### Task 1: Session-aware sequential coordinator

Files: automation/runner/preparation.ts, accounts.ts, env.ts, run.ts; automation/checks/runner-preparation.test.ts and runner-session-lifetime.test.ts.

- [ ] Add failing tests for expired/near-expiring/wrong-domain cookies, renewal between products, single-role setup separation and selective blocking after renewal failure.
- [ ] Implement required-role freshness checks from scoped team-at cookie metadata, trusted renewal and post-renewal validation.
- [ ] Run one product pair with a distinct output directory/list, preserve aggregate exit/signal, write redacted phase checkpoints and concise progress.
- [ ] Run focused tests, then all service checks, TypeScript and lint in Docker.

### Task 2: Graceful process interruption

Files: automation/runner/process.ts, run.ts, docker-compose.yml; automation/checks/runner-process.test.ts.

- [ ] Reproduce against a real local Playwright fixture: pass, failed retry, interrupted and never-started cases.
- [ ] Forward SIGINT once for either external signal; bounded SIGKILL fallback; remove timers/listeners on completion. Retain repeated parent signals until report finalization.
- [ ] Verify graceful JSON and forced-stop behavior without live accounts.
- [ ] Independent review, commit, build exact Git archive, verify and rerun the whole catalog.

### Acceptance

- [ ] Full run goes beyond 15 minutes without continuing to use expired prepared cookies.
- [ ] Planned and actual 357 entries audited; failures/cleanup/flaky/preparation remain distinct.
- [ ] Official report published, all 357 rows compared before/after, PNG bytes and browser rendering verified.
