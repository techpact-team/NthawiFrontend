# Frontend implementation tracker: Phase 44

Branch `release/phase44-frontend-reliability` from `origin/main` `3d6fee8`. Backend candidate: NthawiBackend `e990ea3` (unpublished). Evidence: [FRONTEND-TEST-RESULTS.md](FRONTEND-TEST-RESULTS.md).

Statuses: NOT STARTED · IN PROGRESS · IMPLEMENTED · VERIFIED · FAILED · BLOCKED · NOT APPLICABLE

| Task | Pri | Observed defect / scope | Root cause | Implementation | Tests | Result | Commit | Remaining blocker |
|---|---|---|---|---|---|---|---|---|
| FE-00 Discovery and preservation | P0 | Phase 43/44 package never typechecked or browser-tested; two earlier candidate checkouts | n/a | Patch applied verbatim (all 30 files classified *applicable*, none conflicting); separate candidate checkouts left untouched | `git apply --check` | VERIFIED | e38d999 | none |
| FE-01 Architecture inventory | P1 | n/a | n/a | Recorded in [FRONTEND-RELEASE-READINESS.md](FRONTEND-RELEASE-READINESS.md) § Architecture | none | VERIFIED | this doc | none |
| FE-02 Build reliability | P0 | Patch added lint warnings | Unused eslint-disable directives | Removed | lint/typecheck/build | VERIFIED | 938034a | none |
| FE-03 API errors and mutation state | P0 | Every 409 shown as "Refresh the page to see the latest information" | Backend `main` threw bare `ConflictException` for quota, locked email and invitation state; frontend mapped generic `CONFLICT` to stale-page copy | Specific codes mapped; generic copy reworded; request reference on generic/server failures; unconfirmed creation explains safe retry | live phase44-employee-creation; api-client spec | VERIFIED | b8ebc92 | none |
| FE-04 Employee creation and lifecycle | P0 | Reported creation failure | Most likely the Micro plan (3 employees; pending invitations count) reaching its limit (code-path established; no production request ID available) | Patch's idempotent `clientRequestId` and allowance panel; error copy; live regression | live: duplicate email, lost response after commit (one employee), 3/3 allowance, 4th rejected with real reason; existing lifecycle tests in live-fullstack and contract-v1-ui | VERIFIED (Chromium) | e38d999, b8ebc92, 9578026 | Physical device P14 |
| FE-05 Attendance interfaces | P1 | none new | n/a | `ATTENDANCE_REQUEST_CONFLICT` copy; existing receipt recovery unchanged | live-fullstack (QR, PIN, WebAuthn, check-out, corrections) | VERIFIED (Chromium) | b8ebc92 | Firefox/WebKit geolocation emulation; physical devices |
| FE-06 Offline PWA shell and caching | P0 | Only `offline.html` was available offline | n/a | Patch's restricted employee shell; precache bypasses HTTP cache; documented rules | unit sw test; contract-v1-ui SW and offline-clock tests; live offline journey | VERIFIED (Chromium, WebKit shell) | e38d999, 938034a | Physical install/launch P1–P4 |
| FE-07 Offline storage | P0 | n/a | n/a | Scoped IndexedDB batches + minimal permit; no secrets stored (asserted live) | unit; live permit/caches assertions | VERIFIED | e38d999 | Storage eviction is a platform limit |
| FE-08 Offline sync | P0 | Patch retried every failure forever and could not tell auth from rejection | No failure classification | Persistent retry state, auth pause, permanent rejection with explicit removal, bounded backoff, Web Locks, resume and timer triggers | unit (7); live: restart, auto-sync, lost response, identical retry, single correction, no attendance session, CORRECTION_ALREADY_PENDING never retried | VERIFIED (Chromium) | 938034a, 9578026 | Physical P5–P8 |
| FE-08.8 Account switching | P0 | n/a | n/a | Scope-filtered reads; sign-out purge with warning; permit cleared on sign-in/out/org switch | unit scope tests; live "offline times never cross accounts on a shared device" (A's session ends offline without sign-out → "Sign in to continue" with no drafts → B sees and submits nothing → A signs in and submits under A only) | VERIFIED (Chromium) | e38d999 | Organisation-switch offline case not separately automated |
| FE-09 Installability | P1 | none found | n/a | Manifest unchanged | live manifest/SW checks | IMPLEMENTED | none | Physical install P1–P2 |
| FE-10 Responsiveness | P0 | Patch regressed tables and dialogs; intermittent chart overflow | See FRONTEND-TEST-RESULTS | Restored layouts; chart containment; directory cards | 93 demo tests incl. 320–1440 px route sweeps; 11 responsive tests on Firefox and WebKit | VERIFIED (automated) | 86d9e67 | No screenshot set captured; physical P15 |
| FE-11 Accessibility | P1 | Removal button had no touch sizing | Missing class | 44px target; statuses in text (not colour only); `role=alert`/`status` on outcomes | existing a11y-oriented tests | IMPLEMENTED | a42e71f | No formal WCAG audit performed |
| FE-12 Auth and app state | P1 | none new | n/a | Permit and creation request cleared on session changes | live-fullstack auth and isolation steps | VERIFIED | e38d999 | none |
| FE-13 Contract sync | P0 | Contract behind backend candidate | n/a | Byte-identical copy from `e990ea3`; manifest with SHA-256 | typecheck; hash comparison | VERIFIED | b8ebc92 | Backend commit unpublished |
| FE-14 Playwright | P0 | n/a | n/a | Two new live specs; config registration | 93 demo / 41+1 skip live / 2 admin | VERIFIED (Chromium) | 9578026 | Firefox/WebKit geolocation journeys blocked by emulation |
| FE-15 Business journeys | P0 | n/a | n/a | Journeys 1–5, 8 (partial), 9 via live-fullstack; 6, 7 via phase44-offline-sync; 10 via test:admin | live | VERIFIED (Chromium) | none | J11 cross-tenant offline and J12 slow-network not separately automated |
| FE-16 Security review | P0 | n/a | n/a | See readiness § Security | pnpm audit clean | IMPLEMENTED | none | Recommendation: add a CSP |
| FE-17 Performance | P2 | none measured | n/a | none | none | NOT STARTED | none | No bundle or performance measurement done |
| FE-18a Docker image and container checks | P0 | n/a | n/a | No change to Dockerfile or start script | Local CI-equivalent two-process checks (10/10) | VERIFIED (local) | none | CI run pending |
| FE-18 CI/CD | P0 | Release could pair a stale image with a newer contract | Guard missing | `BACKEND_REF` → `e990ea3`; release guard resolves `sha-<ref>` digest | guard verified against the registry for the current pair | BLOCKED | 894f28a | CI cannot run until backend `e990ea3` is pushed; image digest needed for release |
| FE-19 Physical devices | P0 | n/a | n/a | Checklist | none | BLOCKED | none | No devices available |

## Notes for the backend agent

1. `e990ea3` is not on GitHub. Frontend CI checks out `BACKEND_REF` and fails until it is pushed.
2. `backend/src/modules/workforce/employees.service.ts` in `e990ea3` begins with a UTF-8 BOM (`﻿`). It compiles, but it is inconsistent with the repository's other sources.
3. No `OFFLINE-API-HANDOFF.md` exists. The frontend uses Model B (offline times become `connection_failed` corrections), relying on the existing idempotent `clientRequestId` behaviour of `POST /corrections`.
