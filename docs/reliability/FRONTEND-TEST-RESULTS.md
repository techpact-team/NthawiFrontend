# Frontend test results: Phase 44 candidate

Executed locally on 2026-12-12 (Windows 11, Node 22.23.5, pnpm 10.28.2, Playwright browsers chromium-1255, firefox-1572, webkit-2388).

- **Frontend:** branch `release/phase44-frontend-reliability`, based on `origin/main` `3d6fee8`.
- **Backend:** NthawiBackend `release/phase43-backend-reliability`. First `e990ea3d63414c776717beda560e9aa671fd719c`, then the current head `4d389f90b1488b520215da20ea2f8730302d9126`. Both commits are on GitHub; neither has a published `sha-<commit>` image. Each API image was built locally from source with `backend/infrastructure/docker/api.Dockerfile`, as CI does for non-release runs.
- **Isolated stack:** compose project `nthawi-fe44live` (PostGIS 16-3.5, Mailpit 1.27.8, dynamic loopback ports, per-run random secrets). All migrations up to `202612100001_phase43_employee_reliability` were applied. No shared or production database was used.

## Static and unit gates

| Gate | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Pass |
| `pnpm lint` | Pass (0 errors, 0 warnings) |
| `pnpm typecheck` | Pass |
| `node --test scripts/tests/offline-store.test.mjs` | 7/7 pass |
| `pnpm build` (standalone) | Pass |
| `pnpm audit` (prod and all) | No known vulnerabilities |
| Contract parity | `openapi.v1.json` `8bac6690…4d14` and `api-types.ts` `2cb6eda6…b95` are byte-identical to backend `4d389f9` blobs and match the backend's `API-CONTRACT-HANDOFF.md` |

## Browser suites (Chromium)

| Suite | Result |
|---|---|
| `pnpm test` (demo-mode regression) | **93/93 pass** |
| `pnpm test:live` (real backend) | **42 pass, 1 skipped, 0 fail** against `e990ea3`, and again against `4d389f9` after the contract sync. The skip is pre-existing and intentional: an obsolete main-origin platform sign-in flow, covered by `test:admin`. `NTHAWI_LIVE_FRONTEND_URL` must name the frontend origin the API allows; one run without it failed a step with 403 for that reason alone. |
| `pnpm test:admin` | **2/2 pass** (both backends) |

New live tests in this phase:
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

Step results at 0f87f51 (push run): lint, typecheck and build pass; offline unit tests 7/7; demo Playwright 93 passed; backend migrations applied; contract completeness and schema parity 6/6; live suite 42 passed, 1 skipped; admin 2 passed; production image built and both runtime processes verified.

## Cross-browser (FE-14.2)

| Scenario | Firefox | WebKit |
|---|---|---|
| Responsive set (phase37-ui, workflows 110/335/486, phase41 charts): 11 tests | 11/11 pass | 11/11 pass |
| Service worker caches only public assets | Pass | Pass |
| Offline shell: reopen, save, reload, persist both events | **Harness limitation**: with Playwright Firefox `setOffline`, the service worker's own fetch was evidently not taken offline, so the real page loaded. It then showed "You're offline…" and an "Open offline clock" link. | Pass |
| Live employee creation (duplicate, lost response, allowance) | Pass | Lost-response injection (`route.fetch` then `abort`) did not reach the page; the UI truthfully showed success. Harness limitation. |
| Live journeys needing geolocation (workplace setup, offline sync, full journey) | **Blocked by emulation** | **Blocked by emulation** |

**Geolocation emulation finding.** A probe of `watchPosition` in each engine found:
- Chromium returns `timestamp ≈ Date.now()` in milliseconds.
- Playwright Firefox returns a timestamp about 24 h in the future.
- Playwright WebKit returns it in **microseconds** (1000× too large).

The app correctly refuses both as not fresh ("Waiting for a valid, fresh location reading…"), so these journeys cannot be exercised in emulated Firefox/WebKit. It is unknown whether real Safari reports microseconds. If it did, workplace setup and location-based attendance would never complete on iPhones. This is the highest-priority physical-device check (P9–P11 on D3). The freshness logic was deliberately not loosened on emulation evidence.

Mobile Chromium and Mobile Safari device emulation were not run as separate projects. Phone widths (320–414 px) are covered in Chromium, Firefox and WebKit by the responsive tests above.

## Not executed here

- Physical devices (see [PHYSICAL-DEVICE-TESTS.md](PHYSICAL-DEVICE-TESTS.md)).
- A replay of the original failure against the old backend image. The root cause is established from source: on backend `main` `a3d5877`, `allowance()` throws a bare `ConflictException` → envelope `CONFLICT` → the frontend on `main` maps it to "Refresh the page to see the latest information".
