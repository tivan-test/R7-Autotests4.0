# Publication receipt: navigation 9

- GitHub branch: [release/cross-browser-navigation-9](https://github.com/tivan-test/R7-Autotests4.0/tree/release/cross-browser-navigation-9).
- Initial published documentation commit: `6f14702cae53a0cc7d651d45a381c27bdee389e0`.
- Tested source revision: `34bec4e6ff169b8aff0538d3f2beea5e98ce69bc`; operation `08e48a4d-ad46-4804-bc1c-c5e746238e1b`.
- Registry: Juxt document 3282, exactly SM-0001 through SM-0009.
- Confirmed: Chrome 9, Edge 9, Firefox 9, Safari 9 (Playwright WebKit 27.2 engine checks, not the Apple Safari application).
- Readback: 357 rows, 9 updated, 348 rows with unchanged cell values, 56 actual changed cells. All 36 browser marks and 9 immutable source links matched the reviewed request. Manual fields, row identities, references, setup, Yandex and the 20-column schema were preserved. SM-0043 had an updatedAt metadata change before this batch, while its cell values stayed unchanged; that row was outside the request and the cause is unknown.
- Each last-checked timestamp comes from the actual run on 2026-12-01, not the publication time.
- Spec and publication-quality review approved before external writes. Git remote SHA matched the local published commit.
- Publication was an explicit projection of saved verified results. Original Runner archives remain unchanged and retain their original local-publication state; this receipt records the external writes. No product tests were rerun.

## Plan checkpoint

- [x] Publish the 9 confirmed navigation scenarios in a separate branch.
- [x] Mark their 36 confirmed browser results and 9 exact source links in registry 3282; verify readback.
- [x] Preserve a continuation checkpoint.
- [ ] Adapt the automatic publisher to browser-only columns under the amended specification before future automatic publication.
- [ ] Complete remaining T5 groups and full T8 acceptance.

The full plan remains incomplete. Work on further scenarios stays paused until the user resumes it. Next implementation actions: independently review APPEARANCE, audit the interrupted PROFILE result, then continue remaining batches. No merge into main was performed.
