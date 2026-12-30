# Frontend integration acceptance checklist

Use this checklist during frontend acceptance. Each criterion describes behavior supported by the current API and can be checked against the local or staging integration environment.

## Shared API client

- [ ] Base URL points to `/api/v1` through the selected same-origin proxy or configured API origin.
- [ ] Every request uses `credentials: 'include'`; no code reads or stores `ws_session`.
- [ ] Every `POST`, `PUT`, `PATCH`, and `DELETE` sends `X-Nthawi-Request: 1`.
- [ ] Cross-origin development configuration matches backend `APP_ORIGIN`; failed origin/header checks are shown as permission/configuration errors.
- [ ] JSON error handling reads `error.code` and safe `error.message`; it does not expect `fields`.
- [ ] Empty `204` responses and the schedule archive’s empty `200` are handled without JSON parsing.
- [ ] CSV endpoints are read as `text/csv` or blobs, not JSON.
- [ ] Generated API request/response types are used or regenerated from the checked-in OpenAPI specification.
- [ ] Sensitive data (credentials, auth tokens, employee data and coordinates) is excluded from logs and analytics.

## Authentication and account recovery

- [ ] Registration accepts only valid email, full name and 12–128 character password values; optional organisation name meets its length bounds.
- [ ] Account activation uses the one-time token and then the user can sign in.
- [ ] Platform administrator login requests a six-digit authenticator code and submits it as `otp`.
- [ ] The app restores identity from `GET /auth/me` and handles a missing/expired session as signed out.
- [ ] Profile update, logout, deactivation, password recovery and reset handle the documented `200`, `202`, or `204` response with no body where applicable.
- [ ] Invitation preview and acceptance handle expired/invalid tokens without exposing server details.

## Organisation selection and onboarding

- [ ] Organisation selection is sourced from `GET /organisations` and the API is allowed to reject stale membership.
- [ ] `{org}` uses the selected UUID or slug; access is not inferred from a frontend role label.
- [ ] Onboarding resumes from server-returned `onboardingStep` after reload.
- [ ] Setup forms send only supported fields and valid enums, IANA timezone names, email and length values.
- [ ] Marking onboarding `done` is handled as a conflict if workplace, schedule or employee setup is incomplete.
- [ ] Owner-only settings and audit routes are hidden or disabled for other roles, while server-side 403 remains handled.

## Workplaces, employees and schedules

- [ ] Workplace coordinates/radii meet documented bounds; geofencing remains enabled.
- [ ] QR tokens and PINs from create/rotate are shown only to owners and are not logged or persisted in browser analytics.
- [ ] Employee forms use lower-case `employee`/`supervisor` roles and valid optional workplace/schedule UUIDs.
- [ ] Employee deactivation/reactivation and invitations reconcile against the API response.
- [ ] Schedule days are unique values from 0–6; times are `HH:mm`; overnight shifts and break limits are handled.
- [ ] Schedule archive handles empty `200` and shows a conflict when current/future assignments prevent archive.
- [ ] Lists and details use the server’s owner, supervisor-workplace and employee-self visibility scopes.

## Device setup on a phone

- [ ] In a new organisation invite an employee, accept the invitation, set a password and sign in on the attendance phone. Confirm the phone can register without requesting an employer code.
- [ ] Run **Test my device**. Verify that the camera stops, a denied permission has guidance and no attendance attempt is created.
- [ ] Open the owner email. Confirm the employee is still pending, reject a test request, and verify that access remains blocked. Verify an independently approved request enables the clock.
- [ ] Verify existing organisations retain supervised registration. Test replacement and ensure the prior approved credential stays active until the replacement is approved.

## Attendance and clocking

- [ ] On Android Chrome and iPhone Safari, try PIN and QR from a cold start. Record the first-attempt result, time to confirmation, browser and phone model. Repeat with a delayed location fix, denied permission and a position outside the workplace.
- [ ] Verify a stalled provider recovers with one active watcher and one submission. Confirm cancellation stops acquisition. Verify an accepted attempt within 45 seconds uses the matching server start, and an expired marker cannot change arrival time.

- [ ] Clock context is loaded from `/attendance/me/today`; a missing active employee assignment is handled as access/setup failure.
- [ ] QR attempts omit PIN fields; PIN attempts include both `workplaceId` and five-digit `pin` and omit QR token.
- [ ] Each logical attempt creates one stable UUID `clientRequestId` and includes fresh coordinates, accuracy and timestamp with explicit offset.
- [ ] An accepted receipt (`success: true`) is shown as confirmed; `success: false` is shown as rejected or review-required even though HTTP status is 201.
- [ ] On timeout, the app checks the attempt receipt by request ID before resubmitting.
- [ ] Attempt history endpoint is treated as a list of non-accepted attempts, not a canonical attendance record list.
- [ ] Date filters send valid inclusive local dates and never exceed the 366-day date-difference limit.
- [ ] Employee and supervisor views remain constrained by server-scoped results.

## Corrections and review

- [ ] Employees submit a date, allowed correction type and 5–2000 character reason.
- [ ] Optional proposed times use local `HH:mm`; at least one time is supplied before submit.
- [ ] Supporting info and reviewer note do not exceed 2,000 characters.
- [ ] A correction request is displayed as pending, never as a verified attendance event.
- [ ] Review actions are limited in the UI to owners and scoped supervisors and do not allow self-review.
- [ ] Stale/conflicting reviews return an actionable conflict state; original attendance values and review history remain visible.
- [ ] The client does not automatically retry a correction submission after an ambiguous timeout.

## Dashboards, reports and notifications

- [ ] Dashboard/report calls include required `from` and `to` dates; optional workplace/employee filters do not widen role scope.
- [ ] Null attendance/punctuality percentages are rendered when no denominator exists.
- [ ] The three report-name routes are treated as the same daily summary shape until backend behavior changes.
- [ ] Current duration labels say gross elapsed time; the UI does not subtract unpaid break time based on the older written contract.
- [ ] Report CSV attachment and stored CSV export flows are separate; stored export URL is used within its 60-second validity.
- [ ] Notifications show at most the returned latest 200 items and mark-read actions handle `204`.
- [ ] Audit UI shows only the latest 100 events returned by the service.

## Subscription and payments

- [ ] Subscription and manual payment screens require owner access.
- [ ] Payment method is `bank_transfer` or `mobile_money_manual`; references are 3–120 characters.
- [ ] A submitted payment is labelled awaiting confirmation; no client claim implies a transfer has started.
- [ ] Payment duplicate submissions are checked by method/reference and conflict behavior is handled.
- [ ] Plan `monthlyPrice` and payment `amount` are displayed in whole MWK without dividing by 100 again; no currency code property is returned.

## Platform administrator

- [ ] Platform routes are unavailable without a platform administrator session created with valid non-replayed TOTP.
- [ ] The UI uses only the platform organisation/payment records returned by the backend’s live access directory.
- [ ] Payment review sends `confirmed` or `rejected` and handles `409` when the payment is no longer awaiting confirmation.
- [ ] Platform health endpoint requires platform-admin MFA and reports current API/database readiness.

