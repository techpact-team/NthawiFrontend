export type ID = string
/** Calendar date in the organisation's timezone, `YYYY-MM-DD`. */
export type ISODate = string
/** Instant in UTC, ISO 8601. */
export type ISODateTime = string
/** Wall-clock time in the organisation's timezone, `HH:mm`. */
export type TimeOfDay = string

/* ── Identity and tenancy ─────────────────────────────────────────────── */

export type OrgRole = 'owner' | 'supervisor' | 'employee'

export interface User {
  id: ID
  fullName: string
  email: string
  phone?: string
}

export interface Membership {
  organisationId: ID
  organisationSlug: string
  organisationName: string
  role: OrgRole
  /** Present when the member also clocks attendance. */
  employeeId?: ID
  /** Supervisors only: the workplaces they are allowed to see. */
  workplaceIds?: ID[]
}

export interface Session {
  user: User
  platformAdmin: boolean
  memberships: Membership[]
}

export type OnboardingStep =
  | 'organisation'
  | 'workplace'
  | 'hours'
  | 'employees'
  | 'qr'
  | 'done'

export interface OrganisationSettings {
  pinLength: number
  allowPinEntry: boolean | null
  /** Readings less precise than this are rejected and the employee is asked to retry. */
  minGpsAccuracyMeters: number | null
  notifyLateArrivals: boolean | null
  notifyMissedCheckouts: boolean | null
  notifyCorrectionRequests: boolean | null
  dailySummaryEmail: boolean | null
}

export interface AuditLogEntry {
  id: ID
  organisationId: ID
  actorUserId: ID | null
  action: string
  resourceId: ID
  createdAt: ISODateTime
}

export interface Organisation {
  registrationMode?: 'automatic' | 'supervised'
  attendanceSecurity?: import('@/lib/attendance/security').SecurityPolicy
  id: ID
  slug: string
  name: string
  industry?: string
  timezone: string
  country?: string | null
  contactEmail: string
  contactPhone?: string
  createdAt: ISODateTime
  onboardingStep: OnboardingStep
  settings: OrganisationSettings
}

/* ── Workforce ────────────────────────────────────────────────────────── */

export interface WorkplaceCredentials {
  qrToken: string
  pin?: string
  updatedAt: ISODateTime
}

export interface WorkplaceSummary {
  id: ID
  name: string
  address: string
  latitude: number
  longitude: number
  radiusMeters: number
  maxAccuracyMetres?: number
  geofenceEnabled: boolean
  timezone?: string
}

export interface Workplace extends WorkplaceSummary {
  locationSource?: LocationSource | null
  locationAccuracyMetres?: number | null
  locationCapturedAt?: string | null
  locationConfirmedAt?: string | null
  locationConfirmedBy?: ID | null
  organisationId: ID
  status: 'active' | 'inactive'
  createdAt: ISODateTime
  /** Only returned to organisation owners. */
  credentials: WorkplaceCredentials | null
}

/** 0 = Sunday … 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

type ApiSchemas = import('@/docs/contracts/v1/api-types').components['schemas']

export interface Schedule {
  id: ID
  organisationId: ID
  name: string
  days: Weekday[]
  workingDays?: ApiSchemas['ScheduleWorkingDayResponse'][]
  startTime: TimeOfDay
  /** An end time at or before the start time means the shift ends the next day. */
  endTime: TimeOfDay
  graceMinutes: number
  breakMinutes: number
  /** Flexible schedules record presence without judging lateness. */
  flexible: boolean
}

export type EmployeeStatus = 'active' | 'invited' | 'deactivated' | 'removed'
export type EmployeeRole = 'employee' | 'supervisor'

export interface EmployeeInvitationStatus {
  status: 'not_invited' | 'pending' | 'accepted' | 'revoked' | 'expired'
  expiresAt: ISODateTime | null
  validityHours: number
  lastSendingAttemptAt: ISODateTime | null
  deliveryStatus:
    | 'not_sent'
    | 'queued'
    | 'sending'
    | 'temporary_failure'
    | 'permanent_failure'
    | 'exhausted'
    | 'accepted'
  attempts: number
  providerAccepted: boolean
  confirmedDelivery: boolean
  failureReason: string | null
  resendPermitted: boolean
}

export type DeviceRegistrationStatus = 'registered' | 'pending' | 'required' | 'revoked'

export interface DeviceRegistrationSummary {
  automaticAvailable?: boolean
  status: DeviceRegistrationStatus
  detail: NonNullable<ApiSchemas['EmployeeResponse']['attendanceRegistrationState']>
  policy: 'optional' | 'required' | 'required_non_backup'
  deviceRequired: boolean
  canClockInWithDevice: boolean
  approvedDeviceReference: string | null
  revocationReason: string | null
}

export interface ClockInEligibility {
  eligible: boolean
  action: 'CHECK_IN' | 'CHECK_OUT' | null
  code: string | null
  message: string | null
  windowOpensAt: ISODateTime | null
  windowClosesAt: ISODateTime | null
}

export interface Employee {
  id: ID
  organisationId: ID
  membershipId?: ID | null
  fullName: string
  email: string
  phone?: string
  employeeCode: string
  position: string
  workplaceId: ID | null
  scheduleId: ID | null
  role: EmployeeRole
  supervisedWorkplaceIds: ID[]
  status: EmployeeStatus
  createdAt: ISODateTime
  invitedAt?: ISODateTime
  deactivatedAt?: ISODateTime
  /** Backend time of the employee's outstanding lost-device replacement request. */
  replacementRequestedAt?: ISODateTime | null
  attendanceRegistrationState?: ApiSchemas['EmployeeResponse']['attendanceRegistrationState']
  attendanceReady?: boolean
  approvedAttendanceDeviceId?: string | null
}

/* ── Attendance ───────────────────────────────────────────────────────── */

export type AttendanceMethod = 'qr' | 'pin'

export type VerificationStatus =
  /** Identity, workplace, location and server time all confirmed. */
  | 'verified'
  /** Captured on the device while offline; waiting for a reviewer. */
  | 'pending_review'
  /** Value entered through an approved correction request. */
  | 'corrected'

export interface AttendanceEvent {
  /** Server-confirmed time. For `pending_review` events this is the device-reported time. */
  at: ISODateTime
  deviceAt?: ISODateTime
  method: AttendanceMethod | 'correction'
  verification: VerificationStatus
  distanceMeters?: number
  accuracyMeters?: number
  correctionId?: ID
}

export interface AttendanceRecord {
  id: ID
  organisationId: ID
  employeeId: ID
  workplaceId: ID
  /** The date the shift started on. */
  date: ISODate
  scheduledStart: TimeOfDay
  scheduledEnd: TimeOfDay
  graceMinutes: number
  breakMinutes: number
  timezone?: string
  scheduledStartAt?: ISODateTime
  scheduledEndAt?: ISODateTime
  serverAttendanceStatus?: AttendanceStatus
  arrivalStatus?: 'ON_TIME' | 'LATE' | 'NOT_RECORDED'
  sessionStatus?: 'OPEN' | 'COMPLETED' | 'INCOMPLETE' | null
  grossDurationSeconds?: number | null
  checkIn?: AttendanceEvent
  checkOut?: AttendanceEvent
  /** What was recorded before a correction was approved. Never overwritten. */
  original?: {
    checkInAt: ISODateTime | null
    checkOutAt: ISODateTime | null
  }
}

/** Where the employee stands against their expected start time. */
export type AttendanceStatus =
  | 'on_time'
  | 'late'
  /** Start time plus grace period has not passed yet. */
  | 'not_due'
  /** Overdue, but the shift is still running. */
  | 'not_checked_in'
  /** The shift ended without a check-in. */
  | 'absent'

export type Presence = 'working' | 'checked_out' | 'missing_checkout' | 'none'

export type AttemptFailure =
  | 'outside_boundary'
  | 'low_accuracy'
  | 'invalid_qr'
  | 'invalid_pin'
  | 'workplace_not_assigned'
  | 'employment_inactive'
  | 'no_eligible_shift'
  | 'stale_location'

/** A rejected attendance attempt, kept so owners can follow up. */
export interface AttendanceAttempt {
  id: ID
  organisationId: ID
  employeeId: ID
  workplaceId: ID | null
  at: ISODateTime
  action: AttendanceAction
  reason: AttemptFailure | string
  distanceMeters?: number
}

export type AttendanceAction = 'check_in' | 'check_out'

export interface DevicePosition {
  latitude: number
  longitude: number
  accuracyMeters: number
}

export interface AttendanceSubmission {
  assertion?: import('@/docs/contracts/v1/api-types').components['schemas']['AssertionInput']
  action: AttendanceAction
  method: AttendanceMethod
  /** QR token or workplace PIN. */
  credential: string
  position: DevicePosition
  deviceTime: ISODateTime
  /** Stable UUID idempotency key for Contract v1 clock attempts. */
  clientRequestId?: string
  /** Workplace UUID required when clocking with PIN on Contract v1. */
  workplaceId?: ID
  /** True when the attempt was stored on the device and sent later. */
  capturedOffline?: boolean
}

export type AttendanceFailureCode =
  | 'attendance_verification_failed'
  | 'credential_revoked'
  | 'credential_pending'
  | 'device_registration_required'
  | 'inactive_employee'
  | 'missing_schedule_assignment'
  | 'no_scheduled_shift'
  | 'clock_in_window_not_open'
  | 'clock_in_window_closed'
  | AttemptFailure
  | 'invalid_workplace_configuration'
  | 'duplicate_check_in'
  | 'no_open_check_in'
  | 'already_complete'
  | 'rate_limited'

export type AttendanceResult =
  | {
      ok: true
      attemptId?: ID
      action: AttendanceAction
      record: AttendanceRecord
      workplaceName: string
      status: AttendanceStatus
      distanceMetres?: number
      verificationStatus?: 'ACCEPTED'
    }
  | {
      ok: false
      attemptId?: ID
      verificationStatus?: 'REJECTED' | 'REVIEW_REQUIRED'
      code: AttendanceFailureCode
      detail?: import('@/docs/contracts/v1/api-types').components['schemas']['AttendanceRejectionErrorResponse']['detail']
      canRetry?: boolean
      canRequestCorrection?: boolean
      distanceMeters?: number
      radiusMeters?: number
      record?: AttendanceRecord
    }

/* ── Corrections ──────────────────────────────────────────────────────── */

export type CorrectionType =
  | 'credential_exception'
  | 'missed_check_in'
  | 'missed_check_out'
  | 'connection_failed'
  | 'location_unverified'
  | 'incorrect_record'

export type CorrectionStatus = 'pending' | 'approved' | 'rejected'

export interface CorrectionEvent {
  at: ISODateTime
  actorName: string
  action: 'submitted' | 'approved' | 'rejected'
  note?: string
}

export interface CorrectionRequest {
  id: ID
  organisationId: ID
  employeeId: ID
  workplaceId?: ID
  requestedBy?: ID
  date: ISODate
  type: CorrectionType
  proposedCheckIn?: TimeOfDay
  proposedCheckOut?: TimeOfDay
  reason: string
  supportingInfo?: string
  status: CorrectionStatus
  submittedAt: ISODateTime
  /** Snapshot of the record at the time of the request. */
  originalCheckInAt: ISODateTime | null
  originalCheckOutAt: ISODateTime | null
  history: CorrectionEvent[]
}

export interface CorrectionInput {
  date: ISODate
  type: CorrectionType
  proposedCheckIn?: TimeOfDay
  proposedCheckOut?: TimeOfDay
  reason: string
  supportingInfo?: string
  clientRequestId?: string
}

/* ── Notifications ────────────────────────────────────────────────────── */

export type NotificationKind =
  | 'late_arrival'
  | 'missed_checkout'
  | 'correction_request'
  | 'unverified_attempt'
  | 'subscription'

export interface AppNotification {
  id: ID
  organisationId: ID
  kind: NotificationKind
  title: string
  body: string
  createdAt: ISODateTime
  readAt: ISODateTime | null
  /** Path inside the organisation workspace, e.g. `attendance/corrections`. */
  target?: string
  /** Set when the notification concerns one workplace, so supervisors only see their own. */
  workplaceId?: ID
}

/* ── Subscription ─────────────────────────────────────────────────────── */

export type PlanId = 'micro' | 'starter' | 'growth' | 'business' | 'enterprise'

export interface Plan {
  id: PlanId
  name: string
  minEmployees: number
  maxEmployees: number | null
  /** Malawi kwacha per month. `null` means priced on request. */
  monthlyPrice: number | null
}

export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'suspended'
  | 'cancelled'
  | 'expired'

export interface Subscription {
  organisationId: ID
  planId: PlanId
  status: SubscriptionStatus
  trialEndsAt: ISODateTime | null
  currentPeriodEnd: ISODateTime | null
  activeEmployees: number
  /**
   * Whether the plan employee limit applies when creating or reactivating
   * employees, as the API reports it. False while the limit is suspended for
   * the free pilot. Null when the API does not report it; the plan limit is
   * then shown, and the server remains the authority either way.
   */
  employeeLimitEnforced: boolean | null
}

export type PaymentMethod = 'bank_transfer' | 'mobile_money_manual'
export type PaymentStatus = 'awaiting_confirmation' | 'confirmed' | 'rejected'

export interface Payment {
  id: ID
  organisationId: ID
  organisationName: string
  planId: PlanId
  amount: number
  method: PaymentMethod
  reference: string
  status: PaymentStatus
  submittedAt: ISODateTime
  reviewedAt: ISODateTime | null
}

/* ── Employee self-service ────────────────────────────────────────────── */

export interface MyWorkContext {
  organisation: Pick<Organisation, 'id' | 'slug' | 'name' | 'timezone'> & {
    pinLength: number
    allowPinEntry: boolean
    attendanceSecurity?: import('@/lib/attendance/security').SecurityPolicy
  }
  employee: Employee
  workplace: WorkplaceSummary | null
  schedule: Schedule | null
  date?: ISODate
  scheduleDay?: ApiSchemas['AttendanceScheduleDayResponse'] | null
  records?: AttendanceRecord[]
  openSession?: AttendanceRecord | null
  deviceRegistration?: DeviceRegistrationSummary
  clockInEligibility?: ClockInEligibility
}

/* ── Platform administration ──────────────────────────────────────────── */

export type TenantStatus = 'trial' | 'active' | 'suspended' | 'cancelled'

export interface Tenant {
  id: ID
  slug: string
  name: string
  contactEmail: string
  registeredAt: ISODateTime
  planId: PlanId
  employeeCount: number
  status: TenantStatus
  trialEndsAt: ISODateTime | null
}

export type TicketStatus = 'open' | 'in_progress' | 'resolved'

export interface SupportTicket {
  id: ID
  organisationId: ID
  organisationName: string
  requesterName: string
  subject: string
  summary: string
  status: TicketStatus
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

/** Time-limited, reasoned access to a tenant's records for support. */
export interface SupportAccessGrant {
  id: ID
  organisationId: ID
  organisationName: string
  grantedTo: string
  reason: string
  grantedAt: ISODateTime
  expiresAt: ISODateTime
}

export type ServiceState = 'operational' | 'degraded' | 'outage'

export interface PlatformHealth {
  checkedAt: ISODateTime
  services: { id: string; name: string; state: ServiceState; note?: string }[]
}

export type PlatformAdminStatus = 'PENDING_ENROLMENT' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED'

export interface PlatformAdmin {
  id: ID
  userId: ID
  email: string
  fullName: string
  userStatus: 'PENDING' | 'ACTIVE' | 'INACTIVE'
  status: PlatformAdminStatus
  mfaEnrolled: boolean
  createdAt: ISODateTime
  activatedAt: ISODateTime | null
  revokedAt: ISODateTime | null
  lastLoginAt: ISODateTime | null
}

export interface PlatformAdminInvitation {
  id: ID
  email: string
  fullName: string
  kind: 'bootstrap' | 'invite'
  status: 'pending' | 'accepted' | 'revoked' | 'expired'
  expiresAt: ISODateTime
  acceptedAt: ISODateTime | null
  revokedAt: ISODateTime | null
  emailVerifiedAt: ISODateTime | null
  createdAt: ISODateTime
}

export interface PlatformAdminInvitationPreview {
  email: string
  fullName: string
  kind: 'bootstrap' | 'invite'
  status: 'pending'
  expiresAt: ISODateTime
  emailVerified: boolean
  hasExistingAccount: boolean
  mfaEnrolmentStarted: boolean
}

export interface PlatformAdminEnrolment {
  secret: string
  otpauthUri: string
  issuer: string
  accountName: string
  expiresAt: ISODateTime
}

export interface PlatformAdminActivated {
  id: ID
  userId: ID
  email: string
  fullName: string
  status: 'ACTIVE'
  activatedAt: ISODateTime | null
}

export interface PlatformAuthAudit {
  id: ID
  userId: ID | null
  actorUserId: ID | null
  targetUserId: ID | null
  action: string
  metadata: Record<string, unknown> | null
  createdAt: ISODateTime
}

export interface PlatformMailStatus {
  queued: number
  sending: number
  accepted: number
  temporaryFailure: number
  permanentFailure: number
  exhausted: number
  providerAcceptanceOnly: boolean
  confirmedDeliverySupported: boolean
  recentFailures: {
    id: ID
    kind: string
    status: 'temporary_failure' | 'permanent_failure' | 'exhausted'
    attempts: number
    reason: string | null
    lastAttemptAt: ISODateTime | null
    nextRetryAt: ISODateTime | null
  }[]
}

/* ── Inputs ───────────────────────────────────────────────────────────── */

export interface EmployeeInput {
  /** Stable request identity for a creation retry; omit when editing. */
  clientRequestId?: string
  fullName: string
  email: string
  phone?: string
  employeeCode?: string
  position: string
  workplaceId: ID | null
  scheduleId: ID | null
  role: EmployeeRole
}

export type LocationSource = 'MANUAL_MAP' | 'DEVICE_GEOLOCATION'
export type LocationEvidence =
  | { locationSource: 'MANUAL_MAP' }
  | { locationSource: 'DEVICE_GEOLOCATION'; locationAccuracyMetres: number; locationCapturedAt: string }

export interface WorkplaceInput {
  confirmation?: LocationEvidence
  name: string
  address: string
  latitude: number
  longitude: number
  radiusMeters: number
  maxAccuracyMetres?: number
  geofenceEnabled: boolean
  timezone?: string
  status?: 'active' | 'inactive'
}

export type ScheduleInput = Omit<Schedule, 'id' | 'organisationId' | 'workingDays'> & {
  dayOverrides?: ApiSchemas['ScheduleDayOverrideInput'][]
}

export type OrganisationPatch = Partial<
  Pick<Organisation, 'name' | 'industry' | 'contactEmail' | 'contactPhone' | 'timezone'>
> & { settings?: Partial<OrganisationSettings> }

export interface RegistrationInput {
  organisationName?: string
  fullName: string
  email: string
  phone?: string
  password: string
}

export interface DashboardSummary {
  expected: number
  checkedIn: number
  onTime: number
  late: number
  absent: number
  overdue: number
  notYet: number
  working: number
  incomplete: number
  checkedOut: number
  grossDurationSeconds: number | null
  attendancePercent: number | null
  punctualityPercent: number | null
}

export interface DashboardTrendRow extends DashboardSummary {
  date: ISODate
  workplaceId: ID
}

export interface DashboardTrendBucket extends DashboardSummary {
  period: string
  from: ISODate
  to: ISODate
  absentPercent: number | null
  latePercent: number | null
  completedHours: number | null
  averageCompletedHours: number | null
}

export interface DashboardWorkforceWorkplace {
  workplaceId: ID | null
  workplaceName: string
  total: number
  active: number
  invited: number
  awaitingActivation: number
  deactivated: number
}

export interface WorkingHoursBucket {
  completedSessions: number
  incompleteSessions: number
  openSessions: number
  totalCompletedSeconds: number | null
  totalCompletedHours: number | null
  averageCompletedSeconds: number | null
  averageCompletedHours: number | null
}

export interface WorkingHoursEmployee extends WorkingHoursBucket {
  employeeId: ID
  employeeCode: string
  fullName: string
}

export interface WorkingHoursWorkplace extends WorkingHoursBucket {
  workplaceId: ID
  workplaceName: string
}

export interface DashboardAnalytics {
  range: { from: ISODate; to: ISODate; timezone: string }
  workforce: {
    total: number
    active: number
    invited: number
    awaitingActivation: number
    deactivated: number
    byWorkplace: DashboardWorkforceWorkplace[]
  }
  attendance: DashboardSummary & {
    scheduledEmployees: number
    presentEmployees: number
    absentEmployees: number
    lateEmployees: number
    missingClockOuts: number
    missingClockOutEmployees: number
  }
  trends: {
    daily: DashboardTrendBucket[]
    weekly: DashboardTrendBucket[]
    monthly: DashboardTrendBucket[]
  }
  workingHours: WorkingHoursBucket & {
    byEmployee: WorkingHoursEmployee[]
    byWorkplace: WorkingHoursWorkplace[]
  }
}

export interface Invitation {
  organisationName: string
  email: string
  fullName: string
  role: OrgRole
  attendanceSetupPending?: boolean
}
