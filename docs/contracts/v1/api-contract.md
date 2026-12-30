# Nthawi API v1 Contract

This document describes the running NestJS API. The machine-readable source is [openapi.v1.json](./openapi.v1.json); its request and response models are generated from the application’s Swagger metadata. The production API prefix is `/api/v1`.

## Connection and session

Use a same-origin frontend proxy for `/api/v1`, or connect directly from an origin configured as `APP_ORIGIN`. The API allows credentialed CORS only from that exact origin. The browser must send `credentials: 'include'` on requests.

Successful `POST /api/v1/auth/login` sets an opaque `ws_session` cookie. The cookie is `HttpOnly`, scoped to `/api/v1`, initially expires after 12 hours, uses `SameSite=Strict`, and is `Secure` in production. Do not read or persist its value in frontend code. Send the cookie automatically with `credentials: 'include'`.

Ordinary sessions can renew on foreground user activity. The new expiry is the earlier of 12 hours from renewal or 24 hours from sign-in. Renewal retains the original authentication time for recent-login checks. Expired or revoked sessions require a new login. Platform sessions keep their separate 12-hour expiry and TOTP requirement.

Remove the activation, invitation or password reset token from the address bar once read and keep it in page memory only. After offline sign-out, block local session restoration and complete server logout on reconnection or before another login.

Every `POST`, `PUT`, `PATCH`, and `DELETE` request must include `X-Nthawi-Request: 1`. The server still accepts `X-WorkSure-Request: 1` as a legacy alias. A write also needs the browser `Origin` to match `APP_ORIGIN`; a failed origin/header check returns HTTP 403. JSON request bodies are limited to 32 KB. Responses include `X-Request-Id` and `Cache-Control: no-store`.

Protected operations require a current `ws_session`. Organisation routes accept either an organisation UUID or slug in `{org}`. The server checks the user’s active membership, the organisation’s active state, and row-level tenant scope for every request. Do not derive tenant access from a frontend role value or send organisation IDs in request bodies.

### Roles and platform access

- **Owner:** manages organisation settings, workplaces, employees, schedules, subscription, payments and exports; can review corrections and view audit records.
- **Supervisor:** reads attendance, employees, workplaces, schedules and correction queues within assigned workplaces; can review corrections in that scope, except their own requests.
- **Employee:** sees their own employee profile, clock context, attendance, attempt receipts and corrections. They can submit attendance attempts and correction requests.
- **Platform administrator:** platform routes require an active administrator account and a session created with a valid six-digit TOTP `otp` at login. OTP counters cannot be replayed. The database limits the administrator to its live organisation directory; platform role names sent by a client do not grant access.

All roles above are enforced by the API. A 403 can mean insufficient role, missing active tenant membership, out-of-scope workplace, failed origin/header validation, or missing platform administrator access.

Correction history displays actor names. Correction notifications carry a scoped request link so that reviewers can open the relevant comparison. A link grants no extra access.

## Requests and date rules

Request schemas, required fields, optional fields, enums, nested attempt credential/location objects, validation bounds and examples are defined in OpenAPI. The global validation pipe rejects unknown body properties and transforms validated DTOs.

Attendance and report range endpoints require `from` and `to` as valid `YYYY-MM-DD` local work dates. Both ends are inclusive; `to` must not precede `from`; the difference may not exceed 366 days. The organisation timezone defines work dates. Supported optional filters are `workplaceId` and `employeeId` (UUIDs). Employees are always restricted to themselves, and supervisors remain restricted to assigned workplaces even if they supply a filter.

Schedule `days` use Sunday `0` through Saturday `6`; each day may appear once. Times use 24-hour local `HH:mm`. `endTime` at or before `startTime` denotes an overnight schedule. Break duration must be less than the scheduled shift duration. `flexible` is optional but can only be `false`. `POST /schedules` and `PUT /schedules/{id}` within the organisation accept optional `dayOverrides: [{dayOfWeek,startTime,endTime,breakMinutes}]`. Each override must name a distinct weekday in `days`; the top-level hours and break apply to all other selected weekdays. `PUT` replaces the full weekly schedule, including overrides. Responses provide `workingDays` (including `endsNextDay`) in weekday order. The top-level times and break remain a legacy weekly summary.

Attendance attempt credentials are conditional: `method: "QR"` requires a 43-character URL-safe `token` and forbids PIN fields; `method: "PIN"` requires a 5-digit `pin` and `workplaceId` and forbids `token`. `location` requires latitude, longitude, accuracy from 0 to 10,000 metres, and an ISO date-time `capturedAt` with an explicit timezone offset. `clientRequestId` is a UUID and is the attendance attempt retry key.

## Routes

All routes below are relative to `/api/v1`. Except for public routes noted below, they require the session cookie. Every write route requires the write header described above. Per-operation HTTP statuses, response media types and error models are in OpenAPI.

### Health and authentication

| Method and path | Access | Success |
|---|---|---|
| `GET /health/live` | Public | `200` JSON liveness status |
| `GET /health/ready` | Public | `200` JSON readiness status; `503` if a dependency is unavailable |
| `POST /auth/register` | Public | `202`, no body; sends activation mail when applicable |
| `POST /auth/login` | Public | `200` user, platform flag and memberships; sets `ws_session` |
| `GET /auth/me` | Session | `200` current user and memberships |
| `PATCH /auth/me` | Session | `200` safe user profile |
| `POST /auth/renew` | Ordinary session | `204` with updated cookie if extended |
| `POST /auth/logout` | Session | `204`; revokes this session and clears the cookie |
| `POST /auth/deactivate` | Session | `204`; verifies password, deactivates the account and revokes sessions |
| `POST /auth/forgot-password` | Public | `202`, with no account-existence disclosure |
| `POST /auth/reset-password` | Public | `204`; consumes reset token, changes password and revokes sessions |
| `POST /auth/verify-email` | Public | `204`; consumes activation token and activates account |
| `POST /auth/invitation` | Public | `200` invitation preview with `expiresAt`, `validityHours: 48` and `status: "pending"`; preview never consumes the token |
| `POST /auth/accept-invitation` | Public | `204`; atomically consumes an unexpired invitation and links the membership |

Employee invitations (emailed `M` and owner-shared `S`) use one 48-hour validity measured by the database clock. Preview returns `INVITATION_EXPIRED`, `INVITATION_REVOKED` or `INVITATION_ALREADY_USED` where applicable; it never consumes or rotates the token. Generating a shareable activation link preserves existing valid invitations, while explicit resend, email/role change, deactivation or successful acceptance revokes previous outstanding invitations. Acceptance consumes the presented token atomically under the employee row lock. Email-verification and password-reset tokens use `auth_tokens` with a 30-minute validity, and attendance device registration codes expire after five minutes; none of these is interchangeable with an invitation token.

Registration and recovery endpoints are rate-limited. Activation and password reset tokens are single-use and expire. Authentication errors do not disclose whether an email address exists.

### Organisations, setup and plans

| Method and path | Access | Success |
|---|---|---|
| `GET /organisations` | Session | `200` active memberships |
| `POST /organisations` | Session | `201` created organisation |
| `GET /organisations/{org}` | Member | `200` organisation/setup detail |
| `PATCH /organisations/{org}` | Owner | `200` updated organisation/setup detail |
| `GET /organisations/{org}/onboarding` | Member | `200` same setup detail as the organisation GET |
| `PATCH /organisations/{org}/onboarding` | Owner | `200` updated setup detail; completing setup conflicts until required setup records exist |
| `GET /organisations/{org}/audit-logs` | Owner | `200` latest 100 events, newest first |
| `GET /plans` | Public | `200` active plan catalogue |

Onboarding steps are `organisation`, `workplace`, `hours`, `employees`, `qr`, and `done`. `country`, organisation-wide GPS accuracy and notification preference fields return `null` because they are not stored. `pinLength: 5` and `allowPinEntry: true` describe fixed API capabilities, not per-organisation settings. The `monthlyPrice` field returned by `GET /plans` and payment `amount` are expressed in whole MWK: the configured `priceMinor`/`amountMinor` values are divided by 100 before being returned. Current plan rows use the schema’s default MWK currency. These responses do not include a currency-code field.

### Workplaces, employees and schedules

| Method and path | Access | Success |
|---|---|---|
| `GET /organisations/{org}/workplaces` | Member, workplace scoped | `200` workplace array |
| `POST /organisations/{org}/workplaces` | Owner | `201` workplace with newly issued QR/PIN credentials |
| `GET /organisations/{org}/workplaces/{id}` | Member, workplace scoped | `200` workplace detail |
| `PUT /organisations/{org}/workplaces/{id}` | Owner | `200` updated workplace |
| `DELETE /organisations/{org}/workplaces/{id}` | Owner | `204` removes the site from active use, ends assignments, and preserves history. An open clock-in blocks deletion with `409 WORKPLACE_IN_USE` |
| `POST /organisations/{org}/workplaces/{id}/reveal-pin` | Owner | `200` returns `pin` and `updatedAt` after password confirmation. Rate limited and audited |
| `POST /organisations/{org}/workplaces/{id}/credentials/{kind}` | Owner | `201` updated workplace and rotated credentials; `{kind}` is `qr`, `pin`, or `both` |
| `GET /organisations/{org}/employees` | Member, employee/workplace scoped | `200` employee array |
| `POST /organisations/{org}/employees` | Owner | `201` created employee |
| `GET /organisations/{org}/employees/{id}` | Member, employee/workplace scoped | `200` employee detail |
| `PUT /organisations/{org}/employees/{id}` | Owner | `200` updated profile and assignments |
| `PATCH /organisations/{org}/employees/{id}/status` | Owner | `200` updated employee status |
| `GET /organisations/{org}/employees/{id}/invitation` | Owner | `200` `InvitationStatusResponse`: state, database-clock expiry, last sending attempt, provider acceptance, sanitised failure reason and `resendPermitted` |
| `POST /organisations/{org}/employees/{id}/invitation` | Owner | `204`; replaces any pending invitation and enqueues one professional HTML/plain-text email |
| `POST /organisations/{org}/employees/{id}/activation-link` | Owner | `201` shareable, 48-hour activation link (preserves existing valid invitations; no email is sent) |
| `GET /organisations/{org}/schedules` | Member, role scoped | `200` schedule array |
| `POST /organisations/{org}/schedules` | Owner | `201` created schedule |
| `PUT /organisations/{org}/schedules/{id}` | Owner | `200` updated schedule |
| `DELETE /organisations/{org}/schedules/{id}` | Owner | `200`, empty response; archives schedule only when it has no current/future assignment |

Only owners receive QR tokens in ordinary workplace reads. The five-digit PIN is returned when credentials are issued or rotated and omitted from ordinary reads. Treat both values as credentials; never log them or place them in analytics. Employees and supervisors cannot retrieve workplace credentials.

Workplace QR codes and PINs have no time limit. Signing out or changing the schedule leaves them intact. Explicit rotation replaces the selected credential. Deleting the workplace or deactivating its last active owner revokes both. Keep the server encryption key stable across deployments. Newly issued PINs retain a verification hash and an encrypted copy for owner recovery. Legacy hash-only PINs still work, but reveal returns `pin: null`. Rotate only the PIN if it is forgotten.

**Location confirmation.** `POST /organisations/{org}/workplaces` and `PUT /organisations/{org}/workplaces/{id}` are the owner confirmation operations. `locationSource` is now required on creation and when changing coordinates, `radiusMeters` (integer 1–1000) or `maxAccuracyMetres` (integer 1–500). The two limits default to 50 on creation; omitted limits on update retain their saved values. Coordinates must be finite JSON numbers in degrees (latitude −90…90, longitude −180…180). `(0, 0)` is reserved as an unset workplace and cannot be confirmed; either axis alone may be zero.

| `locationSource` | Other confirmation inputs |
|---|---|
| `MANUAL_MAP` | Owner explicitly selected the point. Omit `locationCapturedAt`; omit `locationAccuracyMetres` or send `null`. No GPS accuracy is inferred. |
| `DEVICE_GEOLOCATION` | Send `locationAccuracyMetres` (finite, 0 through the effective `maxAccuracyMetres`) and `locationCapturedAt` (the device reading’s zoned timestamp). The reading must be at most 120 s old and at most 30 s ahead when confirmed. |

Supplying the source on a `PUT` reconfirms the location. On an ordinary settings edit, send the existing coordinates and omit all confirmation inputs. Workplace reads return the source, nullable capture time and accuracy, server-set `locationConfirmedAt` and owner-visible `locationConfirmedBy` (confirming user UUID; null for other members). Employee clock-in context returns the coordinates and boundary; the confirming user remains owner-only. Do not send the last two fields in a request. Invalid input returns `400 INVALID_INPUT`; a failed change leaves the previous location in force. `workplace.location_confirmed` audit entries identify the organisation, actor, workplace and time without storing coordinates or credentials.

**Migration:** apply `202612020002_workplace_location_confirmation` with the existing migration login before running the new API. Coordinate the writer/client cutover: old writers do not maintain the new confirmation metadata. Existing rows have null metadata; the migration neither infers a source/administrator nor rewrites attendance. Existing non-placeholder locations remain usable. A legacy `(0, 0)` must be replaced and confirmed before it can verify attendance. Receipts, original policy versions, measured distances and attendance events remain historical snapshots.

**Backward compatibility and rollout:** older workplace clients that omit `locationSource` when creating a workplace or changing coordinates, radius or `maxAccuracyMetres` receive `400 INVALID_INPUT`. The server never guesses a source. A settings-only `PUT` remains valid when it sends the existing coordinates and unchanged limits without confirmation fields. The previous valid attendance-attempt body remains accepted; its original zoned `capturedAt` is checked against server receipt time. Apply the additive migrations, then roll out the backend and updated workplace writers in the same release window. Older clients can continue reading and submitting unchanged attendance payloads, but gate owner workplace writes on the updated client version so failed writes are not surprising.

### Attendance, attempts and corrections

| Method and path | Access | Success |
|---|---|---|
| `POST /organisations/{org}/attendance/attempts` | Active employee | `201` accepted or rejected attempt receipt |
| `GET /organisations/{org}/attendance/attempts/by-request/{id}` | Active employee | `200` receipt by client request UUID |
| `GET /organisations/{org}/attendance/attempts/{id}` | Active employee | `200` receipt by attempt UUID |
| `GET /organisations/{org}/attendance/me/today` | Active employee | `200` employee/readiness, workplace, assigned schedule, organisation-local roster day, and attendance context |
| `GET /organisations/{org}/attendance/me/history` | Active employee | `200` attendance records; requires range query |
| `GET /organisations/{org}/attendance` | Member, role scoped | `200` attendance records; requires range query |
| `GET /organisations/{org}/attendance/live` | Member, role scoped | `200` same record collection as `/attendance` |
| `GET /organisations/{org}/attendance/records` | Member, role scoped | `200` same record collection as `/attendance` |
| `GET /organisations/{org}/timesheets` | Member, role scoped | `200` same record collection as `/attendance` |
| `GET /organisations/{org}/attendance-attempts` | Member, role scoped | `200` non-accepted attempts only; requires range query |
| `GET /organisations/{org}/corrections` | Member, role scoped | `200` correction array with original values and review history |
| `GET /organisations/{org}/corrections/me` | Active employee | `200` the employee’s own correction requests |
| `POST /organisations/{org}/corrections` | Active employee | `201` pending correction request |
| `POST /organisations/{org}/corrections/{id}/review` | Owner or scoped supervisor | `201` updated request and history |

### Personal attendance credentials

New organisations start with `required`. Upgrading does not change an existing organisation's policy or revoke an approved key. An owner of an `optional` organisation can enrol employees while workplace attendance continues, check the approval directory against the employee roster, then explicitly enable `required` or `required_non_backup`. Review backup eligibility before enabling strict mode. Policy creation, enforcement and relaxation are audited. Coordinate the frontend cutover with the API: Phase 36 clients cannot start the new ceremonies. In-flight unbound challenges must be reacquired. Historical pending keys cannot be approved without a new supervised enrolment.

| Method and path | Access | Success |
|---|---|---|
| `PUT /organisations/{org}/attendance/security/policy` | Owner | Send `attendanceSecurity` and optionally `registrationMode`. Omitting the latter preserves its value. Returns both settings. |
| `POST /organisations/{org}/attendance/security/registration/automatic` | Eligible invited employee with recent login | No body. Returns single-use WebAuthn creation options with HTTP 201. |
| `POST /organisations/{org}/attendance/security/check-in/start` | Active employee | Send `{action:"CHECK_IN",clientRequestId,credential}`. Returns HTTP 201 with server `startedAt`. |
| `GET /organisations/{org}/attendance/security/me` | Active employee | `200` own credential status only |
| `GET /organisations/{org}/attendance/security/policy` | Active member | `200 {attendanceSecurity,registrationMode}` |
| `PUT /organisations/{org}/attendance/security/managers/{id}` | Owner | Set `{manageAttendanceCredentials: boolean}` for an active supervisor **membership**; `200` echoes the saved grant. Restricted to currently assigned workplaces. |
| `GET /organisations/{org}/attendance/security/credentials` | Owner or delegated supervisor | `200` scoped credential directory; select `status === "pending"` for the review queue |
| `POST /organisations/{org}/attendance/security/employees/{id}/registration-code` | Independent owner or delegated supervisor | `{identityVerified:true, replaceExisting?:boolean}` after in-person verification of an invited or active employee; `201 {registrationCode,expiresAt}`. `id` is an employee UUID. |
| `DELETE /organisations/{org}/attendance/security/employees/{id}/registration-code` | Same as issuance | `204` cancels the code, outstanding enrolment challenge and pending registration |
| `POST /organisations/{org}/attendance/security/replacement-requests` | Active employee with approved or revoked key | No body; `204`. Records request, notifies owner and sets `EmployeeResponse.replacementRequestedAt`. |
| `POST /organisations/{org}/attendance/security/registration/options` | Active employee, recent login | `{registrationCode}`; `201` WebAuthn creation options with platform hint |
| `POST /organisations/{org}/attendance/security/registration` | Active employee, recent login | Base64url `{id,clientDataJSON,attestationObject}` with `id` from WebAuthn `rawId`; `201` verified credential in `pending` status |
| `POST /organisations/{org}/attendance/security/credentials/{id}/review` | Independent owner or delegated supervisor | `{decision:"approve"|"reject"|"revoke"}`; for revoke include `reason`: `lost`, `damaged`, `compromised` or `employer_decision`. `201` updated status. |
| `POST /organisations/{org}/attendance/security/assertion/options` | Active employee | `201` WebAuthn request options for the specified workplace attendance payload |
| `GET /organisations/{org}/attendance/security/indicators` | Owner | `200` seven-day review indicators, not misconduct findings |

The migration preserves supervised registration for existing organisations. New organisations start with `registrationMode: "automatic"`. An owner can change this separately from attendance verification. Use `automaticAvailable` from the employee's device status or the `deviceRegistration` object on the daily context to choose the flow. A verified, invited employee can request a first device without a code. An active supervised code, a pending request or a previous approved or revoked device prevents automatic enrollment. Replacement still requires supervision.

After WebAuthn verification the owner receives an email with a link to the signed-in review page. Opening the link leaves the request pending. An independent reviewer must confirm the employee's identity and explicitly approve or reject. Approval rechecks the current policy. The employee receives an in-app notification of the decision.

Registration options require an ordinary session created within the preceding five minutes. The challenge expires after 90 seconds and is single-use. A verified registration creates a pending credential; only a separate employer approval makes it usable. Approving a replacement revokes the prior approved credential atomically. Rejection and revocation remain visible in the employee’s status history. Recovery requires a newly enrolled credential and employer approval. If the employee cannot use WebAuthn, submit a `credential_exception` correction with a reason and proposed local times; an owner or scoped supervisor must review it and include a note. That reviewed correction is recorded as a correction event, not silently accepted as a verified clock attempt.

An employer may display the returned 22-character code as text or a QR encoding **only the code**. Do not put it in a URL or persist it. The API stores a SHA-256 digest of 128 random bits, scoped to one employee, organisation and issuing membership. Redeem within five minutes as the activated employee, never the issuer. Redemption and issuing the 90-second challenge are atomic. Competing redemptions have one winner. Issuing another code cancels previous codes, ceremonies and pending registrations. The enrolment limit is 12 submissions per account per 15 minutes across sessions. Completing verification requires a still-recent login. If there is an approved or previously revoked key, the employer must explicitly set `replaceExisting:true` or act on the employee's request (six employee requests per account per 15 minutes). A request never enables attendance. Approval clears the outstanding request and marks a previously approved key `revoked` with reason `replaced` in the same transaction.

Assertion options take the **entire unsigned attempt**: `action` (`CHECK_IN` or `CHECK_OUT`), a client-generated UUID `clientRequestId`, `credential` (QR token or workplace UUID and PIN) and `location` (latitude, longitude, accuracy in metres, capture timestamp). Workplace proof and capture freshness are checked before challenge issuance. Add the assertion to this exact object for `POST /organisations/{org}/attendance/attempts`. The 90-second random challenge binds the organisation, employee, ordinary session, action, request ID, resolved workplace and keyed digest of the unsigned payload. One challenge per employee and action is outstanding; obtaining a newer one supersedes it. Verification checks the signature, expected RP ID (`APP_ORIGIN` host), exact `APP_ORIGIN`, user verification, ownership, approval, expiry, single use, verified backup flags and signature counter where supported. Assignment, QR/PIN validity, GPS freshness, accuracy, geofence, employment and schedule are independently rechecked at submission.

Credential status objects add nullable `approvedAt`, `approvedBy` (membership UUID), `lastVerifiedAt`, `revokedAt` and `revocationReason`; historical values without evidence stay null. `createdAt` is the registration time; `id` is the review record UUID, not the authenticator's raw ID. The membership response exposes `manageAttendanceCredentials`. Demotion and deactivation withdraw delegation. All code, review and policy writes use the existing write header and origin checks.

Phase 38 adds `organisationId` and `attendanceDeviceId` to credential status. The latter is a database-generated, globally unique `NTW-` plus uppercase UUIDv4, stable through approval, rejection, revocation and replacement. The migration backfills each existing credential without changing its evidence or policy. Employee profiles and `/attendance/me/today.employee` expose `attendanceRegistrationState`, `attendanceReady` and nullable `approvedAttendanceDeviceId`. See [frontend onboarding, state values and clock actions](frontend-integration.md#personal-attendance-credentials). A copied Device ID, a password or an activation link cannot replace the signed assertion on enforced attendance.

**HTTP error codes:** `INVALID_REGISTRATION_CODE` covers expired, cancelled, used, wrong-employee and unknown codes without disclosing which. `RECENT_LOGIN_REQUIRED`, `REGISTRATION_CHALLENGE_INVALID`, `INVALID_REGISTRATION_RESPONSE` and `RATE_LIMITED` distinguish login, ceremony, attestation and throttling failures. `REPLACEMENT_REQUEST_REQUIRED`, `SUPERVISED_REGISTRATION_REQUIRED`, `CREDENTIAL_STATE_CONFLICT` and `BACKUP_ELIGIBLE_CREDENTIAL` are `409` lifecycle/policy conflicts. Options may return `WORKPLACE_VERIFICATION_FAILED`, `STALE_LOCATION`, `CREDENTIAL_PENDING`, `CREDENTIAL_REVOKED` or `ATTENDANCE_VERIFICATION_FAILED`. `FORBIDDEN`/`NOT_FOUND` do not grant resource visibility. The existing `201` submission receipt is a separate business result; `no_approved_credential` and `challenge_payload_mismatch` are new failure details.

When policy is enforced, an absent, pending, revoked, expired, replayed or invalid assertion cannot create an attendance event. These outcomes are persisted as rejected/review-required attendance receipts with `attendance_verification_failed`, `credential_pending` or `credential_revoked`. Safe optional `error.detail` values distinguish a missing assertion, missing/expired challenge, unknown credential, policy mismatch, user-handle mismatch, and invalid assertion; they do not include cryptographic material or internal verifier messages. An identical retry with the same request ID and payload returns the saved receipt before rechecking the already-consumed challenge; changed payload with that request ID returns `409 CONFLICT`. After a verification failure, reacquire a challenge and use a new request ID. A network timeout should first query `/attendance/attempts/by-request/{clientRequestId}`.

Credential records store the public key and WebAuthn credential ID, signature counter, backup flags, public Nthawi reference, employee/organisation association and lifecycle evidence. Attestation is `none`; the service does not request or store fingerprints, facial images, biometric templates, authenticator serials or browser fingerprints. WebAuthn user verification happens in the authenticator and the API verifies the signed result. A passkey may be synchronised by its provider; `required_non_backup` excludes credentials marked backup-eligible but is not proof of a unique physical phone. QR/PIN remain available when the organisation leaves security `optional`.

The owner’s seven-day indicators include repeated replacement requests, registration denials, repeated verification/workplace failures, revoked-key presentations and implausible accepted location transitions. The audit log also records denied access to a tenant, verification failure details and the identity check (linked to the issued registration). Owners receive notifications of replacement requests, pending enrolments and threshold attendance failures. These signals warrant investigation; none establishes misconduct. Password reset invalidates account sessions and does not change credential approvals. Original events, effective times, adjustments, worked hours and CSV exports retain their existing contracts.

### Platform administrator authentication

Ordinary `/auth/login` creates only the host-only `ws_session` cookie with audience `ordinary`; an `otp` field on that route never grants platform access. `POST /platform/auth/login` requires an active, provisioned platform administrator, the correct password and an unused six-digit TOTP code, then sets a separate host-only `ws_admin_session` cookie scoped to `/api/v1/platform`. Platform routes require both that MFA-verified platform session and the exact `ADMIN_ORIGIN` Origin. Platform sessions are not accepted by ordinary session guards, and ordinary sessions are not accepted by platform guards. Both cookies are `HttpOnly`, `SameSite=Strict`, `Secure` in production, and have no shared parent-domain scope.

`GET /platform/auth/me` reads the current platform administrator. `POST /platform/auth/logout` revokes the platform session. `ADMIN_ORIGIN` must be a distinct exact HTTPS origin in production; leaving it unset disables platform routes. Login failures use the same safe unauthorized response for unknown users, wrong passwords, missing platform privileges and invalid/replayed TOTP codes. MFA counters, rate limits, session expiry/revocation and administrative authentication audit records are enforced server-side. The migration revokes pre-cutover MFA sessions so existing administrators must sign in again through the dedicated origin.

Clock attempt HTTP status and business outcome are separate. A processed attempt returns HTTP `201`, including a rejection. Accepted receipts have the literal `success: true` and `data`; rejected or review-required receipts have the literal `success: false`, `verificationStatus`, and an attempt `error` object. These literal boolean values form a discriminated union in the generated TypeScript types. A business rejection is not an attendance event and must not be shown as a successful clock-in/out. Use `clientRequestId` to retrieve the same receipt after an ambiguous timeout; reusing that ID with a different payload returns HTTP `409`.

For online check-in, start the timing request as soon as the employee submits a PIN or scans a QR. Send the same request UUID and workplace credential with the final attempt. The start endpoint neither verifies the credential nor creates attendance. The server keeps one marker per employee and checks organisation, employee, session, request ID and credential. A matching marker may count as arrival only when all normal checks pass within 45 seconds and the start falls within the selected shift window. Otherwise a valid attempt uses server receipt time. A retry of an already submitted attempt returns the existing receipt. Check-out and offline review keep their existing rules.

The server validates the active employee, credential, assignment, action order, shift eligibility, GPS freshness, accuracy and geofence using server time and current workplace policy. Device location is evidence and is not proof against spoofing. The server may return `REVIEW_REQUIRED`; the client must follow the receipt’s status and error code.

Both QR and PIN use PostGIS `ST_Distance` on WGS84 geography points. For a structurally valid attempt with eligible employee, workplace, credential and shift, `D` is distance, `A` is reported uncertainty, `R` is configured radius and `M` is the maximum uncertainty (all metres). Evaluate in this order:

| Evidence or policy | Result | `error.code` | New optional `error.detail` |
|---|---|---|---|
| Missing/malformed `location`, coordinate, accuracy or timestamp | HTTP 400; no receipt | `INVALID_INPUT` | — |
| Invalid site boundary (e.g. legacy placeholder), or an assigned active site without an active credential | `REVIEW_REQUIRED` | `invalid_workplace_configuration` | — |
| Reading older than 120 s or more than 30 s in the future | `REVIEW_REQUIRED` | `stale_location` | — |
| A > M | `REVIEW_REQUIRED` | `low_accuracy` | `uncertainty_over_limit` |
| D + A ≤ R | Boundary satisfied; remaining attendance checks still apply | — | — |
| D − A > R | `REJECTED` | `outside_boundary` | — |
| Otherwise (including D − A = R when A > 0) | `REVIEW_REQUIRED` | `low_accuracy` | `boundary_overlap` |

The two `low_accuracy` cases keep their existing code and are distinguished only by `error.detail`: `uncertainty_over_limit` for A > M and `boundary_overlap` when A is within M but the uncertainty circle crosses R. Older receipts may omit `detail`. `invalid_workplace_configuration` has `canRetry: false`; an owner must investigate the site before a new reading will help. An unrecognised QR still yields `invalid_qr`, since it cannot identify an active site. Neither a rejection nor a review creates a clock event. Accepted event times come from PostgreSQL; the device timestamp is evidence only. Precise employee coordinates are retained only on individual attempts and scrubbed under `LOCATION_RETENTION_DAYS` (default 14).

Correction requests contain the work date, reason, optional supporting info and proposed local `HH:mm` check-in/check-out times. At least one proposed time is required. The current DTO checks the date’s `YYYY-MM-DD` shape; clients should also validate that it is a real calendar date. Range-query dates receive the additional server-side calendar/date-order validation. Requests do not contain QR/PIN credentials or GPS coordinates. A review can be `approved` or `rejected`, with an optional note. A successful approval atomically updates the current attendance session, writes an adjustment event and appends review metadata; a stale session version returns `409`.

### Reports, notifications, billing and exports

| Method and path | Access | Success |
|---|---|---|
| `GET /organisations/{org}/dashboard/summary` | Member, role scoped | `200` range summary |
| `GET /organisations/{org}/reports/attendance` | Member, role scoped | `200` daily summaries grouped by date/workplace |
| `GET /organisations/{org}/reports/punctuality` | Member, role scoped | `200` same summary fields as attendance report |
| `GET /organisations/{org}/reports/working-hours` | Member, role scoped | `200` same summary fields as attendance report |
| `GET /organisations/{org}/reports/export` | Member, role scoped | `200 text/csv` attachment |
| `GET /organisations/{org}/subscription` | Owner | `200` subscription state, active employee count and `employeeLimitEnforced` (false while the free pilot suspends the plan employee limit) |
| `GET /organisations/{org}/payments` | Owner | `200` manual payment records |
| `POST /organisations/{org}/payments` | Owner | `201` `awaiting_confirmation` payment record |
| `GET /organisations/{org}/notifications` | Member | `200` latest 200 membership notifications |
| `POST /organisations/{org}/notifications/read` | Member | `204`; accepts UUID `ids` array or `"all"` |
| `POST /organisations/{org}/exports` | Owner | `201` stored CSV export identifier; requires configured object storage and date range |
| `GET /organisations/{org}/exports/{id}` | Owner | `200` pre-signed URL, valid for 60 seconds |

The report CSV attachment columns are `Work date`, `Employee ID`, `Workplace ID`, `Arrival`, `Check in`, `Check out`, and `Elapsed seconds`. Stored export files use `Work date`, `Employee ID`, `Site ID`, `Arrival`, and `Elapsed seconds`. CSV cells are escaped for spreadsheet formula safety.

Manual payment submission records a reference for review. It does not start a bank or mobile-money transfer and there is no PayChangu integration. A payment is reusable for the same method/reference and plan; a conflicting plan for the same reference returns `409`. The response `amount` is whole MWK (stored minor units divided by 100); the currency code is omitted from the response.

### Platform administration

| Method and path | Access | Success |
|---|---|---|
| `GET /platform/organisations` | Platform administrator with MFA session | `200` accessible organisation metadata |
| `PATCH /platform/organisations/{id}` | Platform administrator with MFA session | `200` updated organisation/subscription metadata |
| `GET /platform/payments` | Platform administrator with MFA session | `200` accessible payment records |
| `POST /platform/payments/{id}/review` | Platform administrator with MFA session | `201` reviewed payment record |
| `GET /platform/health` | Platform administrator with MFA session | `200` API/database health |

## Responses and errors

Successful entity and collection responses are JSON unless OpenAPI specifies `text/csv`. Collections are plain arrays; these endpoints do not use pagination. The explicit empty responses are registration/recovery `202`, the documented `204` operations, and schedule deletion’s empty `200` response.

HTTP-level failures use this safe envelope (there is no `fields` map):

```json
{
  "success": false,
  "error": { "code": "INVALID_INPUT", "message": "Check the supplied information." },
  "message": "Check the supplied information.",
  "requestId": "11111111-1111-4111-8111-111111111111"
}
```

Status/code mapping: `400 INVALID_INPUT`, `401 UNAUTHENTICATED` or `SESSION_EXPIRED`, `403 FORBIDDEN` (including `RECENT_LOGIN_REQUIRED`, `ATTENDANCE_VERIFICATION_FAILED`, `CREDENTIAL_PENDING` and `CREDENTIAL_REVOKED`), `404 NOT_FOUND`, `408 REQUEST_TIMEOUT`, `409 CONFLICT`, `413 TOO_LARGE`, `429 RATE_LIMITED`, `503 UNAVAILABLE`, `504 REQUEST_TIMEOUT`, and `500 SERVER_ERROR`. HTTP errors include a random `requestId` matching `X-Request-Id`; business attendance rejections are persisted receipts and use HTTP `201`. Validation messages, stack traces, database details and secrets are not returned. The client should branch on HTTP status and stable `error.code`, then show the safe `message`.

## Runtime behavior and integration limitations

- Store event instants as UTC. Work dates and displayed schedule times are local to the organisation/workplace IANA timezone. Overnight shifts end on the following date.
- Employee `/attendance/me/today`, `/attendance/me/history`, employer attendance rows, dashboard summaries, reports and CSV exports read the same tenant-scoped planned shifts and attendance sessions. Date filters are converted to organisation-local timestamp boundaries in PostgreSQL, and report dates are derived from the shift start in that timezone. Summary duration totals include completed sessions only; incomplete sessions have a null duration. An empty duration aggregate is `null`; a measured zero-second duration remains `0`.
- Attendance records expose `grossDurationSeconds`. Current report totals sum those gross durations; the API does not return a net-hours field or deduct the planned unpaid break. Earlier contract text describing a break deduction is not implemented by the current response mapper.
- Open sessions are marked `INCOMPLETE` after scheduled end plus 90 minutes. An incomplete session has no completed gross duration. Attendance summaries count completed gross duration only.
- Materialized planned shifts preserve their scheduled times and timezone. Shift generation covers the local current day and near-term days (plus the prior date for overnight shifts); the API does not synthesize expected or absent rows for arbitrary older dates that have no materialized shift. Historical reports may therefore omit unplanned past shifts, and the API has no historical roster reconstruction endpoint.
- Attendance attempt submission is idempotent by `clientRequestId` and payload fingerprint. Payment submission deduplicates by method/reference. Correction creation and explicit invitation resend intentionally create a new record/token; an unrelated employee profile edit no longer reissues the invitation. Mail enqueue is idempotent by `idempotencyKey`, and delivery retries never create a new activation token. Do not automatically retry invitation issuance after an ambiguous timeout without checking `GET .../invitation`.
- The API has no offline attendance queue endpoint. Any offline draft must remain client-side until the user submits a correction request after reconnecting; it does not become a verified clock event.
- Lists have fixed caps where stated: audit logs 100, notifications 200. There is no pagination, `fields` error map, specialized report payload by report name, or explicit plan/payment currency-code field.

## Phase 36 contract changes

At `v0.2.0-rc.1`, `docs/openapi.v1.json` had SHA-256 `780bc712bd38c9f9a75efc480955191cb4d8de5e1cf458d1d50595eff283bdf6` and 79 operations. Phase 37 has 84 operations; see [Personal attendance credentials](#personal-attendance-credentials) for the current contract.

**New operations (11).** `POST /platform/auth/login`, `GET /platform/auth/me`, `POST /platform/auth/logout`; `PUT /attendance/security/policy`, `GET /attendance/security/me`, `GET /attendance/security/credentials`, `POST /attendance/security/registration/options`, `POST /attendance/security/registration`, `POST /attendance/security/credentials/{id}/review`, `POST /attendance/security/assertion/options`, `GET /attendance/security/indicators`. The last eight are under `/organisations/{org}/attendance/security`. Platform operations use the `ws_admin_session` cookie and require `ADMIN_ORIGIN`; attendance security operations use the ordinary `ws_session`.

**Schema and field changes.** New schemas: `AdminLoginInput`, `RegistrationInput`, `AssertionInput`, `AssertionRequest`, `SecurityPolicy`, `CredentialDecision`, `PersonalCredentialStatus`, `RegistrationOptions`, `AssertionOptions`, `ReviewIndicator`. `OrganisationResponse` and `AttendanceOrganisationContextResponse` gain `attendanceSecurity`. `AttendanceContextResponse` gains `date`, `records` and nullable `openSession`. `AttendanceRecordResponse` gains optional `reportDate`; `grossDurationSeconds` is nullable for incomplete sessions. `DashboardSummaryResponse.grossDurationSeconds` is nullable when no session has a measured duration. `EmployeeResponse.employmentStartDate`/`employmentEndDate` are `format: date` (not `date-time`). `RejectedAttendanceReceiptResponse` gains optional `message` and `clientRequestId`; rejection codes gain `attendance_verification_failed`, `credential_pending` and `credential_revoked`. `ApiErrorResponse` gains `requestId`, new machine codes (`SESSION_EXPIRED`, `RECENT_LOGIN_REQUIRED`, `ATTENDANCE_VERIFICATION_FAILED`, `CREDENTIAL_PENDING`, `CREDENTIAL_REVOKED`, `REQUEST_TIMEOUT`) and documents `408`/`504` on protected operations. `WorkspaceSettingsResponse.minGpsAccuracyMeters` and `WorkspaceDetailResponse.country` are nullable; neither invents a stored preference. The attempt body gains optional `assertion` (WebAuthn base64url fields). `AttendanceEventResponse.method` still reports the workplace method (`qr`/`pin`/`correction`); personal verification is recorded in the attempt and audit history.

**Frontend action.** Regenerate clients from the checked-in OpenAPI document or regenerate `api-types.ts`; do not hand-edit generated types. Use `reportDate` for local-date grouping, keep instants in `checkIn.at`/`checkOut.at`, treat `grossDurationSeconds: null` as unavailable rather than zero, and branch on the new safe error codes rather than message text.
