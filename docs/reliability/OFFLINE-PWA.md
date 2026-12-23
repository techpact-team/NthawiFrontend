# Offline PWA: architecture and synchronization

Status: implemented and verified in Chromium against backend candidates `e990ea3` and `4d389f9` (see [FRONTEND-TEST-RESULTS.md](FRONTEND-TEST-RESULTS.md)). Physical-device behaviour has not been verified (see [PHYSICAL-DEVICE-TESTS.md](PHYSICAL-DEVICE-TESTS.md)).

This document consolidates the offline PWA architecture, storage design and synchronization behaviour (FE-06, FE-07, FE-08).

## Backend model in use

**Model B: unverified offline correction drafts.** The backend has no secure deferred-attendance-evidence endpoint. Its `OFFLINE-API-HANDOFF.md` (added in backend `4d389f9`, after this design) confirms Model B as the only supported model, and its outcome table matches the classification below. Offline times are therefore submitted through the existing, idempotent `POST /organisations/{org}/corrections` as `type: connection_failed`, with a stable `clientRequestId`. They enter employer review. They are never replayed as live clock-ins, never shown as verified attendance, and the local timestamp is never treated as authoritative.

No endpoint was invented. If the backend later supports Model A, the sync engine's `submit` step is the only place that changes.

## Capability matrix

| Capability | Offline | Notes |
|---|---|---|
| Restricted public shell (`/offline-attendance.html`, `/offline.html`) | Yes, after one online visit with the service worker installed | No private data in either page |
| Connectivity status and offline help | Yes | |
| Save arrival/departure for a **prepared** shift | Yes | Requires an online "Prepare offline attendance" step for the current shift |
| See locally saved, unsent times | Yes | Only for the prepared scope |
| Sign-in, registration, invitation acceptance, password reset | No | |
| Employee administration, schedules, workplaces, billing | No | |
| Reports, dashboards, attendance history | No | Not cached; private |
| Verified clock-in/out (GPS + QR/PIN + device verification) | No | Requires live server verification |
| Device (WebAuthn) registration | No | |
| Submitting saved times | On reconnection | As correction requests for employer review |

## Service worker caching rules (`public/sw.js`, cache `nthawi-public-v11`)

| Resource | Behaviour |
|---|---|
| `/offline.html`, `/offline-attendance.{html,css,mjs}`, `/offline-store.mjs`, icons | Versioned precache, fetched with `cache: 'reload'` so a new worker never stores an older copy. `addAll` is atomic, so an interrupted install leaves the previous worker active. |
| `/api/v1/*` (sessions, auth, attendance, billing, credentials, invitations) | Never intercepted; network only |
| Navigations | Network first, never stored. When the network is unavailable (or 5xx): `/employee/home` and `/employee/clock` get the offline attendance shell, everything else gets `offline.html`. |
| Next.js RSC/flight and `_next` assets | Not intercepted, not cached |
| Other requests | Not intercepted |

On activation, only caches named `nthawi-public-*` other than the current one are deleted. IndexedDB and localStorage drafts are untouched by service-worker updates. The existing update banner refuses to reload while an online attendance receipt is unresolved.

## Storage

| Store | Contents | Scope |
|---|---|---|
| localStorage `nthawi.offline-permit.v1` | userId, organisationId, employeeId, shift date, timezone, start, end, whether an arrival was already verified, preparedAt, expiresAt | One permit per device. Expires at the earlier of 36 h after preparation or 6 h after shift end. Cleared on sign-in, sign-out, organisation switch, and when the session no longer matches. |
| IndexedDB `nthawi-offline-v1` / `review-batches` | One record per shift: stable UUID, scope key, date, captured arrival/departure (`at` ISO time and local `HH:MM`), `sealed`, `attempts`, `nextAttemptAt`, `rejected`, `lastFailure {kind, code, at}` | Keyed by UUID; filtered by `[userId, organisationId, employeeId]` on every read |
| sessionStorage `nthawi.employee-create:*` | Digest of the employee form + creation request UUID | Cleared on sign-in/out and after confirmed creation |

The following are never stored: passwords, session tokens (the session cookie is HttpOnly), workplace PINs, QR tokens, WebAuthn material, employee names or emails, and workplace coordinates. A live test asserts that the permit contains no email, PIN, token or password, and that no `/api/`, `/employee/` or `/workspace/` response enters any cache.

Browser storage is origin-accessible, not encrypted. Offline capture is offered only after an explicit warning to use a private device.

The legacy single localStorage draft (`lib/attendance/drafts.ts`) is still supported and submitted through the existing `Pending` flow. It is not migrated into IndexedDB, so nothing is discarded. Offline sync refuses to run while that legacy draft or an unresolved online receipt exists, which avoids two concurrent corrections for one shift.

## Draft state machine

```text
saved (local) ──seal──▶ sending ──201/200──▶ acknowledged → deleted locally; server state = pending review
   │                      │
   │                      ├─ network/timeout/5xx/429/CONCURRENT_UPDATE ─▶ waiting to retry (backoff 30 s · 2^n, max 30 min)
   │                      ├─ 401 / SESSION_EXPIRED ─▶ waiting for sign-in (no retry consumed)
   │                      └─ 400/403/404, CORRECTION_ALREADY_PENDING, NO_SHIFT_FOR_CORRECTION,
   │                         CORRECTION_REQUEST_CONFLICT, INACTIVE_EMPLOYEE ─▶ not accepted (never retried)
   └─ an arrival-only draft waits until shift end unless the employee sends it early
```

- A local draft never becomes "verified". After submission the server's correction workflow is authoritative (pending, then approved or rejected in History).
- Sealing happens atomically before the first network attempt. Every retry, including from another tab or after a restart, sends the identical body and UUID. The backend returns the existing correction for a repeated `clientRequestId`, so the final duplicate guard is server-side.
- Unknown failures are classified as transient. A draft is never dropped because of an ambiguous failure.
- A rejected draft is removed only by an explicit, employee-confirmed "Remove from this device".

## Synchronization triggers and safeguards

Sync triggers: app launch, the `online` event, return to the foreground (`visibilitychange`), a 60-second timer (which respects backoff) and the manual "Send saved times for review" button. When the offline shell detects `online`, it confirms the API is reachable (`/api/v1/health/ready`) before returning to the app, so `navigator.onLine` alone is never trusted.

Before each run the engine:
- re-reads the session from the server and requires the same user, organisation, slug and employee;
- stops if a local sign-out marker exists or the active scope changed mid-run;
- holds a Web Lock per scope (one tab at a time; server idempotency covers browsers without Web Locks).

Background Sync is deliberately not used: it cannot authenticate the user, and its availability varies by browser. The foreground triggers above cover all browsers.

## Account and organisation isolation

- Every read filters by the full scope key, so another account's drafts are never listed or submitted.
- Sign-out (menu or account page) warns about unsent times, then purges the current user's drafts and permit. If purging fails, the user is told to clear site data.
- Offline sign-out records a local marker and stops session restoration. The HttpOnly cookie may still be valid on the server. The app retries logout on reconnect, when the page reopens and before a new login. It clears the marker after successful revocation or an unauthenticated response. If the app stays closed, revocation waits until it reopens or the session expires.
- Sign-in, sign-out and organisation switching clear the permit. A permit that no longer matches the session's memberships is cleared automatically.
- If the server session cannot be confirmed, the sync engine asks the original employee to sign in again and keeps the drafts.

## Known limitations

- Browser storage can be evicted. A private browsing window may refuse IndexedDB; the UI then says offline storage is unavailable rather than claiming a save.
- A revocation that happens while the device is offline cannot be seen until reconnection. The submission is then rejected (auth or permanent) and is shown truthfully.
- iOS Safari evicts script-writable storage after about 7 days without use, and its installed PWAs have separate storage from Safari tabs.
- Offline GPS, QR and PIN are not used, because the server cannot verify them later.
