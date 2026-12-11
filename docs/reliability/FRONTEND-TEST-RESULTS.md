# Frontend test results: Phase 44 candidate

Executed locally on 2026-12-12 (Windows 11, Node 22.23.5, pnpm 10.28.2, Playwright browsers chromium-1255, firefox-1572, webkit-2388).

- **Frontend:** branch `release/phase44-frontend-reliability`, based on `origin/main` `3d6fee8`.
- **Backend:** NthawiBackend `e990ea3d63414c776717beda560e9aa671fd719c` (branch `release/phase43-backend-reliability`, **unpublished**). The API image was built from that source with `backend/infrastructure/docker/api.Dockerfile`, as CI does for non-release runs.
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
| Contract parity | `openapi.v1.json` `43cd06cc…e1be1` and `api-types.ts` `86990396…ed23` are byte-identical to backend `e990ea3` blobs |

## Browser suites (Chromium)

| Suite | Result |
|---|---|
| `pnpm test` (demo-mode regression) | **93/93 pass** |
| `pnpm test:live` (real backend) | **41 pass, 1 skipped, 0 fail**. The skip is pre-existing and intentional: an obsolete main-origin platform sign-in flow, covered by `test:admin`. |
| `pnpm test:admin` | **2/2 pass** |

New live tests in this phase:
- `phase44-employee-creation.spec.ts`: pass
- `phase44-offline-sync.spec.ts`, two tests:
  - restart, sync, lost response and rejection: the final version passed twice, once alone and once in the full live suite;
  - account isolation on a shared device: added after the full live run and passed alone.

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
- GitHub Actions CI for this branch: blocked until backend `e990ea3` is published (`BACKEND_REF` checkout).
- A replay of the original failure against the old backend image. The root cause is established from source: on backend `main` `a3d5877`, `allowance()` throws a bare `ConflictException` → envelope `CONFLICT` → the frontend on `main` maps it to "Refresh the page to see the latest information".
