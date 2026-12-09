# Phase 38 Frontend Release Report

## Release preparation

- Frontend version: `0.2.1`
- Branch: `release/phase38-frontend`
- Production source base: frontend `v0.2.0`, commit `81a2eba`
- Backend contract: `techpact-team/NthawiBackend` at `c90d7ad7259fcdf27726cb803f3a832a5beba684`
- Contract OpenAPI SHA-256: `ad6ea1258ddcacbc313e9a2179fc5750e36fd926a1505b609fa4a105b08c49d7`
- Contract TypeScript SHA-256: `8720b3a99972b5f02e6c765c0ace224338bf53718bf0fb4de2e8228da7e0966e`

The OpenAPI and generated TypeScript files match the verified backend commit. Frontend CI pins that exact commit and compares both contract files against the backend checkout. The release branch is not tagged or deployed to production.

## Implemented

- Added employer-issued, one-time attendance registration codes and QR codes to Add Employee, employee details, and Attendance Security. The code is issued only after an in-person identity confirmation; no IMEI, serial number, or client-generated Device ID is used.
- Added employee device setup, pending approval, approved readiness, replacement requests, and backend-sourced Device ID display. The UI displays the returned credential `id`; it does not generate or persist the identifier. Existing approved credentials remain usable without re-registration.
- Bound WebAuthn attendance verification to the exact QR/PIN, action, request ID, and fresh location. Existing GPS, policy, correction, receipt-recovery, and offline handling remain in place.
- Added compact dashboard and clock readiness states, employer registration/review/revoke actions, and responsive status and code layouts.
- Replaced the visible auth-page Home text link with an accessible, keyboard-focusable house icon and desktop tooltip. The current sign-in and sign-up source contains no separate Previous navigation control.
- Added Phase 38 onboarding, lifecycle, responsive layout, and contract regression coverage. Updated the generated contract provenance and backend CI pin.

## Automated verification

The [failed frontend run](https://github.com/techpact-team/NthawiFrontend/actions/runs/47541357917) at `c5789ab` reported 71/72 regressions and retained no Playwright artifacts. A local reproduction on that revision showed the out-of-boundary rejection, PIN check-in and PIN checkout all succeeded. The screenshot and `error-context.md` showed Profile on a second navigation row at 360 px; the trace showed the Next.js development indicator intercepting its click. The fixture uses the in-memory demo adapter: there was no attendance API request waiting on the network.

The employee navigation now keeps all five tabs in one row. The regression checks the completed-shift link and waits for the content of each destination, including the Sign out button on Profile. The live journey follows backend onboarding, completes employer approval before testing the boundary, and uses the application's proxy revision for assertion requests.

| Check | Result |
|---|---|
| Targeted employee PIN regression | 3 consecutive passes, 1 worker, 0 retries; original 120 s timeout |
| `pnpm typecheck` | Passed |
| `pnpm lint` | Passed with one Next.js `<img>` performance warning for the generated QR image |
| `pnpm build` | Passed in live mode |
| `pnpm test` | 72 passed |
| `pnpm test:live` | 25 passed, 1 pre-existing obsolete admin-flow test skipped |
| Dedicated admin tests | 1 passed |
| Backend OpenAPI contract checks | 6 passed; frontend OpenAPI and TypeScript hashes match the backend pin |
| Backend attendance, payload binding, workplace location and device lifecycle checks | 23 passed across 5 suites |

The live run used the production frontend, backend source `c90d7ad`, and an isolated PostGIS database and Mailpit. Under `required_non_backup`, the same approved Chromium CTAP2 authenticator signed an outside-boundary PIN attempt (rejected), an in-boundary QR check-in and an in-boundary PIN checkout. Losing the checkout response recovered the receipt by its original request ID, with exactly one database attempt. Pending and revoked devices were denied, and approving a supervised replacement revoked the old credential.

## Remaining release evidence

- Physical Android and iOS verification was not performed because no physical devices were connected.
- No release tag was created and no production deployment was started.
- Record the final frontend commit SHA and the pinned-backend CI result after branch publication.
