# Phase 40B — Fast location acquisition and reliable invitations

**Branch:** `release/phase40-frontend`  
**Baseline:** `v0.2.3` / `b1ee2d9a19886fe18e568de0fac064d5124de2de` (verified Phase 39 frontend)  
**API contract:** Verified Phase 39A Nthawi API v1 (`docs/contracts/v1/source-release.txt`, backend `28922e714ea586a9647715fc11b32d144fce41a0`). No contract files were changed.  
**Scope decision:** No Phase 40A backend implementation, branch or document was available locally or on either GitHub remote at the time of this work. Per the release instruction, all independent frontend work was implemented against the verified v1 contract; no endpoint, response property or invitation delivery status was invented. Phase 40A-dependent items are listed as pending below.

## Confirmed root causes

1. **Acquisition was serial.** The only employee GPS request was opened inside `Clock.submit()` (`components/clock.tsx:236` at baseline), after credential validation and after QR decode/PIN entry. Camera start, QR decode (`components/camera.tsx`, 180 ms polling loop) and PIN typing therefore preceded any location work instead of overlapping it.
2. **A self-imposed 20 m gate overrode the backend threshold.** `lib/geo.ts:113` finished early only at `accuracy <= Math.min(20, target)`, while the workplace `target` is `maxAccuracyMetres` (typically 50 m) and the server accepts any accuracy up to that limit provided the uncertainty circle lies inside the geofence (`backend/src/modules/attendance/policy.ts:1-5`). A perfectly acceptable 30–50 m fix was held until the 18 s deadline. This was the dominant delay.
3. **The improvement rule could hold a good fix unnecessarily.** The old `needsImprovement` check treated any reading near the boundary as needing more work, and a single fluctuating reading blocked early completion. At the deadline, the app accepted whatever fix it had, so the employee waited the full window without gaining accuracy.
4. **No evidence reuse or reacquisition.** Every attempt created a new watcher; a fix that expired while the authenticator prompt was open produced an error instead of a new attempt with a fresh fix and a new `clientRequestId`. Cancellation surfaced a raw technical error, and there was no Retry action.
5. **Verbose feedback.** Progress included “Waiting for a valid, fresh location reading…”, “Estimates disagree…” and “Best uncertainty: ±N m.” with no immediate feedback at Clock In/Out selection.
6. **Invitation UI overstated state.** The employee directory and detail page showed only the coarse backend `status`; the detail action was labelled “Renew invitation” and gave no indication that issuance only generates an invitation and queues an email. Activation-link copy failure was silent, tokens stayed in the address bar, and there was no stable PWA manifest ID.
7. **Avoidable render and bundle work.** `ShellContext.Provider` received a fresh object on every shell render, and `qrcode` was statically imported into `device-registration.tsx`, which is loaded on every employee page including the time clock.

No reverse geocoding, duplicate GPS effects or continuous tracking outside the attendance workflow were found. `getCurrentPosition` was not used; a single `watchPosition` watcher per capture was correctly cleaned up.

## Implementation changes

| Area | Change |
|---|---|
| `lib/geo.ts` | Added `LocationFeedback` (`detailed` for the owner pin picker, `concise` for attendance), `LocationState`, `LocationAcquisitionError` with codes, `isQualifyingPosition()` and immediate early exit using the configured workplace accuracy (`min(earlyExitAccuracy, target)`). A stale, invalid or fluctuating reading now reports “Improving location accuracy…”; concise failures map to the five required messages. Deadline fallback retains the original owner-picker behaviour; attendance rejects evidence that the backend would reject for accuracy instead of submitting it. Timestamps are never rewritten or averaged. |
| `hooks/use-precision-location.ts` | Replaced the abort-and-recreate wrapper with one managed session: `start()` reuses an in-flight acquisition; `capture()` reuses a still-fresh fix for attendance; `retry()`, `cancel()`, `reset()` and `dismiss()` give explicit lifecycle control. Added `performance.mark` instrumentation (`nthawi:location-start`, `location-qualified`, `assertion-start/end`, `attendance-submitting`). All watchers, timers and listeners stop on success, cancellation, navigation and timeout. |
| `components/clock.tsx` | Acquisition starts on entry to `/employee/clock` and runs during QR scanning/PIN entry. The submit handler gives immediate feedback, awaits one managed fix, requests the WebAuthn challenge with that exact evidence, and reacquires with a **new** `clientRequestId` if evidence expires before or during verification. Outside-boundary fixes are still submitted so the backend returns the accurate rejection. Status text is now “Detecting location… / Improving location accuracy… / Location verified.” with Retry and Cancel actions; `±N m` noise is gone. |
| `components/attendance-security.tsx`, `lib/attendance/*`, contract files | Unchanged. GPS, geofence, freshness, credential policy, WebAuthn, QR/PIN and receipt idempotency remain backend-enforced. |
| `components/shell.tsx` | Stable context value via a small memoizing `ShellProvider`, so drawer/notification updates no longer re-render every clock consumer. |
| `components/device-registration.tsx` | `qrcode` is imported only when a registration code is displayed; employee clock routes no longer ship the encoder. MapLibre, recharts and jsQR were already lazy. |
| `app/manifest.ts`, `public/sw.js` | Stable manifest `id: '/'`; public cache bumped to `nthawi-public-v6` so installed PWAs pick up updated assets. API responses remain excluded from the cache. |
| `app/layout.tsx` | `referrer: 'no-referrer'` prevents invitation/activation tokens in URLs from leaking via `Referer` to third parties. |
| `components/workforce.tsx`, `components/work-ui.tsx` | “Invitation pending” and “Account activated” statuses; explicit note that the API does not report delivery or expiry; “Resend invitation” confirms generation (not delivery) and guards duplicate requests for the same employee; activation-link generation and clipboard failures are guarded/reported. |
| `components/account.tsx`, `lib/invitations.ts` | Token retained in component state and removed from the address bar after read-only preview; SWR no longer uses the raw token as a cache key; safe invalid/used/replaced message plus the exact expiry message when a backend identifies expiry. Preview remains non-consuming; success still directs the employee to sign in. |
| Tests | `tests/phase40-location.spec.ts` (6 tests), `tests/phase40-invitation.spec.ts` (4 tests); updated 5 assertions in `tests/precision-location.spec.ts`, SW cache assertions, and added a non-consuming preview check to `tests/live-fullstack.spec.ts`. |

## Before / after location measurements

Measured on the same dev preview with a stubbed geolocation watcher emitting one fresh **30 m** fix inside the workplace boundary, from click to “Check-in recorded” (Chromium headless, 390 px mobile viewport):

| Build | Time | Reason |
|---|---|---|
| `v0.2.3` baseline | **18,206 ms** | 30 m missed the old 20 m early-exit gate; the watcher ran until the 18 s deadline before accepting the fix. |
| Phase 40B | **302 ms** | The fix satisfies the backend's configured 50 m uncertainty rule and boundary check, so acquisition stops immediately; submission follows without artificial delay. |

The new automated test also asserts `location-qualified − location-start < 5 s`, `result − attendance-entry < 8 s` and `result − attendance-submitting < 5 s` under the same conditions; a slow first reading and improving accuracy complete before the deadline (no `fastForward` of the 18 s timer). These are stubbed-browser measurements, not physical GNSS/hardware timings.

## Verification

| Check | Result |
|---|---|
| ESLint | Passed; only the pre-existing generated-QR `<img>` warning remains. |
| Type checking and production build | Passed (Next 16.4.6, Turbopack). |
| Default Playwright regression | **82 passed** (72 Phase 39 baseline + 6 location + 4 invitation). |
| Live production-build contract UI | **9 passed**, 1 pre-existing obsolete skip (`contract-v1-ui.spec.ts`). Covers WebAuthn challenge binding, delayed GPS, stale reacquisition with a new request ID and SW v6. |
| Live production-build contract guard | **3 passed** (`phase38-contract-guard.spec.ts`). |
| Dedicated admin application | **1 passed**. |
| Live full-stack / device onboarding / Phase 39 employee suites | **Not run** — no backend reachable at `NTHAWI_API_ORIGIN` (`localhost:3001`) in this environment. Required before release. |
| Physical Android Chrome, iOS Safari, installed PWA | **Not run** — no physical devices available. Responsive navigation and clock flows were exercised at 320–1440 px in Chromium; Firefox/WebKit hardware-specific timing is pending. |

## API contract compatibility

- Every request still uses the verified v1 routes and generated types in `docs/contracts/v1/`. No endpoint, DTO, status value or delivery property was added.
- No email delivery success is inferred from employee `status`. “Queued for email delivery” reflects the documented backend behaviour of POST `/organisations/{org}/employees/{id}/invitation`; “Invitation pending” reflects `status: invited`.
- The generated activation-link endpoint remains owner/supervisor authorised and shareable; its link is still displayed and copied from the backend response.

### Pending Phase 40A integration (blocked on verified backend)

1. Import the exact Phase 40A OpenAPI document and generated TypeScript types from the reviewed backend commit and update `source-release.txt` checksums.
2. Map explicit invitation delivery status (`queued`/`sent`/`delivery failed`), the backend-provided expiration timestamp, and replaced/used/expired token codes to the existing UI states. Do not derive these from account status.
3. Wire failed-email feedback and an actual expiry-specific activation message to those contract fields; remove the current generic fallback where a precise status is available.
4. Run the full live suites (`live-fullstack`, `phase38-device-onboarding`, `phase39-employee`) against that backend plus physical-device and installed-PWA smoke tests.
5. Only then tag and deploy; this release does not publish automatically.

## Security retained

Geofence and uncertainty validation, 30 s acquisition / 120 s submission freshness windows, approved credentials, WebAuthn user verification, QR/PIN validation, challenge/location binding, invitation expiry, employer authorisation, role checks and tenant isolation are unchanged. Acquisition is bounded, starts only on the attendance page, and stops on every terminal path.
