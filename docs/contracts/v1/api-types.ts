/* Generated from docs/openapi.v1.json by scripts/generate-api-types.cjs. Do not edit by hand. */
export interface components {
  schemas: {
    "HealthResponse": {
    "status": "ok";
  };
    "ApiErrorDetailResponse": {
    "code": "INVALID_INPUT" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "TOO_LARGE" | "UNAVAILABLE" | "REQUEST_TIMEOUT" | "SERVER_ERROR" | "SESSION_EXPIRED" | "RECENT_LOGIN_REQUIRED" | "ATTENDANCE_VERIFICATION_FAILED" | "CREDENTIAL_PENDING" | "CREDENTIAL_REVOKED" | "INVALID_REGISTRATION_CODE" | "INVALID_REGISTRATION_RESPONSE" | "REGISTRATION_CHALLENGE_INVALID" | "SUPERVISED_REGISTRATION_REQUIRED" | "REPLACEMENT_REQUEST_REQUIRED" | "BACKUP_ELIGIBLE_CREDENTIAL" | "CREDENTIAL_STATE_CONFLICT" | "WORKPLACE_VERIFICATION_FAILED" | "STALE_LOCATION" | "INVITATION_EXPIRED" | "INVITATION_INVALID" | "INVITATION_REVOKED" | "INVITATION_ALREADY_USED" | "INACTIVE_EMPLOYEE" | "DEVICE_REGISTRATION_REQUIRED" | "CORRECTION_REQUEST_CONFLICT" | "CORRECTION_ALREADY_PENDING" | "NO_SHIFT_FOR_CORRECTION" | "EMPLOYEE_HAS_ACTIVE_DEPENDENCIES" | "PLATFORM_INVITATION_INVALID" | "PLATFORM_INVITATION_EXPIRED" | "PLATFORM_INVITATION_REVOKED" | "PLATFORM_INVITATION_ALREADY_USED" | "PLATFORM_ADMIN_EXISTS" | "LAST_ADMIN_PROTECTED" | "RATE_LIMITED" | "EMPLOYEE_LIMIT_REACHED" | "WORKPLACE_IN_USE" | "WORKPLACE_LIMIT_REACHED" | "EMPLOYEE_EMAIL_EXISTS" | "EMPLOYEE_ID_CONFLICT" | "EMPLOYEE_EMAIL_LOCKED" | "WORKPLACE_UNAVAILABLE" | "SCHEDULE_UNAVAILABLE" | "EMPLOYEE_REQUEST_CONFLICT" | "CONCURRENT_UPDATE" | "EMPLOYEE_NOT_INVITABLE" | "ATTENDANCE_REQUEST_CONFLICT";
    "message": string;
  };
    "ApiErrorResponse": {
    "requestId": string;
    "success": false;
    "error": components['schemas']["ApiErrorDetailResponse"];
    "message": string;
  };
    "RegisterInput": {
    "email": string;
    "fullName": string;
    "password": string;
    "organisationName"?: string;
  };
    "LoginInput": {
    "email": string;
    "password": string;
    "otp"?: string;
  };
    "SafeUserResponse": {
    "id": string;
    "fullName": string;
    "email": string;
    "phone": string | null;
  };
    "MembershipResponse": {
    "manageAttendanceCredentials": boolean;
    "organisationId": string;
    "organisationSlug": string;
    "organisationName": string;
    "role": "owner" | "supervisor" | "employee";
    "employeeId"?: string;
    "workplaceIds": Array<string>;
  };
    "AuthDescriptionResponse": {
    "user": components['schemas']["SafeUserResponse"];
    "platformAdmin": boolean;
    "memberships": Array<components['schemas']["MembershipResponse"]>;
  };
    "ProfileInput": {
    "fullName": string;
    "phone"?: string;
  };
    "PasswordInput": {
    "password": string;
  };
    "EmailInput": {
    "email": string;
  };
    "ConsumeToken": {
    "token": string;
    "password": string;
  };
    "AdminLoginInput": {
    "email": string;
    "password": string;
    "otp": string;
  };
    "AdminInviteTokenInput": {
    "token": string;
  };
    "PlatformAdminInvitationPreviewResponse": {
    "email": string;
    "fullName": string;
    "kind": "bootstrap" | "invite";
    "status": "pending";
    "expiresAt": string;
    "emailVerified": boolean;
    "hasExistingAccount": boolean;
    "mfaEnrolmentStarted": boolean;
  };
    "AdminEnrolInput": {
    "token": string;
    "password": string;
  };
    "PlatformAdminEnrolmentResponse": {
    "secret": string;
    "otpauthUri": string;
    "issuer": string;
    "accountName": string;
    "expiresAt": string;
  };
    "AdminActivateInput": {
    "token": string;
    "otp": string;
  };
    "PlatformAdminActivatedResponse": {
    "id": string;
    "userId": string;
    "email": string;
    "fullName": string;
    "status": "ACTIVE";
    "activatedAt": string | null;
  };
    "AdminResetPasswordInput": {
    "token": string;
    "password": string;
    "otp": string;
  };
    "CreateOrg": {
    "name": string;
  };
    "OrganisationResponse": {
    "registrationMode"?: "automatic" | "supervised";
    "attendanceSecurity": "optional" | "required" | "required_non_backup";
    "id": string;
    "name": string;
    "slug": string;
    "businessType": string | null;
    "contactEmail": string;
    "contactPhone": string | null;
    "timezone": string;
    "currency": string;
    "logoKey": string | null;
    "status": string;
    "onboardingCompletedAt": string | null;
    "createdAt": string;
    "updatedAt": string;
  };
    "WorkspaceSettingsResponse": {
    "pinLength": 5;
    "allowPinEntry": boolean;
    "minGpsAccuracyMeters": number | null;
    "notifyLateArrivals": boolean | null;
    "notifyMissedCheckouts": boolean | null;
    "notifyCorrectionRequests": boolean | null;
    "dailySummaryEmail": boolean | null;
  };
    "WorkspaceDetailResponse": {
    "registrationMode"?: "automatic" | "supervised";
    "attendanceSecurity": "optional" | "required" | "required_non_backup";
    "id": string;
    "name": string;
    "slug": string;
    "businessType": string | null;
    "contactEmail": string;
    "contactPhone": string | null;
    "timezone": string;
    "currency": string;
    "logoKey": string | null;
    "status": string;
    "onboardingCompletedAt": string | null;
    "createdAt": string;
    "updatedAt": string;
    "country": string | null;
    "onboardingStep": "organisation" | "workplace" | "hours" | "employees" | "qr" | "done";
    "settings": components['schemas']["WorkspaceSettingsResponse"];
    "industry": string | null;
  };
    "StepInput": {
    "step": "organisation" | "workplace" | "hours" | "employees" | "qr" | "done";
  };
    "EditOrg": {
    "industry"?: string;
    "name"?: string;
    "contactEmail"?: string;
    "contactPhone"?: string;
    "timezone"?: string;
  };
    "AuditLogResponse": {
    "id": string;
    "organisationId": string;
    "actorUserId": string | null;
    "action": string;
    "resourceId": string;
    "createdAt": string;
  };
    "PlanResponse": {
    "id": string;
    "name": string;
    "maxEmployees": number | null;
    "minEmployees": number;
    "monthlyPrice": number | null;
  };
    "CredentialsResponse": {
    "qrToken": string;
    "pin"?: string;
    "updatedAt": string;
  };
    "WorkplaceResponse": {
    "id": string;
    "organisationId": string;
    "name": string;
    "address": string;
    "latitude": number;
    "longitude": number;
    "radiusMeters": number;
    "maxAccuracyMetres": number;
    "locationSource": "DEVICE_GEOLOCATION" | "MANUAL_MAP" | null;
    "locationAccuracyMetres": number | null;
    "locationCapturedAt": string | null;
    "locationConfirmedAt": string | null;
    "locationConfirmedBy": string | null;
    "timezone": string;
    "policyVersion": number;
    "status": "active" | "inactive";
    "createdAt": string;
    "updatedAt": string;
    "geofenceEnabled": true;
    "credentials": components['schemas']["CredentialsResponse"] | null;
  };
    "CreateWorkplaceInput": {
    "latitude": number;
    "longitude": number;
    "name": string;
    "address": string;
    "locationSource": "DEVICE_GEOLOCATION" | "MANUAL_MAP";
    "locationAccuracyMetres"?: number | null;
    "locationCapturedAt"?: string;
    "radiusMeters"?: number;
    "maxAccuracyMetres"?: number;
    "geofenceEnabled"?: true;
    "timezone"?: string;
    "status"?: "active" | "inactive";
  };
    "WorkplaceInput": {
    "latitude": number;
    "longitude": number;
    "name": string;
    "address": string;
    "locationSource"?: "DEVICE_GEOLOCATION" | "MANUAL_MAP";
    "locationAccuracyMetres"?: number | null;
    "locationCapturedAt"?: string;
    "radiusMeters"?: number;
    "maxAccuracyMetres"?: number;
    "geofenceEnabled"?: true;
    "timezone"?: string;
    "status"?: "active" | "inactive";
  };
    "RevealPinInput": {
    "password": string;
  };
    "RevealPinResponse": {
    "pin": string | null;
    "updatedAt": string;
  };
    "EmployeeResponse": {
    "approvedAttendanceDeviceId": string | null;
    "attendanceRegistrationState": "not_registered" | "pending_registration" | "pending_approval" | "registered_and_approved" | "revoked" | "replacement_required";
    "attendanceReady": boolean;
    "replacementRequestedAt": string | null;
    "id": string;
    "organisationId": string;
    "membershipId": string | null;
    "employeeCode": string;
    "fullName": string;
    "email": string;
    "phone": string | null;
    "position": string;
    "role": "employee" | "supervisor";
    "employmentStartDate": string;
    "employmentEndDate": string | null;
    "status": string;
    "createdAt": string;
    "updatedAt": string;
    "workplaceId": string | null;
    "scheduleId": string | null;
    "supervisedWorkplaceIds": Array<string>;
  };
    "EmployeeInput": {
    "clientRequestId"?: string;
    "fullName": string;
    "email": string;
    "phone"?: string;
    "employeeCode"?: string;
    "position": string;
    "role": "employee" | "supervisor";
    "workplaceId"?: string | null;
    "scheduleId"?: string | null;
  };
    "StatusInput": {
    "active": boolean;
  };
    "InvitationStatusResponse": {
    "status": "not_invited" | "pending" | "accepted" | "revoked" | "expired";
    "expiresAt": string | null;
    "validityHours": number;
    "lastSendingAttemptAt": string | null;
    "deliveryStatus": "not_sent" | "queued" | "sending" | "temporary_failure" | "permanent_failure" | "exhausted" | "accepted";
    "attempts": number;
    "providerAccepted": boolean;
    "confirmedDelivery": boolean;
    "failureReason": string | null;
    "resendPermitted": boolean;
  };
    "ActivationLinkResponse": {
    "activationLink": string;
  };
    "InviteToken": {
    "token": string;
  };
    "InvitationPreviewResponse": {
    "organisationId": string;
    "attendanceSecurity": "optional" | "required" | "required_non_backup";
    "attendanceSetupPending": boolean;
    "email": string;
    "fullName": string;
    "organisationName": string;
    "role": "employee" | "supervisor";
    "expiresAt": string;
    "validityHours": number;
    "status": "pending";
  };
    "AcceptInvite": {
    "token": string;
    "password": string;
  };
    "ScheduleWorkingDayResponse": {
    "dayOfWeek": number;
    "startTime": string;
    "endTime": string;
    "endsNextDay": boolean;
    "breakMinutes": number;
  };
    "ScheduleResponse": {
    "id": string;
    "organisationId": string;
    "name": string;
    "days": Array<number>;
    "workingDays": Array<components['schemas']["ScheduleWorkingDayResponse"]>;
    "startTime": string;
    "endTime": string;
    "graceMinutes": number;
    "breakMinutes": number;
    "flexible": false;
    "version": number;
    "status": string;
    "createdAt": string;
  };
    "ScheduleDayOverrideInput": {
    "startTime": string;
    "endTime": string;
    "breakMinutes": number;
    "dayOfWeek": number;
  };
    "ScheduleInput": {
    "startTime": string;
    "endTime": string;
    "breakMinutes": number;
    "name": string;
    "days": Array<number>;
    "graceMinutes": number;
    "dayOverrides"?: Array<components['schemas']["ScheduleDayOverrideInput"]>;
    "flexible"?: false;
  };
    "AttendanceReceiptWorkplaceResponse": {
    "name": string;
  };
    "AttendanceEventResponse": {
    "at": string;
    "method": "qr" | "pin" | "correction";
    "verification": "verified" | "corrected";
  };
    "AttendanceRecordResponse": {
    "reportDate"?: string;
    "id": string;
    "plannedShiftId": string;
    "organisationId": string;
    "employeeId": string;
    "workplaceId": string;
    "date": string;
    "scheduledStart": string;
    "scheduledEnd": string;
    "graceMinutes": number;
    "breakMinutes": number;
    "timezone": string;
    "scheduledStartAt": string;
    "scheduledEndAt": string;
    "attendanceStatus": "on_time" | "late" | "absent" | "not_checked_in" | "not_due";
    "arrivalStatus": "ON_TIME" | "LATE" | "NOT_RECORDED";
    "sessionStatus": "OPEN" | "COMPLETED" | "INCOMPLETE" | null;
    "grossDurationSeconds": number | null;
    "checkIn"?: components['schemas']["AttendanceEventResponse"];
    "checkOut"?: components['schemas']["AttendanceEventResponse"];
  };
    "AcceptedAttendanceReceiptDataResponse": {
    "attemptId": string;
    "attendanceId": string;
    "action": "CHECK_IN" | "CHECK_OUT";
    "verificationStatus": "ACCEPTED";
    "method": "QR" | "PIN";
    "distanceMetres": number;
    "workplace": components['schemas']["AttendanceReceiptWorkplaceResponse"];
    "timezone": string;
    "attendanceStatus": "ON_TIME" | "LATE";
    "record": components['schemas']["AttendanceRecordResponse"];
  };
    "AcceptedAttendanceReceiptResponse": {
    "success": true;
    "data": components['schemas']["AcceptedAttendanceReceiptDataResponse"];
  };
    "AttendanceRejectionErrorResponse": {
    "code": "attendance_verification_failed" | "credential_pending" | "credential_revoked" | "device_registration_required" | "inactive_employee" | "missing_schedule_assignment" | "no_scheduled_shift" | "clock_in_window_not_open" | "clock_in_window_closed" | "invalid_qr" | "workplace_not_assigned" | "employment_inactive" | "rate_limited" | "invalid_pin" | "no_open_check_in" | "no_eligible_shift" | "stale_location" | "outside_boundary" | "low_accuracy" | "invalid_workplace_configuration" | "duplicate_check_in";
    "message"?: string;
    "detail"?: "uncertainty_over_limit" | "boundary_overlap" | "assertion_required" | "session_missing" | "challenge_missing_or_expired" | "challenge_payload_mismatch" | "credential_not_found" | "no_approved_credential" | "credential_policy_mismatch" | "user_handle_mismatch" | "invalid_assertion";
    "canRetry": boolean;
    "canRequestCorrection": boolean;
  };
    "RejectedAttendanceReceiptResponse": {
    "clientRequestId"?: string;
    "success": false;
    "attemptId": string;
    "verificationStatus": "REJECTED" | "REVIEW_REQUIRED";
    "error": components['schemas']["AttendanceRejectionErrorResponse"];
  };
    "Credential": {
    "method": "QR" | "PIN";
    "token"?: string;
    "workplaceId"?: string;
    "pin"?: string;
  };
    "Location": {
    "latitude": number;
    "longitude": number;
    "accuracyMetres": number;
    "capturedAt": string;
  };
    "AssertionInput": {
    "id": string;
    "clientDataJSON": string;
    "authenticatorData": string;
    "signature": string;
    "userHandle"?: string;
  };
    "AttemptInput": {
    "clientRequestId": string;
    "action": "CHECK_IN" | "CHECK_OUT";
    "credential": {
    "method": "QR";
    "token": string;
  } | {
    "method": "PIN";
    "workplaceId": string;
    "pin": string;
  };
    "location": components['schemas']["Location"];
    "assertion"?: components['schemas']["AssertionInput"];
  };
    "AttendanceScheduleDayResponse": {
    "dayOfWeek": number;
    "isRestDay": boolean;
    "startTime": string | null;
    "endTime": string | null;
    "endsNextDay": boolean;
  };
    "AttendanceOrganisationContextResponse": {
    "attendanceSecurity": "optional" | "required" | "required_non_backup";
    "id": string;
    "name": string;
    "slug": string;
    "timezone": string;
    "pinLength": 5;
    "allowPinEntry": boolean;
  };
    "CredentialStatusSummary": {
    "id": string;
    "attendanceDeviceId": string;
    "organisationId": string;
    "employeeId": string;
    "createdAt": string;
    "status": string;
    "backupEligible": boolean;
    "backedUp": boolean;
    "approvedAt": string | null;
    "approvedBy": string | null;
    "revokedAt": string | null;
    "revocationReason": string | null;
    "lastVerifiedAt": string | null;
  };
    "DeviceRegistrationStatusResponse": {
    "automaticAvailable"?: boolean;
    "status": "registered" | "pending" | "required" | "revoked";
    "detail": "not_registered" | "pending_registration" | "pending_approval" | "registered_and_approved" | "revoked" | "replacement_required";
    "policy": "optional" | "required" | "required_non_backup";
    "deviceRequired": boolean;
    "canClockInWithDevice": boolean;
    "approvedDeviceReference": string | null;
    "revocationReason": string | null;
  };
    "ClockInEligibilityResponse": {
    "eligible": boolean;
    "action": "CHECK_IN" | "CHECK_OUT" | null;
    "code": string | null;
    "message": string | null;
    "windowOpensAt": string | null;
    "windowClosesAt": string | null;
  };
    "AttendanceContextResponse": {
    "date": string;
    "records": Array<components['schemas']["AttendanceRecordResponse"]>;
    "openSession": components['schemas']["AttendanceRecordResponse"] | null;
    "employee": components['schemas']["EmployeeResponse"];
    "workplace": components['schemas']["WorkplaceResponse"] | null;
    "schedule": components['schemas']["ScheduleResponse"] | null;
    "scheduleDay": components['schemas']["AttendanceScheduleDayResponse"] | null;
    "organisation": components['schemas']["AttendanceOrganisationContextResponse"];
    "credentials": Array<components['schemas']["CredentialStatusSummary"]>;
    "deviceRegistration": components['schemas']["DeviceRegistrationStatusResponse"];
    "clockInEligibility": components['schemas']["ClockInEligibilityResponse"];
  };
    "AttendanceAttemptListItemResponse": {
    "id": string;
    "organisationId": string;
    "employeeId": string;
    "workplaceId": string | null;
    "serverReceivedAt": string;
    "at": string;
    "action": "check_in" | "check_out";
    "rejectionReason": string | null;
    "reason": string | null;
    "distanceMeters": number | null;
  };
    "SecurityPolicy": {
    "registrationMode"?: "automatic" | "supervised";
    "attendanceSecurity": "optional" | "required" | "required_non_backup";
  };
    "ManagerPermission": {
    "manageAttendanceCredentials": boolean;
  };
    "PersonalCredentialStatus": {
    "id": string;
    "organisationId": string;
    "attendanceDeviceId": string;
    "employeeId": string;
    "status": "pending" | "approved" | "rejected" | "revoked";
    "backupEligible": boolean;
    "backedUp": boolean;
    "createdAt": string;
    "approvedAt": string | null;
    "approvedBy": string | null;
    "lastVerifiedAt": string | null;
    "revokedAt": string | null;
    "revocationReason": string | null;
  };
    "SupervisionConfirmation": {
    "identityVerified": true;
    "replaceExisting"?: boolean;
  };
    "RegistrationCodeResponse": {
    "registrationCode": string;
    "expiresAt": string;
  };
    "CredentialDescriptor": {
    "type": "public-key";
    "id": string;
  };
    "RegistrationOptions": {
    "challenge": string;
    "timeout": number;
    "rp"?: {
    "name": string;
    "id": string;
  };
    "user"?: {
    "name": string;
    "id": string;
    "displayName": string;
  };
    "pubKeyCredParams": Array<{
    "type": string;
    "alg": number;
  }>;
    "attestation": "none";
    "authenticatorSelection"?: {
    "userVerification": "required";
  };
    "hints": Array<"client-device">;
    "excludeCredentials": Array<components['schemas']["CredentialDescriptor"]>;
  };
    "RegistrationCodeInput": {
    "registrationCode": string;
  };
    "RegistrationInput": {
    "id": string;
    "clientDataJSON": string;
    "attestationObject": string;
  };
    "CredentialDecision": {
    "decision": "approve" | "reject" | "revoke";
    "reason"?: "lost" | "damaged" | "compromised" | "employer_decision";
  };
    "CheckInStartInput": {
    "clientRequestId": string;
    "action": "CHECK_IN" | "CHECK_OUT";
    "credential": {
    "method": "QR";
    "token": string;
  } | {
    "method": "PIN";
    "workplaceId": string;
    "pin": string;
  };
  };
    "CheckInStartResponse": {
    "startedAt": string;
  };
    "AssertionRequest": {
    "clientRequestId": string;
    "action": "CHECK_IN" | "CHECK_OUT";
    "credential": {
    "method": "QR";
    "token": string;
  } | {
    "method": "PIN";
    "workplaceId": string;
    "pin": string;
  };
    "location": components['schemas']["Location"];
  };
    "AssertionOptions": {
    "challenge": string;
    "rpId": string;
    "timeout": number;
    "userVerification": "required";
    "allowCredentials": Array<components['schemas']["CredentialDescriptor"]>;
  };
    "ReviewIndicator": {
    "employeeId": string;
    "indicator": "replacements" | "replacement_requests" | "registration_denials" | "verification_failures" | "revoked_key_presented" | "workplace_denials" | "rapid_transition";
    "count": number;
  };
    "CorrectionHistoryItemResponse": {
    "action": string;
    "at": string;
    "actorName": string;
    "note"?: string | null;
  };
    "CorrectionResponse": {
    "id": string;
    "organisationId": string;
    "employeeId": string;
    "workplaceId": string;
    "plannedShiftId": string;
    "attendanceSessionId": string | null;
    "priorVersion": number;
    "originalCheckInAt": string | null;
    "originalCheckOutAt": string | null;
    "requestedBy": string;
    "type": string;
    "proposedCheckInAt": string | null;
    "proposedCheckOutAt": string | null;
    "reason": string;
    "status": "pending" | "approved" | "rejected";
    "reviewedBy": string | null;
    "reviewComment": string | null;
    "reviewedAt": string | null;
    "createdAt": string;
    "date": string;
    "submittedAt": string;
    "clientRequestId": string | null;
    "proposedCheckIn"?: string;
    "proposedCheckOut"?: string;
    "history": Array<components['schemas']["CorrectionHistoryItemResponse"]>;
  };
    "Submit": {
    "date": string;
    "type": "missed_check_in" | "missed_check_out" | "connection_failed" | "location_unverified" | "incorrect_record" | "credential_exception";
    "reason": string;
    "supportingInfo"?: string;
    "proposedCheckIn"?: string;
    "proposedCheckOut"?: string;
    "clientRequestId"?: string;
  };
    "Review": {
    "decision": "approved" | "rejected";
    "note"?: string;
  };
    "DashboardSummaryResponse": {
    "expected": number;
    "checkedIn": number;
    "onTime": number;
    "late": number;
    "absent": number;
    "overdue": number;
    "notYet": number;
    "working": number;
    "incomplete": number;
    "checkedOut": number;
    "grossDurationSeconds": number | null;
    "attendancePercent": number | null;
    "punctualityPercent": number | null;
  };
    "DashboardRangeResponse": {
    "from": string;
    "to": string;
    "timezone": string;
  };
    "WorkforceWorkplaceDistributionResponse": {
    "workplaceId": string | null;
    "workplaceName": string;
    "total": number;
    "active": number;
    "invited": number;
    "awaitingActivation": number;
    "deactivated": number;
  };
    "WorkforceAnalyticsResponse": {
    "total": number;
    "active": number;
    "invited": number;
    "awaitingActivation": number;
    "deactivated": number;
    "byWorkplace": Array<components['schemas']["WorkforceWorkplaceDistributionResponse"]>;
  };
    "AttendanceAnalyticsResponse": {
    "expected": number;
    "checkedIn": number;
    "onTime": number;
    "late": number;
    "absent": number;
    "overdue": number;
    "notYet": number;
    "working": number;
    "incomplete": number;
    "checkedOut": number;
    "grossDurationSeconds": number | null;
    "attendancePercent": number | null;
    "punctualityPercent": number | null;
    "scheduledEmployees": number;
    "presentEmployees": number;
    "absentEmployees": number;
    "lateEmployees": number;
    "missingClockOuts": number;
    "missingClockOutEmployees": number;
  };
    "AttendanceTrendBucketResponse": {
    "expected": number;
    "checkedIn": number;
    "onTime": number;
    "late": number;
    "absent": number;
    "overdue": number;
    "notYet": number;
    "working": number;
    "incomplete": number;
    "checkedOut": number;
    "grossDurationSeconds": number | null;
    "attendancePercent": number | null;
    "punctualityPercent": number | null;
    "period": string;
    "from": string;
    "to": string;
    "absentPercent": number | null;
    "latePercent": number | null;
    "completedHours": number | null;
    "averageCompletedHours": number | null;
  };
    "AttendanceTrendsCollectionResponse": {
    "daily": Array<components['schemas']["AttendanceTrendBucketResponse"]>;
    "weekly": Array<components['schemas']["AttendanceTrendBucketResponse"]>;
    "monthly": Array<components['schemas']["AttendanceTrendBucketResponse"]>;
  };
    "WorkingHoursEmployeeResponse": {
    "completedSessions": number;
    "incompleteSessions": number;
    "openSessions": number;
    "totalCompletedSeconds": number | null;
    "totalCompletedHours": number | null;
    "averageCompletedSeconds": number | null;
    "averageCompletedHours": number | null;
    "employeeId": string;
    "employeeCode": string;
    "fullName": string;
  };
    "WorkingHoursWorkplaceResponse": {
    "completedSessions": number;
    "incompleteSessions": number;
    "openSessions": number;
    "totalCompletedSeconds": number | null;
    "totalCompletedHours": number | null;
    "averageCompletedSeconds": number | null;
    "averageCompletedHours": number | null;
    "workplaceId": string;
    "workplaceName": string;
  };
    "WorkingHoursAnalyticsResponse": {
    "completedSessions": number;
    "incompleteSessions": number;
    "openSessions": number;
    "totalCompletedSeconds": number | null;
    "totalCompletedHours": number | null;
    "averageCompletedSeconds": number | null;
    "averageCompletedHours": number | null;
    "byEmployee": Array<components['schemas']["WorkingHoursEmployeeResponse"]>;
    "byWorkplace": Array<components['schemas']["WorkingHoursWorkplaceResponse"]>;
  };
    "DashboardAnalyticsResponse": {
    "range": components['schemas']["DashboardRangeResponse"];
    "workforce": components['schemas']["WorkforceAnalyticsResponse"];
    "attendance": components['schemas']["AttendanceAnalyticsResponse"];
    "trends": components['schemas']["AttendanceTrendsCollectionResponse"];
    "workingHours": components['schemas']["WorkingHoursAnalyticsResponse"];
  };
    "DashboardTrendResponse": {
    "expected": number;
    "checkedIn": number;
    "onTime": number;
    "late": number;
    "absent": number;
    "overdue": number;
    "notYet": number;
    "working": number;
    "incomplete": number;
    "checkedOut": number;
    "grossDurationSeconds": number | null;
    "attendancePercent": number | null;
    "punctualityPercent": number | null;
    "date": string;
    "workplaceId": string;
  };
    "SubscriptionResponse": {
    "organisationId": string;
    "planId": string;
    "status": "trialing" | "active" | "suspended" | "cancelled" | "expired";
    "trialEndsAt": string | null;
    "currentPeriodEnd": string | null;
    "activeEmployees": number;
    "employeeLimitEnforced": boolean;
  };
    "PaymentResponse": {
    "id": string;
    "organisationId": string;
    "organisationName": string;
    "planId": string;
    "amount": number;
    "method": "bank_transfer" | "mobile_money_manual";
    "reference": string;
    "status": "awaiting_confirmation" | "confirmed" | "rejected";
    "submittedAt": string;
    "reviewedAt": string | null;
  };
    "PaymentInput": {
    "planId": string;
    "method": "bank_transfer" | "mobile_money_manual";
    "reference": string;
  };
    "NotificationResponse": {
    "id": string;
    "organisationId": string;
    "membershipId": string;
    "workplaceId": string | null;
    "correctionId"?: string;
    "outboxId": string;
    "kind": string;
    "title": string;
    "body": string;
    "createdAt": string;
    "readAt": string | null;
  };
    "ReadInput": {
    "ids": Array<string> | "all";
  };
    "PlatformOrganisationResponse": {
    "id": string;
    "name": string;
    "slug": string;
    "contactEmail": string;
    "registeredAt": string;
    "trialEndsAt": string | null;
    "planId": string;
    "status": string;
    "employeeCount": number;
  };
    "Manage": {
    "status"?: "active" | "trial" | "suspended" | "cancelled";
    "planId"?: string;
    "trialEndsAt"?: string;
  };
    "Settlement": {
    "decision": "confirmed" | "rejected";
  };
    "PlatformHealthServiceResponse": {
    "id": string;
    "name": string;
    "state": "operational";
  };
    "PlatformHealthResponse": {
    "checkedAt": string;
    "services": Array<components['schemas']["PlatformHealthServiceResponse"]>;
  };
    "PlatformAdminResponse": {
    "id": string;
    "userId": string;
    "email": string;
    "fullName": string;
    "userStatus": "PENDING" | "ACTIVE" | "INACTIVE";
    "status": "PENDING_ENROLMENT" | "ACTIVE" | "SUSPENDED" | "REVOKED";
    "mfaEnrolled": boolean;
    "createdAt": string;
    "activatedAt": string | null;
    "revokedAt": string | null;
    "lastLoginAt": string | null;
  };
    "AdminStatusInput": {
    "status": "ACTIVE" | "SUSPENDED" | "REVOKED";
  };
    "PlatformAdminInvitationResponse": {
    "id": string;
    "email": string;
    "fullName": string;
    "kind": "bootstrap" | "invite";
    "status": "pending" | "accepted" | "revoked" | "expired";
    "expiresAt": string;
    "acceptedAt": string | null;
    "revokedAt": string | null;
    "emailVerifiedAt": string | null;
    "createdAt": string;
  };
    "AdminInviteInput": {
    "email": string;
    "fullName": string;
  };
    "PlatformAuthAuditResponse": {
    "id": string;
    "userId": string | null;
    "actorUserId": string | null;
    "targetUserId": string | null;
    "action": string;
    "metadata": {
    [key: string]: unknown;
  } | null;
    "createdAt": string;
  };
    "PlatformMailFailureSummaryResponse": {
    "id": string;
    "kind": string;
    "status": "temporary_failure" | "permanent_failure" | "exhausted";
    "attempts": number;
    "reason": string | null;
    "lastAttemptAt": string | null;
    "nextRetryAt": string | null;
  };
    "PlatformMailStatusResponse": {
    "queued": number;
    "sending": number;
    "accepted": number;
    "temporaryFailure": number;
    "permanentFailure": number;
    "exhausted": number;
    "providerAcceptanceOnly": boolean;
    "confirmedDeliverySupported": boolean;
    "recentFailures": Array<components['schemas']["PlatformMailFailureSummaryResponse"]>;
  };
    "ExportCreatedResponse": {
    "id": string;
  };
    "ExportLinkResponse": {
    "url": string;
  };
    "CopilotStatusResponse": {
    "enabled": boolean;
  };
    "CopilotMessageInput": {
    "message": string;
    "organisation"?: string;
    "context"?: string;
  };
    "CopilotReply": {
    "text": string;
    "confirmationToken"?: string;
    "preview"?: Array<string>;
    "workspaceSlug"?: string;
  };
    "CopilotDecisionInput": {
    "confirmationToken": string;
  };
  };
}

export interface operations {
  "HealthController_live": {
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["HealthResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "HealthController_ready": {
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["HealthResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AuthController_register": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["RegisterInput"];
      };
    };
    responses: {
      "202": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AuthController_login": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["LoginInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["AuthDescriptionResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AuthController_me": {
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["AuthDescriptionResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AuthController_profile": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["ProfileInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["SafeUserResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AuthController_renew": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AuthController_logout": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AuthController_deactivate": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["PasswordInput"];
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AuthController_recover": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["EmailInput"];
      };
    };
    responses: {
      "202": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AuthController_reset": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["ConsumeToken"];
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AuthController_activate": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["ConsumeToken"];
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformAuthController_login": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["AdminLoginInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["SafeUserResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformAuthController_me": {
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["SafeUserResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformAuthController_logout": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformAuthController_previewInvitation": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["AdminInviteTokenInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["PlatformAdminInvitationPreviewResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformAuthController_enrolInvitation": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["AdminEnrolInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["PlatformAdminEnrolmentResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformAuthController_activateInvitation": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["AdminActivateInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["PlatformAdminActivatedResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformAuthController_recover": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["EmailInput"];
      };
    };
    responses: {
      "202": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformAuthController_reset": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["AdminResetPasswordInput"];
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "OrganisationsController_list": {
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["MembershipResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "OrganisationsController_create": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["CreateOrg"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["OrganisationResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "OrganisationsController_detail[0]": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["WorkspaceDetailResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "OrganisationsController_edit": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["EditOrg"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["WorkspaceDetailResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "OrganisationsController_detail[1]": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["WorkspaceDetailResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "OrganisationsController_advance": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["StepInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["WorkspaceDetailResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "OrganisationsController_logs": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["AuditLogResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlansController_plans": {
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["PlanResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkplaceController_list": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["WorkplaceResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkplaceController_create": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["CreateWorkplaceInput"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["WorkplaceResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkplaceController_detail": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["WorkplaceResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkplaceController_update": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["WorkplaceInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["WorkplaceResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkplaceController_remove": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkplaceController_reveal": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["RevealPinInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["RevealPinResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkplaceController_rotate": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
        "kind": "qr" | "pin" | "both";
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["WorkplaceResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "EmployeeController_list": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["EmployeeResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "EmployeeController_create": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["EmployeeInput"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["EmployeeResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "EmployeeController_detail": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["EmployeeResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "EmployeeController_update": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["EmployeeInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["EmployeeResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "EmployeeController_remove": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "EmployeeController_status": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["StatusInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["EmployeeResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "EmployeeController_invitationStatus": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["InvitationStatusResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "EmployeeController_invite": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "EmployeeController_share": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["ActivationLinkResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "InvitationController_preview": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["InviteToken"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["InvitationPreviewResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "InvitationController_accept": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["AcceptInvite"];
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "SchedulesController_list": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["ScheduleResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "SchedulesController_create": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["ScheduleInput"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["ScheduleResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "SchedulesController_update": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["ScheduleInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["ScheduleResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "SchedulesController_archive": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "200": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceController_submit": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["AttemptInput"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["AcceptedAttendanceReceiptResponse"] | components['schemas']["RejectedAttendanceReceiptResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceController_byRequest": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["AcceptedAttendanceReceiptResponse"] | components['schemas']["RejectedAttendanceReceiptResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceController_byId": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["AcceptedAttendanceReceiptResponse"] | components['schemas']["RejectedAttendanceReceiptResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceController_context": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["AttendanceContextResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceController_history": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["AttendanceRecordResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceController_rows[0]": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["AttendanceRecordResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceController_rows[1]": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["AttendanceRecordResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceController_rows[2]": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["AttendanceRecordResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceController_rows[3]": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["AttendanceRecordResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceController_attempts": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["AttendanceAttemptListItemResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_readPolicy": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["SecurityPolicy"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_policy": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["SecurityPolicy"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["SecurityPolicy"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_manager": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["ManagerPermission"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["ManagerPermission"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_status": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["DeviceRegistrationStatusResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_mine": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["PersonalCredentialStatus"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_directory": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["PersonalCredentialStatus"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_generate": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["SupervisionConfirmation"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["RegistrationCodeResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_cancel": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_replacement": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_automatic": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["RegistrationOptions"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_start": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["RegistrationCodeInput"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["RegistrationOptions"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_finish": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["RegistrationInput"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["PersonalCredentialStatus"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_review": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["CredentialDecision"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["PersonalCredentialStatus"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_begin": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["CheckInStartInput"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["CheckInStartResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_assertion": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["AssertionRequest"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["AssertionOptions"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "AttendanceSecurityController_indicators": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["ReviewIndicator"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "CorrectionsController_list": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["CorrectionResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "CorrectionsController_create": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "idempotency-key": string;
        "Idempotency-Key"?: string;
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["Submit"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["CorrectionResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "CorrectionsController_mine": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["CorrectionResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "CorrectionsController_review": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["Review"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["CorrectionResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "ReportsController_total": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["DashboardSummaryResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "ReportsController_analytics": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["DashboardAnalyticsResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "ReportsController_trends[0]": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["DashboardTrendResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "ReportsController_trends[1]": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["DashboardTrendResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "ReportsController_trends[2]": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["DashboardTrendResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "ReportsController_export": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
    };
    responses: {
      "200": {
        content: {
          "text/csv": string;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkspaceOperations_subscription": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["SubscriptionResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkspaceOperations_list": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["PaymentResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkspaceOperations_submit": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["PaymentInput"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["PaymentResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkspaceOperations_notifications": {
    parameters?: {
      path: {
        "org": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["NotificationResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "WorkspaceOperations_mark": {
    parameters?: {
      path: {
        "org": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["ReadInput"];
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_orgs": {
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["PlatformOrganisationResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_edit": {
    parameters?: {
      path: {
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["Manage"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["PlatformOrganisationResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_list": {
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["PaymentResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_review": {
    parameters?: {
      path: {
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["Settlement"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["PaymentResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_health": {
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["PlatformHealthResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_listAdmins": {
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["PlatformAdminResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_updateAdminStatus": {
    parameters?: {
      path: {
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["AdminStatusInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["PlatformAdminResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_revokeAdminSessions": {
    parameters?: {
      path: {
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_listAdminInvitations": {
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["PlatformAdminInvitationResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_inviteAdmin": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["AdminInviteInput"];
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["PlatformAdminInvitationResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_resendAdminInvitation": {
    parameters?: {
      path: {
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["PlatformAdminInvitationResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_revokeAdminInvitation": {
    parameters?: {
      path: {
        "id": string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "204": { content?: never; };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_auditLogs": {
    responses: {
      "200": {
        content: {
          "application/json": Array<components['schemas']["PlatformAuthAuditResponse"]>;
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "PlatformController_mailStatus": {
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["PlatformMailStatusResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "StorageController_export": {
    parameters?: {
      path: {
        "org": string;
      };
      query: {
        "from": string;
        "to": string;
        "workplaceId"?: string;
        "employeeId"?: string;
      };
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    responses: {
      "201": {
        content: {
          "application/json": components['schemas']["ExportCreatedResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "StorageController_download": {
    parameters?: {
      path: {
        "org": string;
        "id": string;
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["ExportLinkResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "CopilotController_status": {
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["CopilotStatusResponse"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "CopilotController_message": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["CopilotMessageInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["CopilotReply"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "CopilotController_confirm": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["CopilotDecisionInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["CopilotReply"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
  "CopilotController_cancel": {
    parameters?: {
      header: {
        "X-Nthawi-Request": "1";
      };
    };
    requestBody: {
      content: {
        "application/json": components['schemas']["CopilotDecisionInput"];
      };
    };
    responses: {
      "200": {
        content: {
          "application/json": components['schemas']["CopilotReply"];
        };
      };
      "400": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "401": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "403": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "404": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "408": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "409": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "413": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "429": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "500": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "503": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
      "504": {
        content: {
          "application/json": components['schemas']["ApiErrorResponse"];
        };
      };
    };
  };
}

export interface paths {
  "/api/v1/health/live": {
    get: operations["HealthController_live"];
  };
  "/api/v1/health/ready": {
    get: operations["HealthController_ready"];
  };
  "/api/v1/auth/register": {
    post: operations["AuthController_register"];
  };
  "/api/v1/auth/login": {
    post: operations["AuthController_login"];
  };
  "/api/v1/auth/me": {
    get: operations["AuthController_me"];
    patch: operations["AuthController_profile"];
  };
  "/api/v1/auth/renew": {
    post: operations["AuthController_renew"];
  };
  "/api/v1/auth/logout": {
    post: operations["AuthController_logout"];
  };
  "/api/v1/auth/deactivate": {
    post: operations["AuthController_deactivate"];
  };
  "/api/v1/auth/forgot-password": {
    post: operations["AuthController_recover"];
  };
  "/api/v1/auth/reset-password": {
    post: operations["AuthController_reset"];
  };
  "/api/v1/auth/verify-email": {
    post: operations["AuthController_activate"];
  };
  "/api/v1/platform/auth/login": {
    post: operations["PlatformAuthController_login"];
  };
  "/api/v1/platform/auth/me": {
    get: operations["PlatformAuthController_me"];
  };
  "/api/v1/platform/auth/logout": {
    post: operations["PlatformAuthController_logout"];
  };
  "/api/v1/platform/auth/invitations/preview": {
    post: operations["PlatformAuthController_previewInvitation"];
  };
  "/api/v1/platform/auth/invitations/enrol": {
    post: operations["PlatformAuthController_enrolInvitation"];
  };
  "/api/v1/platform/auth/invitations/activate": {
    post: operations["PlatformAuthController_activateInvitation"];
  };
  "/api/v1/platform/auth/forgot-password": {
    post: operations["PlatformAuthController_recover"];
  };
  "/api/v1/platform/auth/reset-password": {
    post: operations["PlatformAuthController_reset"];
  };
  "/api/v1/organisations": {
    get: operations["OrganisationsController_list"];
    post: operations["OrganisationsController_create"];
  };
  "/api/v1/organisations/{org}": {
    get: operations["OrganisationsController_detail[0]"];
    patch: operations["OrganisationsController_edit"];
  };
  "/api/v1/organisations/{org}/onboarding": {
    get: operations["OrganisationsController_detail[1]"];
    patch: operations["OrganisationsController_advance"];
  };
  "/api/v1/organisations/{org}/audit-logs": {
    get: operations["OrganisationsController_logs"];
  };
  "/api/v1/plans": {
    get: operations["PlansController_plans"];
  };
  "/api/v1/organisations/{org}/workplaces": {
    get: operations["WorkplaceController_list"];
    post: operations["WorkplaceController_create"];
  };
  "/api/v1/organisations/{org}/workplaces/{id}": {
    get: operations["WorkplaceController_detail"];
    put: operations["WorkplaceController_update"];
    delete: operations["WorkplaceController_remove"];
  };
  "/api/v1/organisations/{org}/workplaces/{id}/reveal-pin": {
    post: operations["WorkplaceController_reveal"];
  };
  "/api/v1/organisations/{org}/workplaces/{id}/credentials/{kind}": {
    post: operations["WorkplaceController_rotate"];
  };
  "/api/v1/organisations/{org}/employees": {
    get: operations["EmployeeController_list"];
    post: operations["EmployeeController_create"];
  };
  "/api/v1/organisations/{org}/employees/{id}": {
    get: operations["EmployeeController_detail"];
    put: operations["EmployeeController_update"];
    delete: operations["EmployeeController_remove"];
  };
  "/api/v1/organisations/{org}/employees/{id}/status": {
    patch: operations["EmployeeController_status"];
  };
  "/api/v1/organisations/{org}/employees/{id}/invitation": {
    get: operations["EmployeeController_invitationStatus"];
    post: operations["EmployeeController_invite"];
  };
  "/api/v1/organisations/{org}/employees/{id}/activation-link": {
    post: operations["EmployeeController_share"];
  };
  "/api/v1/auth/invitation": {
    post: operations["InvitationController_preview"];
  };
  "/api/v1/auth/accept-invitation": {
    post: operations["InvitationController_accept"];
  };
  "/api/v1/organisations/{org}/schedules": {
    get: operations["SchedulesController_list"];
    post: operations["SchedulesController_create"];
  };
  "/api/v1/organisations/{org}/schedules/{id}": {
    put: operations["SchedulesController_update"];
    delete: operations["SchedulesController_archive"];
  };
  "/api/v1/organisations/{org}/attendance/attempts": {
    post: operations["AttendanceController_submit"];
  };
  "/api/v1/organisations/{org}/attendance/attempts/by-request/{id}": {
    get: operations["AttendanceController_byRequest"];
  };
  "/api/v1/organisations/{org}/attendance/attempts/{id}": {
    get: operations["AttendanceController_byId"];
  };
  "/api/v1/organisations/{org}/attendance/me/today": {
    get: operations["AttendanceController_context"];
  };
  "/api/v1/organisations/{org}/attendance/me/history": {
    get: operations["AttendanceController_history"];
  };
  "/api/v1/organisations/{org}/attendance": {
    get: operations["AttendanceController_rows[0]"];
  };
  "/api/v1/organisations/{org}/attendance/live": {
    get: operations["AttendanceController_rows[1]"];
  };
  "/api/v1/organisations/{org}/attendance/records": {
    get: operations["AttendanceController_rows[2]"];
  };
  "/api/v1/organisations/{org}/timesheets": {
    get: operations["AttendanceController_rows[3]"];
  };
  "/api/v1/organisations/{org}/attendance-attempts": {
    get: operations["AttendanceController_attempts"];
  };
  "/api/v1/organisations/{org}/attendance/security/policy": {
    get: operations["AttendanceSecurityController_readPolicy"];
    put: operations["AttendanceSecurityController_policy"];
  };
  "/api/v1/organisations/{org}/attendance/security/managers/{id}": {
    put: operations["AttendanceSecurityController_manager"];
  };
  "/api/v1/organisations/{org}/attendance/security/status": {
    get: operations["AttendanceSecurityController_status"];
  };
  "/api/v1/organisations/{org}/attendance/security/me": {
    get: operations["AttendanceSecurityController_mine"];
  };
  "/api/v1/organisations/{org}/attendance/security/credentials": {
    get: operations["AttendanceSecurityController_directory"];
  };
  "/api/v1/organisations/{org}/attendance/security/employees/{id}/registration-code": {
    post: operations["AttendanceSecurityController_generate"];
    delete: operations["AttendanceSecurityController_cancel"];
  };
  "/api/v1/organisations/{org}/attendance/security/replacement-requests": {
    post: operations["AttendanceSecurityController_replacement"];
  };
  "/api/v1/organisations/{org}/attendance/security/registration/automatic": {
    post: operations["AttendanceSecurityController_automatic"];
  };
  "/api/v1/organisations/{org}/attendance/security/registration/options": {
    post: operations["AttendanceSecurityController_start"];
  };
  "/api/v1/organisations/{org}/attendance/security/registration": {
    post: operations["AttendanceSecurityController_finish"];
  };
  "/api/v1/organisations/{org}/attendance/security/credentials/{id}/review": {
    post: operations["AttendanceSecurityController_review"];
  };
  "/api/v1/organisations/{org}/attendance/security/check-in/start": {
    post: operations["AttendanceSecurityController_begin"];
  };
  "/api/v1/organisations/{org}/attendance/security/assertion/options": {
    post: operations["AttendanceSecurityController_assertion"];
  };
  "/api/v1/organisations/{org}/attendance/security/indicators": {
    get: operations["AttendanceSecurityController_indicators"];
  };
  "/api/v1/organisations/{org}/corrections": {
    get: operations["CorrectionsController_list"];
    post: operations["CorrectionsController_create"];
  };
  "/api/v1/organisations/{org}/corrections/me": {
    get: operations["CorrectionsController_mine"];
  };
  "/api/v1/organisations/{org}/corrections/{id}/review": {
    post: operations["CorrectionsController_review"];
  };
  "/api/v1/organisations/{org}/dashboard/summary": {
    get: operations["ReportsController_total"];
  };
  "/api/v1/organisations/{org}/dashboard/analytics": {
    get: operations["ReportsController_analytics"];
  };
  "/api/v1/organisations/{org}/reports/attendance": {
    get: operations["ReportsController_trends[0]"];
  };
  "/api/v1/organisations/{org}/reports/punctuality": {
    get: operations["ReportsController_trends[1]"];
  };
  "/api/v1/organisations/{org}/reports/working-hours": {
    get: operations["ReportsController_trends[2]"];
  };
  "/api/v1/organisations/{org}/reports/export": {
    get: operations["ReportsController_export"];
  };
  "/api/v1/organisations/{org}/subscription": {
    get: operations["WorkspaceOperations_subscription"];
  };
  "/api/v1/organisations/{org}/payments": {
    get: operations["WorkspaceOperations_list"];
    post: operations["WorkspaceOperations_submit"];
  };
  "/api/v1/organisations/{org}/notifications": {
    get: operations["WorkspaceOperations_notifications"];
  };
  "/api/v1/organisations/{org}/notifications/read": {
    post: operations["WorkspaceOperations_mark"];
  };
  "/api/v1/platform/organisations": {
    get: operations["PlatformController_orgs"];
  };
  "/api/v1/platform/organisations/{id}": {
    patch: operations["PlatformController_edit"];
  };
  "/api/v1/platform/payments": {
    get: operations["PlatformController_list"];
  };
  "/api/v1/platform/payments/{id}/review": {
    post: operations["PlatformController_review"];
  };
  "/api/v1/platform/health": {
    get: operations["PlatformController_health"];
  };
  "/api/v1/platform/admins": {
    get: operations["PlatformController_listAdmins"];
  };
  "/api/v1/platform/admins/{id}/status": {
    patch: operations["PlatformController_updateAdminStatus"];
  };
  "/api/v1/platform/admins/{id}/revoke-sessions": {
    post: operations["PlatformController_revokeAdminSessions"];
  };
  "/api/v1/platform/admins/invitations": {
    get: operations["PlatformController_listAdminInvitations"];
    post: operations["PlatformController_inviteAdmin"];
  };
  "/api/v1/platform/admins/invitations/{id}/resend": {
    post: operations["PlatformController_resendAdminInvitation"];
  };
  "/api/v1/platform/admins/invitations/{id}": {
    delete: operations["PlatformController_revokeAdminInvitation"];
  };
  "/api/v1/platform/audit-logs": {
    get: operations["PlatformController_auditLogs"];
  };
  "/api/v1/platform/mail/status": {
    get: operations["PlatformController_mailStatus"];
  };
  "/api/v1/organisations/{org}/exports": {
    post: operations["StorageController_export"];
  };
  "/api/v1/organisations/{org}/exports/{id}": {
    get: operations["StorageController_download"];
  };
  "/api/v1/copilot/status": {
    get: operations["CopilotController_status"];
  };
  "/api/v1/copilot/message": {
    post: operations["CopilotController_message"];
  };
  "/api/v1/copilot/confirm": {
    post: operations["CopilotController_confirm"];
  };
  "/api/v1/copilot/cancel": {
    post: operations["CopilotController_cancel"];
  };
}

export type ApiPath = keyof paths;
export type OperationId = keyof operations;
