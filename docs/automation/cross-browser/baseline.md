# Cross-browser baseline — T0

Checkout: `/Users/t1/R7/R7-Autotests4.0/.superpowers/worktrees/web-pc-01`.
Branch: `feat/cross-browser-playwright`, created from `coverage/web-pc-campaign`.
Local and remote source HEAD: `8f5d0f6c3a1b123e6b0fbd14973b845ea20bc247`; matches the specification. `git ls-remote origin refs/heads/coverage/web-pc-campaign` returned this SHA (exit 0). Main checkout/branch unchanged.

No tracked changes existed initially. 429 untracked status entries from the previous campaign were preserved. No AGENTS.md was found inside this checkout or the checked ancestors; user-provided AGENTS instructions apply. Spec, plan and handoff were copied from the supplied outputs package. No product implementation had started.

## Scope and criteria

The current catalog contains **356 products: 110 smoke + 246 regress**, plus one SM-0000 setup. The required main matrix is **1,424 product/browser pairs**, with setup counted separately. Every pair is currently **not-run for this new cross-browser work**. Historical results are not acceptance evidence for the new profiles.

Read live Juxt schemas and all paginated rows: 3288 has 367 manual rows; 3282 has 357 registry rows. All 356 product source UUIDs, registry IDs, reverse links, account tags and scenario hashes match. No drift was found against the committed 2026-11-26 snapshot for the six compared author fields: description, steps, precondition, postcondition, expectation and account count. This does not claim equal manual kind and catalog role; five manual rows use auto while their registered scenarios have smoke/regress roles (RG-0059, RG-0062, RG-0063, RG-0064, SM-0100), and these author values were preserved. Eleven manual rows lack a registered product source; inventory preserves UUIDs/links/descriptions without inventing IDs. This is a linkage check, not a claim that every assertion satisfies every criterion.

`inventory.json` records cases, account counts, transitive local TypeScript imports and their hashes (112 fixture files; 133 TypeScript dependency files overall). It also records manual criterion hashes and unresolved manual rows. Runtime JSON/catalog dependencies are not included in the static-import hash set. `criteria-map.md` maps all registered cases to manual/registry UUIDs and assertion locations. `risk-audit.md` classifies every executable hit and identifies native picker, drawing CDP, clipboard, roles, expiry and legacy publication risks. Raw current Juxt reads and command logs are private under `private/cross-browser/baseline/`.

## Commands and results

| Command | Exit/result | Evidence / limitation |
|---|---|---|
| `bun --no-env-file run typecheck` | 0 | `private/cross-browser/baseline/typecheck.log` |
| `bun --no-env-file run lint` | 0 | `private/cross-browser/baseline/lint.log` |
| `R7_NO_DOTENV=1 bun --no-env-file test automation/checks` | 1; 459 pass, 4 skip, 98 fail, 31 errors | `checks.log`; sandbox blocked browser launches; Bun also included archived private copies due substring-filter semantics. Not the current-checkout baseline. |
| `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks` | 1; 279 pass, 4 skip, 2 fail, 1 error; 285 tests in 31 files | `checks-unrestricted.log`; failures: invited-address clipboard timeout and document confirmation name/date; four GTK/native checks skipped on macOS |
| `./run-tests --list` | 0 after Docker socket access enabled | Existing image lists 357 tests/files, Chromium product profile and separate setup. Image revision was verified as older 20f4a77; does not prove current source image identity or new-profile discovery. |
| `python3 private/cross-browser/build-inventory.py` | 0 | 356 products, 1 setup, 11 unmatched manual rows, zero validation/criteria-drift/unresolved-import findings |
| prescribed `rg` over `tests automation playwright.config.ts` | 0 | 101,888 hits: 101,594 historical snapshot-data matches, 294 executable/tooling hits; classified in risk-audit.md |

Environment: macOS host, Bun 1.4.4; dependencies available. Product binary readiness, dedicated-account exclusivity and live product login have not been checked. No product operation, publication or Juxt mutation was performed. The initial Juxt approval-policy block was resolved after the user enabled unrestricted tools; live reads subsequently succeeded.

## Review and continuation

T0 independent review accepted (Astra high) after one fix round; see reviews.md. Existing baseline failures are recorded for investigation, not counted as cross-browser implementation regressions. This acceptance covers baseline/data scope only; infrastructure/product acceptance remains open. T1 introduces explicit profiles; T2 integrates selection/projects; T3 must include the discovered expiry launcher and imported participant call sites. User approved available GPT model selection: Sol for routine implementation, Astra high for substantive independent review. The T0 documentation commit records this accepted baseline.

Initial `matrix.csv` contains exactly 1,424 not-run product pairs; no attempt time, browser version or operation is fabricated. Setup is excluded.

Docker image inspection: `web-pc-01-runner` is `sha256:f23687f70c1b264d24ee2fbaf7f212d34e3b603cae27f1c93fc90ca735ad4265`, Linux arm64, embedded `R7_BUILD_REVISION=20f4a77bdac2d531fae24755a18954d0c97b7f1c`. This is older than the source HEAD; its successful list is not current-source evidence. Native current-source discovery was checked separately (exit 0; details below); T4 must build a new exact-revision image. Host: Darwin arm64; installed Playwright 1.64.1, TypeScript 5.9.3, Bun 1.4.4.

Current-source discovery: `R7_NO_DOTENV=1 bun --no-env-file automation/runner/run.ts --list` exit 0, 357 tests in 357 files. Log: `private/cross-browser/baseline/list-current-source.log`. This validates current catalog/discovery under the old projects only.

Read-only baseline diagnosis (Sol high): clipboard slowdown occurs in the negative Bun `.rejects` wait; the 60-second timeout killed the shared Chromium and caused the subsequent Word context failure. Focused retries passed but did not erase the original baseline failures; diagnosis also identified weak negative-contract evidence from timeouts. Preserve this risk for T5, with no relaxed assertions. Detailed commands/traces: `private/cross-browser/baseline/diagnosis.md`.
