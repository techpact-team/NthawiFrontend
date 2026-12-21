import type {
  AppNotification,
  AttendanceAttempt,
  AttendanceRecord,
  AttendanceResult,
  AttendanceSubmission,
  AuditLogEntry,
  CorrectionInput,
  CorrectionRequest,
  DashboardAnalytics,
  DashboardSummary,
  DashboardTrendRow,
  Employee,
  EmployeeInput,
  EmployeeInvitationStatus,
  ID,
  ISODate,
  ISODateTime,
  Invitation,
  Membership,
  MyWorkContext,
  OnboardingStep,
  Organisation,
  OrganisationPatch,
  Payment,
  PaymentMethod,
  Plan,
  PlanId,
  PlatformAdmin,
  PlatformAdminActivated,
  PlatformAdminEnrolment,
  PlatformAdminInvitation,
  PlatformAdminInvitationPreview,
  PlatformAdminStatus,
  PlatformAuthAudit,
  PlatformHealth,
  PlatformMailStatus,
  RegistrationInput,
  Schedule,
  ScheduleInput,
  Session,
  Subscription,
  SupportAccessGrant,
  SupportTicket,
  Tenant,
  TenantStatus,
  TicketStatus,
  User,
  Workplace,
  WorkplaceInput,
} from '@/lib/domain/types'

export interface DateRange {
  from: ISODate
  to: ISODate
}

export interface AttendanceFilterRange extends DateRange {
  workplaceId?: ID
  employeeId?: ID
}

/**
 * The complete backend surface the interface depends on. Every screen reads
 * and writes through this contract, so swapping the data source never touches
 * presentation code.
 *
 * Tenant isolation and role checks are the server's responsibility; the
 * interface only hides what a role cannot use.
 */
export interface NthawiApi {
  /* Session and account */
  getSession(): Promise<Session | null>
  signIn(input: { email: string; password: string; otp?: string }): Promise<Session>
  signOut(): Promise<void>
  registerOrganisation(input: RegistrationInput): Promise<{ organisationSlug?: string } | void>
  requestPasswordReset(input: { email: string }): Promise<void>
  resetPassword(input: { token: string; password: string }): Promise<void>
  activateAccount(input: { token: string; password: string }): Promise<void>
  getInvitation(token: string): Promise<Invitation>
  acceptInvitation(input: { token: string; password: string }): Promise<void>
  updateProfile(input: { fullName: string; phone?: string }): Promise<User>
  deactivateAccount(password: string): Promise<void>
  listPlans(): Promise<Plan[]>

  /* Organisation workspace (owner and supervisor) */
  listOrganisations(): Promise<Membership[]>
  createOrganisation(name: string): Promise<Organisation>
  getOrganisation(slug: string): Promise<Organisation>
  getOnboarding(slug: string): Promise<Organisation>
  updateOrganisation(slug: string, patch: OrganisationPatch): Promise<Organisation>
  setOnboardingStep(slug: string, step: OnboardingStep): Promise<Organisation>
  listAuditLogs(slug: string): Promise<AuditLogEntry[]>

  listEmployees(slug: string): Promise<Employee[]>
  getEmployee(slug: string, id: ID): Promise<Employee>
  createEmployee(slug: string, input: EmployeeInput): Promise<Employee>
  updateEmployee(slug: string, id: ID, input: EmployeeInput): Promise<Employee>
  setEmployeeActive(slug: string, id: ID, active: boolean): Promise<Employee>
  removeEmployee(slug: string, id: ID): Promise<void>
  getEmployeeInvitationStatus(slug: string, id: ID): Promise<EmployeeInvitationStatus>
  resendInvitation(slug: string, id: ID): Promise<void>
  createEmployeeActivationLink(slug: string, id: ID): Promise<{ activationLink: string }>

  listWorkplaces(slug: string): Promise<Workplace[]>
  getWorkplace(slug: string, id: ID): Promise<Workplace>
  createWorkplace(slug: string, input: WorkplaceInput): Promise<Workplace>
  updateWorkplace(slug: string, id: ID, input: WorkplaceInput): Promise<Workplace>
  deleteWorkplace(slug: string, id: ID): Promise<void>
  revealWorkplacePin(slug: string, id: ID, password: string): Promise<{ pin: string | null; updatedAt: string }>
  regenerateWorkplaceCredential(
    slug: string,
    id: ID,
    credential: 'qr' | 'pin' | 'both',
  ): Promise<Workplace>

  listSchedules(slug: string): Promise<Schedule[]>
  createSchedule(slug: string, input: ScheduleInput): Promise<Schedule>
  updateSchedule(slug: string, id: ID, input: ScheduleInput): Promise<Schedule>
  deleteSchedule(slug: string, id: ID): Promise<void>

  listAttendance(slug: string, range: AttendanceFilterRange): Promise<AttendanceRecord[]>
  listLiveAttendance(slug: string, range: AttendanceFilterRange): Promise<AttendanceRecord[]>
  listAttendanceRecords(slug: string, range: AttendanceFilterRange): Promise<AttendanceRecord[]>
  listTimesheets(slug: string, range: AttendanceFilterRange): Promise<AttendanceRecord[]>
  listAttendanceAttempts(slug: string, range: AttendanceFilterRange): Promise<AttendanceAttempt[]>
  getDashboardSummary(slug: string, range: AttendanceFilterRange): Promise<DashboardSummary>
  getDashboardAnalytics(slug: string, range: AttendanceFilterRange): Promise<DashboardAnalytics>
  getReportTrends(
    slug: string,
    kind: 'attendance' | 'punctuality' | 'working-hours',
    range: AttendanceFilterRange,
  ): Promise<DashboardTrendRow[]>
  downloadReportCsv(slug: string, range: AttendanceFilterRange): Promise<Blob>
  createStoredExport(slug: string, range: AttendanceFilterRange): Promise<{ id: ID }>
  getStoredExportUrl(slug: string, exportId: ID): Promise<{ url: string }>

  listCorrections(slug: string): Promise<CorrectionRequest[]>
  reviewCorrection(
    slug: string,
    id: ID,
    review: { decision: 'approved' | 'rejected'; note?: string },
  ): Promise<CorrectionRequest>

  listNotifications(slug: string): Promise<AppNotification[]>
  markNotificationsRead(slug: string, ids: ID[] | 'all'): Promise<void>

  getSubscription(slug: string): Promise<Subscription>
  listPayments(slug: string): Promise<Payment[]>
  submitPayment(
    slug: string,
    input: { planId: PlanId; method: PaymentMethod; reference: string },
  ): Promise<Payment>

  /* Employee self-service */
  getMyWorkContext(slug: string): Promise<MyWorkContext>
  listMyAttendance(slug: string, range: DateRange): Promise<AttendanceRecord[]>
  submitAttendance(slug: string, input: AttendanceSubmission): Promise<AttendanceResult>
  getAttendanceReceiptByRequest(slug: string, clientRequestId: string): Promise<AttendanceResult>
  listMyCorrections(slug: string): Promise<CorrectionRequest[]>
  createCorrection(slug: string, input: CorrectionInput): Promise<CorrectionRequest>

  /* Platform administration */
  listTenants(): Promise<Tenant[]>
  updateTenant(
    id: ID,
    patch: { status?: TenantStatus; planId?: PlanId; trialEndsAt?: ISODateTime },
  ): Promise<Tenant>
  listAllPayments(): Promise<Payment[]>
  reviewPayment(id: ID, decision: 'confirmed' | 'rejected'): Promise<Payment>
  listSupportTickets(): Promise<SupportTicket[]>
  updateSupportTicket(id: ID, status: TicketStatus): Promise<SupportTicket>
  listSupportAccess(): Promise<SupportAccessGrant[]>
  requestSupportAccess(input: {
    organisationId: ID
    reason: string
    hours: number
  }): Promise<SupportAccessGrant>
  getPlatformHealth(): Promise<PlatformHealth>
  requestPlatformPasswordReset(input: { email: string }): Promise<void>
  resetPlatformPassword(input: { token: string; password: string; otp: string }): Promise<void>
  previewPlatformInvitation(token: string): Promise<PlatformAdminInvitationPreview>
  enrolPlatformInvitation(input: { token: string; password: string }): Promise<PlatformAdminEnrolment>
  activatePlatformInvitation(input: { token: string; otp: string }): Promise<PlatformAdminActivated>
  listPlatformAdmins(): Promise<PlatformAdmin[]>
  updatePlatformAdminStatus(id: ID, status: Extract<PlatformAdminStatus, 'ACTIVE' | 'SUSPENDED' | 'REVOKED'>): Promise<PlatformAdmin>
  revokePlatformAdminSessions(id: ID): Promise<void>
  listPlatformAdminInvitations(): Promise<PlatformAdminInvitation[]>
  invitePlatformAdmin(input: { email: string; fullName: string }): Promise<PlatformAdminInvitation>
  resendPlatformAdminInvitation(id: ID): Promise<PlatformAdminInvitation>
  revokePlatformAdminInvitation(id: ID): Promise<void>
  listPlatformAuditLogs(): Promise<PlatformAuthAudit[]>
  getPlatformMailStatus(): Promise<PlatformMailStatus>
}
