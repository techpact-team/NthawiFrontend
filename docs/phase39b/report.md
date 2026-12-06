# Phase 39B — Frontend refinement and backend integration

**Frontend branch:** `release/phase39-frontend`  
**Frontend baseline:** `v0.2.2` → `8cba11d6979882f9c8635db84a8f0bf539b07d13`. The local and published annotated tags and the published Phase 38 branch resolve to the same commit.  
**Backend contract:** Phase 39A implementation `28922e714ea586a9647715fc11b32d144fce41a0` in `techpact-team/NthawiBackend`. The [contract sources and hashes](../contracts/v1/source-release.txt) match that commit byte for byte. The backend handover is `backend/docs/phase39a-report.md` on `release/phase39-backend`.

## Findings and corrections

| Reported issue | Confirmed finding and correction |
|---|---|
| “Start with Nthawi” on the public landing page | The exact phrase was absent from the tagged source and rendered landing page. No replacement copy or spacing adjustment was necessary. The test asserts its absence and follows the existing trial CTA to registration. Sign-in and the icon-only authentication navigation remain covered by the regression tests. |
| Owner attendance summary repeated the chart and table | The shared `Trend` component rendered the `Arrival mix` paragraph in both the live and preview branches, including when the compact view hid the chart. Both branches now share the chart markup; the redundant paragraph and its margin are gone. The period filter, chart, table, metrics and exports still use the original data. |
| Workspace Settings were verbose | The policy form was followed by implementation detail, and Registration management repeated instructions shown in its action dialog. Registration management now has one sentence. The strict non-backup warning, in-person identity confirmation, one-time code handling, validation and review controls remain. |
| Approved Home showed identifiers and a registration prompt | Home reused the clock’s `AttendanceReadiness` block, which printed a credential ID and included long setup guidance. Home now shows a short approval confirmation, a pending message, or a state-specific setup action. Device management displays the backend `NTW-` reference; review still uses the internal credential UUID. |
| “Your shift” could show a dash or the wrong hours | The old Home display used a recorded/planned shift snapshot followed by the schedule’s first weekly time pair as fallback. The prior API did not expose dated roster hours or a first-class rest day. Home now uses Phase 39A’s organisation-local date and `scheduleDay`; the weekly view uses `workingDays`. Rest days and no assignment are distinct, API failures have an explicit retry, and actual clock times stay separate. An ongoing overnight checkout uses the eligible open session’s original scheduled hours. Owner schedule edits preserve existing differing weekday overrides. |
| Bottom navigation wrapped “Attendance device” | The two-word label used the same fixed one-fifth width as every other destination. `Device` retains the original route and icon; each link has a minimum 44px height and single-line label styling. |
| Device page hierarchy and registration feedback | The setup page showed the form before the credential read completed, repeated onboarding instructions and relied on raw errors. It now waits for status, checks the server’s enrolment state, separates supporting copy and primary actions, and gives tailored guidance for missing employer authorisation, unsupported browsers, invalid or expired codes, recent sign-in, rejected verification and unavailable endpoints. In-flight form submission is guarded, and navigation aborts the browser ceremony. Successful registration refreshes device and account readiness; pending approval and replacement are distinct. |
| “Register Device” reported unresponsive | The tagged frontend contains an “Open device setup” link. A Chromium trace at the tag navigated to `/employee/device-setup` with no console exceptions. The link itself sends no registration write; the old destination also waited for unrelated attendance history before rendering setup. The old frontend pinned backend `v0.2.0`, which supports the ceremony routes but rejects employer code issuance for an employee who has not activated. Phase 39A also corrects stale abandoned ceremonies being counted as live invitations. The revised Home action reaches setup without depending on attendance history; it shows the employer step or opens code entry as appropriate. The affected production request and running image digest were unavailable, so the exact production failure could not be attributed to a specific click, route, cache or backend response. |

## Backend and security dependencies

- The existing same-origin proxy and authenticated cookie session forward roster, readiness, code, options, registration and review requests. No new routes or credentials were invented. Employee registration requires a recent session, an employer-issued single-use code and WebAuthn user verification. Employer review and revocation remain backend-enforced. An approved device remains usable during replacement only if the backend says it meets policy.
- The frontend consumes `date`, `scheduleDay`, `workingDays`, `records`, `openSession`, `attendanceRegistrationState`, `attendanceReady`, `approvedAttendanceDeviceId`, the invitation preview setup hint, and the registration response’s `attendanceDeviceId`. Legacy uniform hours and Phase 38 credential responses are supported during rollout; the full weekday and readiness experience requires Phase 39A.
- GPS, geofence, QR/PIN, challenge binding and the receipt/retry protocol are unchanged. The service worker caches only public fallback assets. It does not persist the employee page, Next.js route responses or attendance API responses.
- The backend commit was available locally. It must be made reachable in the backend GitHub repository before the frontend CI checkout pinned to it can succeed. Phase 39A has no new database migration; upgrades from backend `v0.2.0` must apply the existing `202612050001_attendance_device_reference` migration.

## Screenshots

Screenshots use non-production test records. The attendance view is a section crop; the other images show the relevant viewport.

| View | Phase 38 | Phase 39B |
|---|---|---|
| Landing, 390px | [Before](screenshots/before/landing.png) | [After](screenshots/after/landing.png) |
| Owner attendance, 1440px | [Before](screenshots/before/attendance.png) | [After](screenshots/after/attendance.png) |
| Workspace Settings, 1440px | [Before](screenshots/before/settings.png) | [After](screenshots/after/settings.png) |
| Employee Home, approved, 390px | [Before](screenshots/before/employee-approved.png) | [After](screenshots/after/employee-approved.png) |
| Employee Home, awaiting registration, 390px | [Before](screenshots/before/employee-unregistered.png) | [After](screenshots/after/employee-unregistered.png) |
| Employee Device, 390px | [Before](screenshots/before/device.png) | [After](screenshots/after/device.png) |

## Verification

| Check | Result |
|---|---|
| ESLint | Passed; the pre-existing Next.js warning for the generated registration QR `<img>` remains. |
| Type checking and production build | Passed. |
| Default Playwright regression | 72 passed, matching the Phase 38 baseline. |
| Phase 38 device onboarding | The live configuration discovers all 12 tests separately from the default 72; all 12 passed against the real backend. |
| Phase 39 employee tests | 9 passed against the live frontend and backend: roster source, rest day, overnight and no assignment, API failure, registration states, navigation geometry and keyboard behaviour, three registration error paths, and a rejected WebAuthn ceremony. |
| Live full-stack journey | Owner registration and onboarding, weekday override preservation, employer review, device replacement/revocation, QR/PIN/GPS attendance with signed assertions, receipt recovery, correction and PWA service-worker checks passed against backend `28922e7`. |
| Dedicated admin application | 1 passed. |
| Phase 39A backend contract verification | 6 passed from a detached checkout of the implementation commit; both vendored contract blobs matched exactly. |

Responsive checks cover 320, 360, 390, 414, 768, 1024 and 1440 CSS pixels. The employee navigation test checks all five labels and controls: no wrapping or overflow, 17×17px icons, equal alignment, at least 44×44px touch targets, visible keyboard focus and the Device active state. Additional smoke checks on Firefox and WebKit at 320px found the same landing layout and shift/navigation behaviour. Landing and device surfaces use the existing light appearance. Physical GPS/camera hardware, browser permission prompts and the affected installed production PWA are outside automated coverage; the service worker and WebAuthn conditions were verified in the live browser suite.

The only skipped test is the obsolete main-origin platform sign-in case already present at the Phase 38 baseline; the dedicated administrator application test covers that flow. No new test was skipped and no assertion was weakened.

## Files changed

- UI: `app/nthawi.css`, `components/account.tsx`, `components/attendance-security.tsx`, `components/device-registration.tsx`, `components/employee.tsx`, `components/trend.tsx`, `components/workforce-forms.tsx`, `components/workforce.tsx`.
- API and domain: `lib/api/errors.ts`, `lib/api/hooks.ts`, `lib/api/services/attendance.ts`, `lib/api/services/auth.ts`, `lib/api/services/workforce.ts`, `lib/attendance/security.ts`, `lib/domain/types.ts`, `lib/navigation.ts`, `lib/time.ts`.
- Contract and CI: `.github/workflows/frontend-container.yml`, `docs/contracts/v1/api-types.ts`, `docs/contracts/v1/openapi.v1.json`, `docs/contracts/v1/source-release.txt`, `docs/contracts/v1/frontend-integration.md`.
- Verification: `playwright.config.ts`, `playwright.live.config.ts`, `tests/live-fullstack.spec.ts`, `tests/phase38-contract-guard.spec.ts`, `tests/phase38-device-onboarding.spec.ts`, `tests/phase39-employee.spec.ts`, `tests/release-evidence.ts`, `tests/workflows.spec.ts`; this report and the linked screenshots.

## Recommended release sequence

1. Confirm the running production backend and frontend image digests and record the migration history. Back up the database and verify restore. Record the affected employee’s authorised readiness and registration request status/request ID if the original incident still needs confirmation.
2. Make the reviewed Phase 39A implementation commit available to CI and release that backend first through the approved, migration-first process. Verify the actual roster, issuance, redemption, approval and replacement endpoints through the public proxy as well as health checks.
3. Confirm the frontend release candidate’s committed tree contains the UI, contract, CI pin and tests; verify its diff against `v0.2.2` before creating any version tag. Run CI against the pinned backend, then release the reviewed frontend image by digest after approval.
4. On the target mobile browsers and an installed PWA, smoke-test the updated Home, sign-in, device onboarding and approved QR/PIN attendance. Check that the current service worker is active or apply the existing update prompt. Keep the previously reviewed compatible digests available for rollback.
