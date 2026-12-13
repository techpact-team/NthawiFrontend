# Nthawi frontend: Phase 44 release readiness

**Decision: NOT READY FOR PRODUCTION RELEASE. Ready for review as a candidate.**

The frontend work is implemented, paired with the published backend release and passes every automated gate locally and in GitHub Actions. The backend pairing blocker is resolved: backend PR #5 merged to `main` as `9b9ea18`, its image is published as `ghcr.io/techpact-team/nthawibackend-api@sha256:f932b149f483fef802e15323c58b1fd12aa4ef73fa5cdfe161674bb28200f38d`, and `BACKEND_REF`/`BACKEND_IMAGE` name that pair. Release remains blocked by:
1. **Physical-device validation**, none performed. Highest priority: **real iPhone Safari location capture** (P9–P11 and the procedure in PHYSICAL-DEVICE-TESTS § iPhone location timestamps). Emulated WebKit reports location timestamps in microseconds; the frontend now normalizes them, but whether real Safari does the same is unverified.
2. Production deployment needs explicit authorisation, and the Caddy/production response headers must be checked for the CSP (§ 8).

**Update 2026-12-13 (`feat/mobile-ui-refinement`, not merged).** The pair advances to backend `aabb12c` (PR #6, pilot employee limits) and `ghcr.io/techpact-team/nthawibackend-api@sha256:83caae9cec9e81642fa4be06f78d7abc3d2a82b276adcc5a03088bac2b88a960`. During the pilot the backend reports `employeeLimitEnforced: false`. The frontend then hides the allowance gauge and upgrade prompts, and creation beyond the former plan limit was verified against the real image. Genuine 409 allowance errors still show their reason when enforcement is on. The blockers above are unchanged. Merging to `main` deploys automatically while `NTHAWI_CD_ENABLED` is on, so the merge itself needs deployment authorisation.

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
| fdf4554 | CI: pin `BACKEND_REF` `9b9ea18` and its published image digest; contract provenance updated |
| ffb8090 | Normalize microsecond geolocation timestamps (WebKit) before the unchanged freshness checks |
| 922de20 | Enforced nonce-based Content-Security-Policy; offline page script externalized (cache `nthawi-public-v8`) |
| d99eb0b | Device-replacement test waits for the settled state (race exposed by per-request rendering) |
| daebff5 | Live test: offline organisation switching keeps drafts scoped and unsent |
| 794219c | Dashboard follow-up and employee allowance reads start with the page (one request wave less) |
| 48bdbe6, 88d94a9 | FE-17 performance profile spec (per-document read counting) |
| d8c0dc0 | Desktop and landscape layout tests (1920×1080, 1024×768, 844×390) |
| c326d0a | WCAG 2.5.3 label-in-name fixes; axe-core WCAG 2.2 A/AA and keyboard regression tests |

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

Full-viewport pass (`phase44-responsive.spec.ts`, d8c0dc0) at 1920×1080, 1024×768 and 844×390: public pages and both offline shells; nine owner sections with header controls inside the top bar, reachable navigation and wide tables scrolling inside their frame; the employee registration dialog inside the viewport with "Create invitation" reachable; the five employee views with the fixed navigation never covering content; the QR viewfinder fully visible above the navigation in phone landscape. No overflow was found, so no layout change was needed. 21 screenshots were captured with `NTHAWI_SCREENSHOT_DIR` for review; they are not committed. Physical-device checks (P15) remain.

## 7. Accessibility (FE-11)

- Outcomes use `role="alert"` (failures) and `role="status"` (progress and success), and every state is written in text, not colour alone.
- The offline draft state is described in words ("waiting to retry", "not accepted (CODE)…").
- New controls are native buttons with 44 px targets on phones, and the offline shell has visible focus outlines.
- The patch's `Grid` table adds explicit table, rowgroup, row and cell roles so the card layout stays readable to screen readers.

Automated audit (c326d0a): axe-core with the WCAG 2.0/2.1/2.2 A and AA rule sets, at 1280 and 390 px, on 7 public/offline pages, 11 owner sections plus the add-employee dialog, 6 employee views and 5 platform views, and on 7 dedicated admin-app screens.
- Found: one rule, `label-content-name-mismatch` (WCAG 2.5.3 Label in Name), on every signed-in page: the account menu ("Account menu" vs visible initials), the notifications link and the search trigger. Fixed so each accessible name contains or starts with the visible text; the ⌘K hint is `aria-hidden` and announced through `aria-keyshortcuts`.
- After the fix: 0 violations on all audited views (regression tests in `phase44-accessibility.spec.ts` and `admin-app.spec.ts`).
- Keyboard (scripted): the skip link is the first stop and moves to the content; every tab stop on sign-in, the employee directory and employee home shows a visible focus indicator; focus never stalls; the add-employee dialog takes focus and returns it to its trigger on Escape.

Not performed: screen-reader walkthroughs (VoiceOver, TalkBack, NVDA), 200%/400% zoom and reflow checks, and manual review of rules axe cannot decide (for example meaningful sequence and error suggestions). Automated checks catch only part of WCAG, so **no WCAG 2.2 AA conformance is claimed**.

## 8. Security and privacy review (FE-16)

- **Storage:** no passwords, tokens, PINs, QR secrets, WebAuthn material, names, emails or coordinates are stored for offline use (asserted in the live test). The session cookie is HttpOnly (asserted in live-fullstack).
- **Caches:** only the 8 public shell assets. `/api/v1/*`, navigations and RSC responses are never stored (asserted).
- **Isolation:** offline reads and writes are filtered by user, organisation and employee. The session is re-validated against the server before every sync. Sign-out warns about unsent times, then purges them. Organisation switches clear the permit.
- **Replay:** a stable UUID plus the backend's correction idempotency; offline times can only become employer-reviewed corrections.
- **Release integrity:** the new CI guard prevents publishing a frontend paired with a backend image not built from `BACKEND_REF`.
- **Dependencies:** `pnpm audit` reports none.
- **Findings and recommendations:**
  - **Content-Security-Policy (922de20), enforced.** `proxy.ts` issues a fresh nonce per request: `default-src 'self'; script-src 'self' 'nonce-…' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: <map tile origin>; font-src 'self'; connect-src 'self' <map tile origin>; worker-src 'self' blob:; media-src 'self' blob:; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'` (+ `upgrade-insecure-requests` on HTTPS). The static offline pages get the same policy with `script-src 'self'` from `next.config.mjs` (their inline script moved to `offline.js`).
    - Exceptions: `style-src 'unsafe-inline'` (React `style` attributes, MapLibre and Recharts inline styles; a style nonce would disable it), `blob:` for MapLibre workers and camera media, and `'unsafe-eval'` in development only. Map origins come only from the configured `https` style URLs (`NEXT_PUBLIC_MAP_STYLE_URL`, `NEXT_PUBLIC_SATELLITE_STYLE_URL`, `NTHAWI_CSP_MAP_ORIGINS`). No wildcards.
    - Cost: Next.js applies nonces only to per-request renders, so the root layout calls `connection()` and `/`, `/pricing` and `/workspaces` are no longer prerendered (§ 10 Performance).
    - Rollback: `NTHAWI_CSP_MODE=report-only` sends the same policy as `Content-Security-Policy-Report-Only`.
    - Verified on a production build: headers, per-request nonces, a nonce on every script, and zero `securitypolicyviolation` events across public, owner (including a rendered map), employee, offline and service-worker flows; the full demo, live and admin suites pass under the policy. Caddy adds no CSP of its own; confirm the deployed responses carry this header.
  - Browser storage is not encrypted. Offline capture warns that it is for private devices only.
  - Revocation during disconnection cannot be detected until reconnection.

## 9. Provenance

| Item | Value |
|---|---|
| Backend release commit | `9b9ea18bb180296920d77fb6f411dd6dd40341e8` (backend `main`, merge of PR #5: candidate `4d389f9` + BOM removal `f474392`; contract last changed in `69eb5bd`) |
| Backend image | `ghcr.io/techpact-team/nthawibackend-api@sha256:f932b149f483fef802e15323c58b1fd12aa4ef73fa5cdfe161674bb28200f38d` (tag `sha-9b9ea18…`, backend run 48950585068; `imagetools inspect` resolves to the same digest) |
| OpenAPI SHA-256 | `8bac6690b314c80d67cfaae1b91f1d20ab3561f4bdd29bc0d81e0b98619f4d14` |
| Generated types SHA-256 | `2cb6eda6cad0296a9875e1d7131adbbab8716f8691774951f1b861c5baa14b95` |
| Frontend commit | head of `release/phase44-frontend-reliability` (see pull request) |
| CI | pipeline green end to end on PR #2 (see FRONTEND-TEST-RESULTS § CI); the release-only image steps run only on `main`/tags |
| Image digests | backend digest taken from the publish log and re-resolved from the registry; nothing fabricated |

## 10. Performance (FE-17)

Measured with `phase44-performance.spec.ts` on a local production build against the real backend (5 navigations per route, medians; machine otherwise idle). Local loopback numbers: useful for comparing builds, not for predicting field latency.
- No duplicate API reads in any navigation (now a test guard); JavaScript size and API read counts unchanged by this phase; idle polling 2 reads per 65 s (owner dashboard) and 1 (employee home), matching the 60 s refresh design; offline-draft sync 0.9–1.1 s from reconnection to the server's confirmation.
- Fixed (794219c): the dashboard's "Needs attention" reads and the employee allowance reads waited for the day book. They now start in the same wave as the rest of the page (attempts/corrections start 36–105 ms after `/auth/me` instead of 176–234 ms; subscription/plans 40–80 ms instead of 181–277 ms), one round trip less on slow links.
- Accepted cost of the CSP: `/` is rendered per request instead of prerendered (TTFB 13 → 39–43 ms, load 133 → 229–377 ms, LCP 184 → 312–328 ms locally). Authenticated routes were already per-request; their medians moved within run-to-run noise (about ±70 ms). Avoiding it would require dropping nonces for an experimental hash-based mode that does not cover Next.js inline scripts.
- Not measured: production hosting, CDN behaviour, real mobile networks and low-end devices.

## 11. Required before release

1. Run [PHYSICAL-DEVICE-TESTS.md](PHYSICAL-DEVICE-TESTS.md), starting with the iPhone location procedure (blocker).
2. Confirm the deployed responses carry the CSP and that no proxy strips or duplicates it.
   Also load `/` a few times on staging and confirm the tour video appears once: one CI run saw a duplicated streamed segment on the landing page that could not be reproduced (FRONTEND-TEST-RESULTS § CI).
3. Merge PR #2 only after the above; merging to `main` triggers the release image build, which the guard ties to `BACKEND_REF` `9b9ea18`/`sha256:f932b149…`.
4. Keep `NTHAWI_CD_ENABLED` false until the paired release is approved and backup/restore is tested. No production deployment without explicit authorisation.
