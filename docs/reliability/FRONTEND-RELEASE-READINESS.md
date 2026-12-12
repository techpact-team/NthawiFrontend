# Nthawi frontend: Phase 44 release readiness

**Decision: NOT READY FOR PRODUCTION RELEASE. Ready for review as a candidate.**

The frontend work is implemented and passes every automated gate locally and in GitHub Actions, against the real backend candidate. Release is blocked by items outside this repository:
1. the backend candidate (`4d389f9`) is not yet merged to backend `main`, so no `sha-<commit>` image digest exists to pair with this frontend;
2. no physical-device validation has been done, including a possible iOS geolocation timestamp issue (see Security and limitations).

Companion documents:
- [FRONTEND-TRACKER.md](FRONTEND-TRACKER.md): per-task status
- [FRONTEND-TEST-RESULTS.md](FRONTEND-TEST-RESULTS.md): evidence
- [OFFLINE-PWA.md](OFFLINE-PWA.md): offline architecture, storage, synchronization and capability matrix
- [PHYSICAL-DEVICE-TESTS.md](PHYSICAL-DEVICE-TESTS.md): device checklist (not executed)

The workforce, responsive, accessibility and security reports requested separately are consolidated below.

## 1. Reported problems and verified root causes

| Problem | Root cause | Status |
|---|---|---|
| Employee creation showed "Refresh the page to see the latest information" | Backend `main` (`a3d5877`) answered a full plan allowance, a locked email and an invalid invitation state with a bare `409 CONFLICT`. The frontend mapped every generic `CONFLICT` to stale-page copy. New organisations start on **Micro (3 employees)**, and pending invitations count toward it, so adding a fourth person reproduces the message. This was established from source on both sides. The specific production occurrence is unconfirmed (no request ID was available). | Fixed with backend candidate codes plus frontend copy; verified live |
| Offline PWA only showed a fallback page | The service worker cached only `offline.html` | Restricted offline attendance shell, scoped drafts and synchronization; verified live in Chromium |
| Responsiveness | The patch introduced table, dialog and map regressions; there was an intermittent dashboard chart overflow at 1024 px | Fixed; responsive suites pass on Chromium, Firefox and WebKit |
| Integration completeness | Contract was behind the backend; sync retried every failure forever; CI could pair a stale image | Contract synchronized; retry classification; release guard |

## 2. Changes (commits on `release/phase44-frontend-reliability`)

| Commit | Summary |
|---|---|
| e38d999 | Phase 43/44 package applied verbatim (provenance) |
| 86d9e67 | Restore table/dialog layout regressed by the patch; contain chart overflow |
| b8ebc92 | Contract synchronized with backend `e990ea3`; clearer employee and conflict errors |
| 938034a | Offline sync failure classification, bounded retry, Web Locks, resume triggers; precache bypasses HTTP cache |
| 9578026 | Live regressions: employee creation and offline synchronization |
| 894f28a | CI: pin `BACKEND_REF`; refuse release images not published for that ref |
| a42e71f | 44px removal action; shared live test helpers |
| bf2af9e | Live test: offline drafts never cross accounts on a shared device |
| dd60913 | Contract synchronized with backend `4d389f9`; employee form focuses the rejected field and links the allowance error to the subscription page |
| 0f87f51 | Command-shortcut test waits for hydration (CI flake) |

Main files touched: `components/{offline-attendance,workforce,workforce-forms,work-ui,clock,shell,account,connectivity,employee,attendance-data}.tsx`, `lib/api/{errors,employee-request,session}.ts(x)`, `public/{sw.js,offline-store.mjs,offline-attendance.*}`, `app/nthawi.css`, `docs/contracts/v1/*`, `.github/workflows/frontend-container.yml`, `tests/phase44-*.spec.ts`, `tests/live-helpers.ts`.

## 3. Employee creation verification (live, Chromium)

On a new Micro organisation, against the real backend:
- The first employee is created and the backend generates the employee ID. The request carries a UUID `clientRequestId`.
- A duplicate email shows "An employee with this email already exists…". The dialog stays open with entries kept, and nothing is created.
- When the response is lost after the server committed, the UI says creation was not confirmed and keeps the entries. Resubmitting sends the **same** `clientRequestId`, and the database holds **one** employee.
- The allowance panel shows "3 / 3 employees", "allowance is full".
- A fourth employee gets "Your employee allowance has been reached…" with a "Review subscription" link, never "Refresh the page". Nothing is created.

Existing live coverage (unchanged, passing) includes invitation via Mailpit, activation, supervisor creation, supervised device registration and approval, and employee removal.

## 4. Offline behaviour

See [OFFLINE-PWA.md](OFFLINE-PWA.md). Verified live in Chromium:
- prepare online → offline shell → arrival and departure persist through a reload and a restart;
- automatic return and sync on reconnection;
- a lost response followed by an identical retry;
- exactly one pending `connection_failed` correction, and zero attendance sessions;
- a later `CORRECTION_ALREADY_PENDING` is shown as not accepted, never retried, and removed only by the employee;
- on a shared device, when employee A's session ends offline, the app shows only "Sign in to continue". Employee B then sees and submits none of A's times, and A's times are submitted under A once A signs in again.

## 5. Architecture inventory (FE-01)

- **Routes:** `/` and `/pricing` are marketing pages. `/[account]` holds sign-in, register, activate, invitation and reset. `/workspaces` is the organisation picker. `/workspace/[slug]/[...section]` holds owner and supervisor pages. `/employee/[page]` holds employee pages. `/platform/[page]` and `/admin/*` form the admin app, served on a separate origin by `proxy.ts` and `NTHAWI_APP_AREA`. `/api/v1/[...path]` is a same-origin proxy to the API.
- **API client:** `lib/api/http.ts` and `client.ts` (typed against `docs/contracts/v1/api-types.ts`), with services per domain. Errors are normalized to `ApiHttpError` (contract code, status, request ID).
- **State:** SWR via `lib/api/hooks.ts` (`useApiQuery`, `useApiAction`, and invalidation by key). Session and organisation selection live in `lib/api/session.tsx`, and tenant cache clearing happens on change.
- **Forms:** `Form` in `components/work-ui.tsx` (react-hook-form, zod email check, in-flight guard, retained values on error).
- **PWA:** `app/manifest.ts`, `public/sw.js`, the update banner in `components/connectivity.tsx`.
- **Offline:** `public/offline-store.mjs`, shared by the public shell and the app; `components/offline-attendance.tsx`; and the legacy single draft in `lib/attendance/drafts.ts`.
- **Tests:**
  - Demo-mode Playwright (`playwright.config.ts`, fixture adapter).
  - Live (`playwright.live.config.ts`, real API).
  - Admin (`playwright.admin.config.ts`).
  - Node unit tests for the offline store and service worker.

No competing client or state framework was introduced.

## 6. Responsive audit (FE-10)

Automated coverage (passing):
- Route sweeps at 320, 360, 390, 414, 768, 1024 and 1440 px over dashboard, attendance, employees, workplaces, schedules, reports, settings and subscription (`phase37-ui`, `workflows`), plus device onboarding and employee screens (`phase38`, `phase39`).
- No document overflow, and tables scroll inside `.table-scroll`.
- Dialogs keep the submit reachable at phone widths.

Changes:
- The employee directory becomes cards below 640 px, with a "Sort records" control.
- Attendance tables keep the established local horizontal scroll with single-line cells.
- Chart overflow is contained.
- Dialog inputs are 16 px to prevent iOS zoom.

Not done: a 1920 px sweep, a landscape pass and a stored screenshot set (390/768/1440). The existing `release-evidence.ts` helper can capture these with `NTHAWI_SCREENSHOT_DIR`.

## 7. Accessibility (FE-11)

- Outcomes use `role="alert"` (failures) and `role="status"` (progress and success), and every state is written in text, not colour alone.
- The offline draft state is described in words ("waiting to retry", "not accepted (CODE)…").
- New controls are native buttons with 44 px targets on phones, and the offline shell has visible focus outlines.
- The patch's `Grid` table adds explicit table, rowgroup, row and cell roles so the card layout stays readable to screen readers.

Not performed: a formal WCAG 2.2 AA audit (contrast measurement, screen-reader walkthrough, keyboard trap review of every dialog). No conformance is claimed.

## 8. Security and privacy review (FE-16)

- **Storage:** no passwords, tokens, PINs, QR secrets, WebAuthn material, names, emails or coordinates are stored for offline use (asserted in the live test). The session cookie is HttpOnly (asserted in live-fullstack).
- **Caches:** only the 8 public shell assets. `/api/v1/*`, navigations and RSC responses are never stored (asserted).
- **Isolation:** offline reads and writes are filtered by user, organisation and employee. The session is re-validated against the server before every sync. Sign-out warns about unsent times, then purges them. Organisation switches clear the permit.
- **Replay:** a stable UUID plus the backend's correction idempotency; offline times can only become employer-reviewed corrections.
- **Release integrity:** the new CI guard prevents publishing a frontend paired with a backend image not built from `BACKEND_REF`.
- **Dependencies:** `pnpm audit` reports none.
- **Findings and recommendations:**
  - No Content-Security-Policy is set by the frontend or the backend's Caddy configuration. Recommend adding one. `offline.html` would then need its inline script and `onclick` handlers moved to a file. `offline-attendance.html` is already CSP-ready.
  - Browser storage is not encrypted. Offline capture warns that it is for private devices only.
  - Revocation during disconnection cannot be detected until reconnection.

## 9. Provenance

| Item | Value |
|---|---|
| Backend source commit | `4d389f90b1488b520215da20ea2f8730302d9126` (candidate branch head; contract last changed in `69eb5bd`) |
| OpenAPI SHA-256 | `8bac6690b314c80d67cfaae1b91f1d20ab3561f4bdd29bc0d81e0b98619f4d14` |
| Generated types SHA-256 | `2cb6eda6cad0296a9875e1d7131adbbab8716f8691774951f1b861c5baa14b95` |
| Frontend commit | head of `release/phase44-frontend-reliability` (see pull request) |
| CI | non-release pipeline green end to end (see FRONTEND-TEST-RESULTS § CI); the release path is not exercised until the pinned image exists |
| Image digests | none published; none fabricated |

## 10. Required before release

1. Backend: merge `release/phase43-backend-reliability` after backend CI, and let the backend workflow publish `sha-<commit>` for the merge commit on `main`.
2. Frontend: set `BACKEND_REF` to that commit and re-synchronize the contract if it changed. Set `BACKEND_IMAGE` to the published digest (the release guard refuses any other pairing), then run CI to green.
3. Run [PHYSICAL-DEVICE-TESTS.md](PHYSICAL-DEVICE-TESTS.md). Prioritize iPhone geolocation (P9–P11) because of the emulated-WebKit microsecond timestamp finding.
4. Keep `NTHAWI_CD_ENABLED` false until the paired release is approved and backup/restore is tested.
