# Nthawi API v1 Contract

This document describes the running NestJS API. The machine-readable source is [openapi.v1.json](./openapi.v1.json); its request and response models are generated from the application’s Swagger metadata. The production API prefix is `/api/v1`.

## Connection and session

Use a same-origin frontend proxy for `/api/v1`, or connect directly from an origin configured as `APP_ORIGIN`. The API allows credentialed CORS only from that exact origin. The browser must send `credentials: 'include'` on requests.

Successful `POST /api/v1/auth/login` sets an opaque `ws_session` cookie. The cookie is `HttpOnly`, scoped to `/api/v1`, expires after 12 hours, uses `SameSite=Strict`, and is `Secure` in production. Do not read or persist its value in frontend code. Send the cookie automatically with `credentials: 'include'`.

Every `POST`, `PUT`, `PATCH`, and `DELETE` request must include `X-Nthawi-Request: 1`. The server still accepts `X-WorkSure-Request: 1` as a legacy alias. A write also needs the browser `Origin` to match `APP_ORIGIN`; a failed origin/header check returns HTTP 403. JSON request bodies are limited to 32 KB. Responses include `X-Request-Id` and `Cache-Control: no-store`.

Protected operations require a current `ws_session`. Organisation routes accept either an organisation UUID or slug in `{org}`. The server checks the user’s active membership, the organisation’s active state, and row-level tenant scope for every request. Do not derive tenant access from a frontend role value or send organisation IDs in request bodies.

### Roles and platform access

- **Owner:** manages organisation settings, workplaces, employees, schedules, subscription, payments and exports; can review corrections and view audit records.
- **Supervisor:** reads attendance, employees, workplaces, schedules and correction queues within assigned workplaces; can review corrections in that scope, except their own requests.
- **Employee:** sees their own employee profile, clock context, attendance, attempt receipts and corrections. They can submit attendance attempts and correction requests.
- **Platform administrator:** platform routes require an active administrator account and a session created with a valid six-digit TOTP `otp` at login. OTP counters cannot be replayed. The database limits the administrator to its live organisation directory; platform role names sent by a client do not grant access.

All roles above are enforced by the API. A 403 can mean insufficient role, missing active tenant membership, out-of-scope workplace, failed origin/header validation, or missing platform administrator access.

## Requests and date rules

Request schemas, required fields, optional fields, enums, nested attempt credential/location objects, validation bounds and examples are defined in OpenAPI. The global validation pipe rejects unknown body properties and transforms validated DTOs.

Attendance and report range endpoints require `from` and `to` as valid `YYYY-MM-DD` local work dates. Both ends are inclusive; `to` must not precede `from`; the difference may not exceed 366 days. The organisation timezone defines work dates. Supported optional filters are `workplaceId` and `employeeId` (UUIDs). Employees are always restricted to themselves, and supervisors remain restricted to assigned workplaces even if they supply a filter.

Schedule `days` use Sunday `0` through Saturday `6`; each day may appear once. Times use 24-hour `HH:mm` in the organisation timezone. `endTime` at or before `startTime` denotes an overnight schedule. Break duration must be less than the scheduled shift duration. `flexible` is optional but can only be `false`.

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
| `POST /auth/logout` | Session | `204`; revokes this session and clears the cookie |
| `POST /auth/deactivate` | Session | `204`; verifies password, deactivates the account and revokes sessions |
| `POST /auth/forgot-password` | Public | `202`, with no account-existence disclosure |
| `POST /auth/reset-password` | Public | `204`; consumes reset token, changes password and revokes sessions |
| `POST /auth/verify-email` | Public | `204`; consumes activation token and activates account |
| `POST /auth/invitation` | Public | `200` invitation preview |
| `POST /auth/accept-invitation` | Public | `204`; accepts invitation and links the membership |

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

Onboarding steps are `organisation`, `workplace`, `hours`, `employees`, `qr`, and `done`. The API currently returns a fixed country (`Malawi`) and fixed setup settings. The `monthlyPrice` field returned by `GET /plans` and payment `amount` are expressed in whole MWK: the configured `priceMinor`/`amountMinor` values are divided by 100 before being returned. Current plan rows use the schema’s default MWK currency. These responses do not include a currency-code field.

### Workplaces, employees and schedules

| Method and path | Access | Success |
|---|---|---|
| `GET /organisations/{org}/workplaces` | Member, workplace scoped | `200` workplace array |
| `POST /organisations/{org}/workplaces` | Owner | `201` workplace with newly issued QR/PIN credentials |
| `GET /organisations/{org}/workplaces/{id}` | Member, workplace scoped | `200` workplace detail |
| `PUT /organisations/{org}/workplaces/{id}` | Owner | `200` updated workplace |
| `POST /organisations/{org}/workplaces/{id}/credentials/{kind}` | Owner | `201` updated workplace and rotated credentials; `{kind}` is `qr`, `pin`, or `both` |
| `GET /organisations/{org}/employees` | Member, employee/workplace scoped | `200` employee array |
| `POST /organisations/{org}/employees` | Owner | `201` created employee |
| `GET /organisations/{org}/employees/{id}` | Member, employee/workplace scoped | `200` employee detail |
| `PUT /organisations/{org}/employees/{id}` | Owner | `200` updated profile and assignments |
| `PATCH /organisations/{org}/employees/{id}/status` | Owner | `200` updated employee status |
| `POST /organisations/{org}/employees/{id}/invitation` | Owner | `204`; issues invitation and enqueues invitation email |
| `POST /organisations/{org}/employees/{id}/activation-link` | Owner | `201` shareable, 48-hour activation link |
| `GET /organisations/{org}/schedules` | Member, role scoped | `200` schedule array |
| `POST /organisations/{org}/schedules` | Owner | `201` created schedule |
| `PUT /organisations/{org}/schedules/{id}` | Owner | `200` updated schedule |
| `DELETE /organisations/{org}/schedules/{id}` | Owner | `200`, empty response; archives schedule only when it has no current/future assignment |

Only owners receive QR tokens in ordinary workplace reads. The five-digit PIN is returned when credentials are issued or rotated and omitted from ordinary reads. Treat both values as credentials; never log them or place them in analytics. Employees and supervisors cannot retrieve workplace credentials.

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
| `GET /organisations/{org}/attendance/me/today` | Active employee | `200` employee, assigned workplace/schedule, and organisation context |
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

Clock attempt HTTP status and business outcome are separate. A processed attempt returns HTTP `201`, including a rejection. Accepted receipts have the literal `success: true` and `data`; rejected or review-required receipts have the literal `success: false`, `verificationStatus`, and an attempt `error` object. These literal boolean values form a discriminated union in the generated TypeScript types. A business rejection is not an attendance event and must not be shown as a successful clock-in/out. Use `clientRequestId` to retrieve the same receipt after an ambiguous timeout; reusing that ID with a different payload returns HTTP `409`.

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
| `GET /organisations/{org}/subscription` | Owner | `200` subscription state and active employee count |
| `GET /organisations/{org}/payments` | Owner | `200` manual payment records |
| `POST /organisations/{org}/payments` | Owner | `201` `awaiting_confirmation` payment record |
| `GET /organisations/{org}/notifications` | Member | `200` latest 200 membership notifications |
| `POST /organisations/{org}/notifications/read` | Member | `204`; accepts UUID `ids` array or `"all"` |
| `POST /organisations/{org}/exports` | Owner | `201` stored CSV export identifier; requires configured object storage and date range |
| `GET /organisations/{org}/exports/{id}` | Owner | `200` pre-signed URL, valid for 60 seconds |

The report CSV attachment columns are `Work date`, `Employee ID`, `Workplace ID`, `Arrival`, `Check in`, `Check out`, and `Elapsed seconds`. Stored export files use `Work date`, `Employee ID`, `Site ID`, `Arrival`, and `Elapsed seconds`. CSV cells are escaped for spreadsheet formula safety.

Manual payment submission records a reference for review. It does not start a bank or mobile-money transfer and there is no PayChangu integration. A payment is reusable for the same method/reference and plan; a conflicting plan for the same reference returns `409`. The response `amount` is whole MWK (stored minor units divided by 100); the currency code is omitted from the response.

### Platform administration

Platform administrators authenticate through a separate origin with `ADMIN_ORIGIN` and dedicated `ws_admin_session` cookie. `POST /platform/auth/login` requires password and an unused six-digit TOTP; `GET /platform/auth/me` restores that session and `POST /platform/auth/logout` revokes it. The cookie is host-only, scoped to `/api/v1/platform`, and is not shared with ordinary `ws_session` authentication. Platform routes enforce the administrator guard and exact configured origin.

| Method and path | Access | Success |
|---|---|---|
| `GET /platform/organisations` | Platform administrator with MFA session | `200` accessible organisation metadata |
| `PATCH /platform/organisations/{id}` | Platform administrator with MFA session | `200` updated organisation/subscription metadata |
| `GET /platform/payments` | Platform administrator with MFA session | `200` accessible payment records |
| `POST /platform/payments/{id}/review` | Platform administrator with MFA session | `201` reviewed payment record |
| `GET /platform/health` | Platform administrator with MFA session | `200` API/database health |

### Attendance personal verification

| Method and path | Access | Success |
|---|---|---|
| `GET /organisations/{org}/attendance/security/me` | Active employee | `200` own registered credentials and states |
| `GET /organisations/{org}/attendance/security/credentials` | Owner | `200` credential review directory without public-key material |
| `GET /organisations/{org}/attendance/security/indicators` | Owner | `200` seven-day review signals; not findings of misconduct |
| `PUT /organisations/{org}/attendance/security/policy` | Owner | `200` updated `attendanceSecurity` policy |
| `PUT /organisations/{org}/attendance/security/managers/{id}` | Owner | `200` updated manager credential-management permission |
| `POST /organisations/{org}/attendance/security/employees/{id}/registration-code` | Authorised employer | `201` single-use, five-minute enrolment code after physical identity confirmation |
| `DELETE /organisations/{org}/attendance/security/employees/{id}/registration-code` | Authorised employer | `204` cancel a code, registration ceremony or pending enrolment; approved credentials remain usable |
| `POST /organisations/{org}/attendance/security/replacement-requests` | Active employee | `204` request a supervised replacement |
| `POST /organisations/{org}/attendance/security/registration/options` | Active employee with a valid registration code | `201` WebAuthn creation options; the code is consumed |
| `POST /organisations/{org}/attendance/security/registration` | Active employee | `201` verified credential awaiting owner approval |
| `POST /organisations/{org}/attendance/security/credentials/{id}/review` | Owner | `201` approved, rejected or revoked credential; approving a replacement revokes the previous credential |
| `POST /organisations/{org}/attendance/security/assertion/options` | Active employee | `201` short-lived assertion challenge bound to the employee session and complete attendance attempt |

Attendance policy values are `optional`, `required` and `required_non_backup`. The employer verifies the employee in person and issues a one-time code or QR; the employee enters it on the attendance phone and completes device verification. The API returns the credential `id`, which the frontend displays as the Nthawi Attendance Device ID, along with registration and approval timestamps. The browser never creates or stores this identifier. New registrations remain pending until an authorised employer reviews them. When attendance verification is required, capture a fresh location and submit the exact QR/PIN, action, request ID and location values to `/assertion/options`; start the authenticator check from the employee's clock action, then submit the same attempt with the returned assertion. The server verifies the challenge, credential approval state, signature and backup policy before accepting attendance. Nthawi does not collect or upload fingerprint or face data. A registered device credential does not prove who physically holds the device. Rejected attempts use the generated receipt error codes, including `attendance_verification_failed`, `credential_pending` and `credential_revoked`.

Requests must use the exact generated OpenAPI schemas and route definitions. See the checked-in [OpenAPI document](./openapi.v1.json) and [generated types](./api-types.ts).

## Responses and errors

Successful entity and collection responses are JSON unless OpenAPI specifies `text/csv`. Collections are plain arrays; these endpoints do not use pagination. The explicit empty responses are registration/recovery `202`, the documented `204` operations, and schedule deletion’s empty `200` response.

HTTP-level failures use this safe envelope (there is no `fields` map):

```json
{
  "success": false,
  "error": { "code": "INVALID_INPUT", "message": "Check the supplied information." },
  "message": "Check the supplied information."
}
```

Status/code mapping: `400 INVALID_INPUT`, `401 UNAUTHENTICATED` or `SESSION_EXPIRED`, `403 FORBIDDEN`, `RECENT_LOGIN_REQUIRED`, `ATTENDANCE_VERIFICATION_FAILED`, `CREDENTIAL_PENDING` or `CREDENTIAL_REVOKED`, `404 NOT_FOUND`, `409 CONFLICT`, `413 TOO_LARGE`, `429 RATE_LIMITED`, and `503 UNAVAILABLE`. Other failures return `500 SERVER_ERROR`. Validation messages, stack traces, database details and secrets are not returned. The client should branch on HTTP status and stable `error.code`, then show the safe `message`; network and timeout failures have no API error envelope.

## Runtime behavior and integration limitations

- Store event instants as UTC. Work dates and displayed schedule times are local to the organisation/workplace IANA timezone. Overnight shifts end on the following date.
- Attendance records expose `grossDurationSeconds`. Current report totals sum those gross durations; the API does not return a net-hours field or deduct the planned unpaid break. Earlier contract text describing a break deduction is not implemented by the current response mapper.
- Open sessions are marked `INCOMPLETE` after scheduled end plus 90 minutes. An incomplete session has no completed gross duration. Attendance summaries count completed gross duration only.
- Materialized planned shifts preserve their scheduled times and timezone. Shift generation covers the local current day and near-term days (plus the prior date for overnight shifts); the API does not synthesize expected or absent rows for arbitrary older dates that have no materialized shift. Historical reports may therefore omit unplanned past shifts, and the API has no historical roster reconstruction endpoint.
- Attendance attempt submission is idempotent by `clientRequestId` and payload fingerprint. Payment submission deduplicates by method/reference. Correction creation and invitation issuance do not have an idempotency key: replaying a correction can create another request, and replaying an invitation rotates/reissues a token. Do not automatically retry these writes after an ambiguous timeout without checking current state.
- The API has no offline attendance queue endpoint. Any offline draft must remain client-side until the user submits a correction request after reconnecting; it does not become a verified clock event.
- Lists have fixed caps where stated: audit logs 100, notifications 200. There is no pagination, `fields` error map, specialized report payload by report name, or explicit plan/payment currency-code field.
