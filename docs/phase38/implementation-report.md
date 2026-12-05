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

| Check | Result |
|---|---|
| `pnpm typecheck` | Passed |
| `pnpm lint` | Passed with one Next.js `<img>` performance warning for the generated QR image |
| `pnpm build` | Passed in live mode |
| `pnpm test` | 72 test cases reported as passing; the Windows Playwright runner did not return its final summary after the test run |
| Phase 38 device onboarding and contract tests | 15 passed |
| Contract v1 UI tests | 9 passed, 1 pre-existing obsolete admin-flow test skipped |
| Dedicated admin tests | 1 passed |

The Docker engine was not available to this workspace. The local backend checkout is on a different commit (`084eb9c`), and its contract hashes do not match this release pin, so it was not substituted for the verified backend. The release workflow runs the complete backend-backed suite against the pinned `c90d7ad` commit when this branch is pushed.

## Remaining release evidence

- Physical Android and iOS verification was not performed because no physical devices were connected.
- No release tag was created and no production deployment was started.
- Record the final frontend commit SHA and the pinned-backend CI result after branch publication.
