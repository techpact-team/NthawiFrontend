# Frontend test results: Phase 44 candidate

## Mobile UI refinement and pilot employee limits (`feat/mobile-ui-refinement`, 2026-12-13)

Backend pair: NthawiBackend `main` `aabb12c18f5c2822cf93397b8b26bc0fe020194c` (PR #6, adds `SubscriptionResponse.employeeLimitEnforced`), image `ghcr.io/techpact-team/nthawibackend-api@sha256:83caae9cec9e81642fa4be06f78d7abc3d2a82b276adcc5a03088bac2b88a960`. The digest was checked three ways: `imagetools inspect …:sha-aabb12c…`, the backend publish log (run 49007441417), and the RepoDigest of the locally pulled image. Contract files are byte-identical to `aabb12c` (OpenAPI `09fe7b7c…7df2`, types `397eb834…4185`); the only schema change is the new required boolean.

| Gate | Result |
|---|---|
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | Pass |
| `node --test scripts/tests/offline-store.test.mjs` | 9/9 (2 new: readiness states; consent scoping and clearing) |
| Live, **real backend** (`aabb12c` image, isolated compose project `fepilot`, pilot API with `EMPLOYEE_LIMIT_ENFORCED` unset) | `phase44-employee-creation`: pass. Micro plan (former limit 3): 4th and 5th employees created (201), database count 5, allowance shows "Free pilot · 5 active or invited", no upgrade prompt, the list refreshes without reload |
| Live, real backend, enforced API (`EMPLOYEE_LIMIT_ENFORCED=true`, `NTHAWI_LIVE_EMPLOYEE_LIMIT_ENFORCED=true`) | Same spec: pass. 4th employee gets the backend's 409 "Your employee allowance has been reached" with "Review subscription"; entries kept; nothing created |
| Mocked live-config specs (`contract-v1-ui`, `phase38-device-onboarding`) | contract-v1-ui 13 pass + 1 pre-existing skip (incl. new pilot/enforced allowance UI test, mocked, not release evidence); phase38 13/13 (incl. new device-card test at 10 sizes) |
| Demo specs `phase41`, `workflows`, `phase44-responsive`, `phase44-accessibility` | 59 pass, then the 11 failures re-run: the new dashboard sweep 10/10 after two test fixes (wrong chart label; measuring the bottom sheet mid-animation) and `phase41` employee PWA overflow pass (its first failure was `net::ERR_NETWORK_IO_SUSPENDED`: the machine entered Modern Standby) |
| Responsive evidence | `captureEvidence` at 320×640, 360×740, 375×667, 390×844, 414×896, 768×1024, 1024×768, 1440×900, 1920×1080 and 844×390: dashboard toolbar, filter panel and charts, employee dialog, offline attendance shell, device card. Not committed |

Full suites: `pnpm test` 151/151 in CI run 49111631528 (d5cd5e7); `pnpm test:live` and `pnpm test:admin` locally, see below. Not run: real iPhone Safari (still a release blocker).

**PR #5 CI run 49098916611 (3faaac6): `pnpm test` 149 passed, 2 failed.** The employee-dialog sweep at 1024×768 and 1920×1080 measured the close button at 43.83 and 43.96 px. The button is a fixed 44 px; the test read its box during the dialog's 100 ms `zoom-in-95` opening animation, which the slower runner exposed. This was reproduced locally with animations slowed 20× through the DevTools protocol: 41.89 px mid-zoom, exactly 44 px once settled. Fix: the dialog and filter-panel checks wait for finite animations with the existing `settleAnimations` helper before measuring. Repeated three times at all 10 sizes: 60/60 pass. No product change.

**PR #5 CI run 49111631528 (d5cd5e7): `pnpm test` 151 passed; `pnpm test:live` 47 passed, 1 skipped, 1 failed.** The live journey's supervisor step still looked for the dashboard's always-visible Workplace select, which this change moved into the Filters panel. The demo copy of that check had been updated; the live copy had not. The check now opens the panel and asserts that Main Gate is offered and Kanengo Annex is not, through both the select and the search. Against the real `aabb12c` pilot API locally:
- the journey passes (54 s);
- the rest of `pnpm test:live`: 47 passed, plus the existing skip;
- `pnpm test:admin`: 2/2.

The local live journey needs `NTHAWI_LIVE_FRONTEND_URL` and `NTHAWI_API_ORIGIN` set to the frontend origin the API allows (here 3189) and the API's own origin. Otherwise its direct API calls send the default `localhost:3000` origin and get 403.


Executed locally on 2026-12-12 (Windows 11, Node 22.23.5, pnpm 10.28.2, Playwright browsers chromium-1255, firefox-1572, webkit-2388).

- **Frontend:** branch `release/phase44-frontend-reliability`, based on `origin/main` `3d6fee8`.
- **Backend:** NthawiBackend `release/phase43-backend-reliability`. First `e990ea3d63414c776717beda560e9aa671fd719c`, then `4d389f90b1488b520215da20ea2f8730302d9126` (both built locally from source with `backend/infrastructure/docker/api.Dockerfile`). Final runs used the **published release image** of backend `main` `9b9ea18bb180296920d77fb6f411dd6dd40341e8` (PR #5 merge; candidate + BOM removal `f474392`): `ghcr.io/techpact-team/nthawibackend-api@sha256:f932b149f483fef802e15323c58b1fd12aa4ef73fa5cdfe161674bb28200f38d`.
- **Backend PR #5 gates (BOM removal `f474392`):** locally install, lint, typecheck and build pass; contract tests 6/6; unit tests 51/51 (9 suites). GitHub: verify (Linux) and Windows dependency installation green on push and PR. After the merge: "Verify Nthawi API" run 48950585068 (verify + publish) and "Verify Windows dependency installation" run 48950585034 succeeded; no deployment workflow ran.
- **Isolated stack:** compose project `nthawi-fe44live` (PostGIS 16-3.5, Mailpit 1.27.8, dynamic loopback ports, per-run random secrets). All migrations up to `202612100001_phase43_employee_reliability` were applied. No shared or production database was used.

## Static and unit gates

| Gate | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Pass |
| `pnpm lint` | Pass (0 errors, 0 warnings) |
| `pnpm typecheck` | Pass |
| `node --test scripts/tests/offline-store.test.mjs` | 7/7 pass |
| Release pairing check | `docker buildx imagetools inspect …:sha-9b9ea18…` equals `BACKEND_IMAGE` ("PAIR MATCHES") |
| `pnpm build` (standalone) | Pass |
| `pnpm audit` (prod and all) | No known vulnerabilities |
| Contract parity | `openapi.v1.json` `8bac6690…4d14` and `api-types.ts` `2cb6eda6…b95` are byte-identical to backend `4d389f9` and `9b9ea18` blobs and match the backend's `API-CONTRACT-HANDOFF.md` |

## Browser suites (Chromium)

| Suite | Result |
|---|---|
| `pnpm test` (demo-mode regression) | **121/121 pass** at c326d0a (93 earlier + location 7, responsive 12, accessibility 9) |
| `pnpm test:live` (real backend) | **46 pass, 1 skipped, 0 fail** at c326d0a against the published `9b9ea18` image (earlier: 42 + 1 skip against `e990ea3` and `4d389f9`). The skip is pre-existing and intentional: an obsolete main-origin platform sign-in flow, covered by `test:admin`. `NTHAWI_LIVE_FRONTEND_URL` must name the frontend origin the API allows. |
| `pnpm test:admin` | **2/2 pass**, now including axe checks on 7 admin screens |

New live tests in this phase:
- `phase44-csp.spec.ts` (headers and nonce; zero CSP violations across public, owner, map, employee, offline and service-worker flows): pass
- `phase44-org-switch.spec.ts` (offline organisation switching, Journey 11): pass
- `phase44-performance.spec.ts` (FE-17 profile): pass. One local run timed out at 10 min at a time when the machine appeared suspended; not reproduced (next run 2.0 min).
- `phase44-employee-creation.spec.ts`: pass
- `phase44-offline-sync.spec.ts`, two tests:
  - restart, sync, lost response and rejection: the final version passed twice, once alone and once in the full live suite;
  - account isolation on a shared device: passed alone and in the final full live run.

### Regressions found and fixed during verification

| Failing test (first run) | Cause | Fix |
|---|---|---|
| phase37-ui "single-line cells and local scrolling"; workflows "date cells stay on one line" | Patch turned attendance tables into mobile cards (`white-space: normal`) | Cards kept only for the employee directory |
| precision-location "mobile map placement…" (timeout) | Patch's sticky submit bar overlaid "Choose pin on map" | Sticky bar removed |
| workflows "employee records and creation form stay usable on small phones" | Patch's bottom-sheet dialog left the submit outside the viewport | Dialog keeps its established frame |
| phase37-ui / workflows responsive at 1024 px (intermittent, about 1 in 6 runs; the chart CSS involved is unchanged from `main`, so likely pre-existing, but not reproduced in the single clean-`main` run) | Recharts wrapper keeps a stale pixel width for one frame after a grid reflow | `overflow-x: clip` on `.recharts-responsive-container`; 20/20 repeated runs then passed |
| live-fullstack "View map" missing | Local build lacked `NEXT_PUBLIC_MAP_STYLE_URL` (CI sets it) | Environment only; rebuilt with CI's value |
| phase38 "supervised replacement" (5/5 after the CSP change) | Every page now renders per request, so the test's "form absent" check passed during the initial load and its mock changed state before the first fetch | Test waits for the settled "Check registration status" state (d99eb0b); 5/5 then 12/12 |
| CI push run 48972524868: performance "employee dashboard reads an API resource twice" | The request listener also counted the previous document's in-flight read on a slow runner | Count reads from the measured document's Resource Timing (88d94a9) |

## Production container (CI-equivalent runtime checks)

`docker build` of `Dockerfile` (image `nthawi-web:fe44`) succeeded. The image runs as a non-root user (uid 1000). One image ran as two processes (ordinary on 4100, admin on 4102 with `NTHAWI_APP_AREA=admin`), with the API at the candidate backend. All 10 checks passed:
- ordinary sign-in renders and has no admin MFA field;
- `/platform/*` and `/admin/*` return 404 on the ordinary origin;
- the admin origin serves "Super Admin sign in";
- an untrusted-origin admin login POST gets 403;
- `sw.js` and API health are `no-store`;
- the offline shell and the updated offline store are served.

## GitHub Actions CI (`frontend-container.yml`)

Runs on GitHub-hosted runners for PR #2. Each run checks out `BACKEND_REF` and builds the API from that source; release-only steps (registry pull, image save) are skipped on non-release runs by design.

| Commit | Backend | Push run | PR run |
|---|---|---|---|
| 9208a3e | `e990ea3` | 48895180691 success | 48895227634 success |
| bf2af9e | `e990ea3` | 48895814550 success | 48895821615 **failure**: demo test "command shortcuts…" (focus not reached; a hydration race, fixed in 0f87f51). The push run on the same commit passed. |
| 6b53662 | `e990ea3` | 48896235576 success | 48896240540 success |
| 0f87f51 | `4d389f9` | 48898636914 success | 48898642969 success |
| ffb8090 | `9b9ea18` (published) | 48951273935 success | 48951277974 success |
| daebff5 | `9b9ea18` | 48954651727 success | 48954656990 success |
| 48bdbe6 | `9b9ea18` | 48972524868 **failure**: performance duplicate-read guard miscounted (fixed in 88d94a9) | 48972529221 success |
| c326d0a | `9b9ea18` | 48977821982 success | 48977826026 success |
| 88d94a9 | `9b9ea18` | 48985217969 success | 48985222594 **failure**: demo "landing tour" found two `<video>` elements (see below) |
| 672f746 | `9b9ea18` | 48985413102 success | 48985418418 success |
| 22eab21 (`main`, merge of PR #2) | `9b9ea18` | 48988373663 **failure** in the admin tests; `publish` and `deploy` skipped | n/a |
| 67a933b | `9b9ea18` | n/a | 48992130871 success |
| 13d0c1d (`main`, merge of PR #3) | `9b9ea18` | 48993470471 attempt 1 **failure** in the admin tests (`document-title`, see below); `publish` and `deploy` skipped. Attempt 2 (re-run) success: `verify`, `publish` and `deploy` all passed, so production was deployed automatically (see below) | n/a |

Step results at c326d0a (push run): lint, typecheck and build pass; offline unit tests 7/7; demo Playwright 121 passed; backend migrations applied; contract completeness and schema parity 6/6; live suite 46 passed, 1 skipped; admin 2 passed; production image built and both runtime processes verified.

**`main` failure 48988373663 (admin axe, `color-contrast` on `.primary` in the "Invite administrator" dialog).** Not a colour defect: the settled button is white on `#0f6b47`, about 6.5:1. The axe scan started while the dialog's 100 ms fade/zoom-in was still running. With the animation frozen at 10/30/50 ms, axe reports exactly this violation (1.17, 2.46 and 4.37:1, the green blended with the dialog behind it); from 70 ms on, and once settled, it passes. Fix: both axe helpers now wait for finite animations to finish (`tests/axe-settle.ts`). With the fade slowed 20× so the race is certain, the scan fails without the wait and passes with it. Admin suite 10/10 (×5 repeats) and the accessibility spec 9/9 then passed.

**`main` failure 48993470471 attempt 1 (admin axe, `document-title` on the MFA enrolment screen).** After the invitation preview loads, the page removed the token from the address bar with `router.replace(pathname)`. That is a full app-router navigation: the dynamic page is re-rendered on the server and its streamed metadata (`<Suspense name="Next.Metadata">`) replaced on the client. It lands seconds after load, while the user (or the test) is filling in the form, and is the only event in this flow that touches the document `<title>` after the first paint. Traced at 6× CPU throttling with a MutationObserver: the strip navigation landed about 1 s before the MFA axe scan, and from then on the head held two `<title>` elements. The moment with no title that axe saw in CI was not reproduced locally. Fix: the three token-stripping sites (admin activation, admin password reset, main-origin invitation) now use the History API (`lib/security/strip-url-token.ts`), which the app router observes without a server round trip; the token still leaves the address bar. After the fix, the same trace shows one `<title>` from about 200 ms through the scan and no RSC request for `/admin/activate` or `/admin/reset-password`. Admin suite 10/10 (×5 repeats); demo `workflows`, `phase38-contract-guard`, `phase40-invitation` and `phase44-accessibility` 33/33; lint and typecheck clean. The live invitation flow runs in CI's `test:live` (no local backend stack).

**Automatic production deployment from the 48993470471 re-run.** Attempt 2 passed the flaky check, and with the automatic deployment switch on, the `deploy` job ran the SSH preflight, deployed the pair below and verified the public production endpoints. Pair, from the run's `verified-release-pair` artifact:

- frontend `ghcr.io/techpact-team/nthawifrontend-web@sha256:48fe880442290e55fff6850801ae42cba87a40823c7fdaddd9525896f937c3ff` (`13d0c1d017f566ee162edfa2e49ad64ed869f243`);
- API `ghcr.io/techpact-team/nthawibackend-api@sha256:f932b149f483fef802e15323c58b1fd12aa4ef73fa5cdfe161674bb28200f38d` (`9b9ea18bb180296920d77fb6f411dd6dd40341e8`).

That frontend predates the token-strip fix above. The real-iPhone location check remains an open release blocker; this deployment does not clear it.

**Open intermittent finding (88d94a9 PR run, demo suite on `next dev`).** `workflows` "the landing tour…" first saw one `<video>` with an empty accessible name (inside a hidden element), then a second, visible copy. That is the signature of a streamed Suspense segment whose inline reveal script did not run before React client-rendered the boundary, leaving the hidden server copy in place. `/` is streamed behind `app/loading.tsx` since the CSP made it render per request. Not reproduced in 40 dev-server loads, 25 dev and 25 production loads at 6× CPU throttling (always one video, no orphaned `S:` segment, no CSP violation), or in any other CI run. A CSP block would fail every time; a reveal/hydration race on a slow runner fits better, but the root cause is unproven. The test was left unchanged; watch CI, and on recurrence capture a trace.

## Cross-browser (FE-14.2)

| Scenario | Firefox | WebKit |
|---|---|---|
| Responsive set (phase37-ui, workflows 110/335/486, phase41 charts): 11 tests | 11/11 pass | 11/11 pass |
| Service worker caches only public assets | Pass | Pass |
| Offline shell: reopen, save, reload, persist both events | **Harness limitation**: with Playwright Firefox `setOffline`, the service worker's own fetch was evidently not taken offline, so the real page loaded. It then showed "You're offline…" and an "Open offline clock" link. | Pass |
| Live employee creation (duplicate, lost response, allowance) | Pass | Lost-response injection (`route.fetch` then `abort`) did not reach the page; the UI truthfully showed success. Harness limitation. |
| Live journeys needing geolocation (workplace setup, offline sync, full journey) | **Blocked by emulation** | Not rerun live; PIN check-in with location passes in `location-timestamp.spec.ts` after ffb8090 |

**Geolocation emulation finding.** A probe of `watchPosition` in each engine found:
- Chromium returns `timestamp ≈ Date.now()` in milliseconds.
- Playwright Firefox returns a timestamp about 24 h in the future.
- Playwright WebKit returns it in **microseconds** (1000× too large).

Both were refused as not fresh ("Waiting for a valid, fresh location reading…").

**WebKit repair (ffb8090).** Reproduced first: the WebKit PIN check-in in `location-timestamp.spec.ts` failed and Chromium passed (raw/`Date.now()` ratio 1000.000 vs 1.000). `normalizeLocationTimestamp` now keeps millisecond values, converts a value to milliseconds only when it reads as microseconds within one hour of now, and leaves everything else to the unchanged freshness window. Result: 7/7 (milliseconds unchanged, microseconds converted, fresh vs stale, invalid and non-finite rejected, future rejected, Chromium and WebKit check-in). The backend receives the normalized millisecond `capturedAt`/`locationCapturedAt`. Firefox's 24-hour-ahead timestamp is still rejected as future, by design. Real iPhone Safari remains unverified and is a release blocker (PHYSICAL-DEVICE-TESTS § iPhone location timestamps).

Mobile Chromium and Mobile Safari device emulation were not run as separate projects. Phone widths (320–414 px) are covered in Chromium, Firefox and WebKit by the responsive tests above.

## Not executed here

- Physical devices (see [PHYSICAL-DEVICE-TESTS.md](PHYSICAL-DEVICE-TESTS.md)).
- A replay of the original failure against the old backend image. The root cause is established from source: on backend `main` `a3d5877`, `allowance()` throws a bare `ConflictException` → envelope `CONFLICT` → the frontend on `main` maps it to "Refresh the page to see the latest information".

## Performance (FE-17)

`phase44-performance.spec.ts` on local production builds against the published backend image; medians of 5 navigations; times in ms from navigation start; "data" = last API response of the navigation. Columns: baseline `ffb8090` (before CSP) / CSP `daebff5` / final `794219c`+ (same machine state, measured back to back).

| Route | TTFB | Load | LCP | Data | API reads |
|---|---|---|---|---|---|
| Public landing `/` | 13 / 39 / 43 | 133 / 377 / 229 | 184 / 312 / 328 | 218 / 513 / 326 | 2 |
| Sign in | 30 / 23 / 23 | 105 / 103 / 91 | 100 / 100 / 88 | 123 / 117 / 104 | 1 |
| Employer dashboard | 26 / 22 / 21 | 86 / 130 / 126 | 784 / 588 / 636 | 530 / 508 / 548 | 10 |
| Employee list (3, Micro plan limit) | 21 / 20 / 23 | 64 / 107 / 104 | 396 / 524 / 440 | 376 / 505 / 402 | 10 |
| Attendance (owner, live) | 21 / 19 / 23 | 64 / 94 / 146 | 188 / 316 / 296 | 107 / 157 / 210 | 1 |
| Employee dashboard | 16 / 21 / 19 | 56 / 112 / 120 | 236 / 348 / 420 | 214 / 328 / 399 | 2 |
| Attendance context (clock) | 21 / 21 / 17 | 60 / 92 / 101 | 292 / 444 / 452 | 277 / 422 / 426 | 4 |

- Duplicate API reads per navigation: 0 everywhere (guarded). JS decoded per route 0.75–1.5 MB, unchanged by this phase; first-visit transfer 238 KB (`/`), 72 KB (`/sign-in`).
- Idle 65 s: owner dashboard 2 reads, employee home 1 (60 s refresh by design). Offline sync, reconnect → confirmation: 943 / 1102 / 1052 ms.
- Request waves (794219c), start after `/auth/me` returns, baseline → fixed: dashboard `attendance-attempts`/`corrections` 176–234 → 36–105 ms; employee list `subscription`/`plans` 181–277 → 40–80 ms.
- Run-to-run noise is about ±70 ms on authenticated routes (routes not touched by a change moved by that much between identical runs), so only the `/` regression (static → per-request, the CSP's documented cost) and the request-wave change are claimed. A first "after" run taken while another build was compiling was discarded.
