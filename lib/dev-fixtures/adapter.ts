/**
 * Development only. An in-memory implementation of the API contract that
 * applies the same rules the real server must (tenant isolation, role scope,
 * location checks, server timestamps) so every state can be exercised
 * without a backend. Account services are deliberately not simulated.
 */
import {
  buildRows,
  groupBy,
  isOvernight,
  isSettled,
  percentage,
  periodKey,
  resolveDay,
  summarise,
  type Granularity,
} from '@/lib/attendance/logic'
import type { NthawiApi } from '@/lib/api/contract'
import { ApiError } from '@/lib/api/errors'
import { DEFAULT_PLANS } from '@/lib/config/plans'
import type {
  AttendanceEvent,
  AttendanceRecord,
  CorrectionRequest,
  DashboardAnalytics,
  DashboardTrendBucket,
  DashboardWorkforceWorkplace,
  Employee,
  EmployeeInvitationStatus,
  ISODate,
  Membership,
  OrgRole,
  PlatformAdmin,
  PlatformAdminInvitation,
  PlatformAuthAudit,
  PlatformMailStatus,
  Session,
  Subscription,
  WorkingHoursEmployee,
  WorkingHoursWorkplace,
  Workplace,
} from '@/lib/domain/types'
import { checkProximity } from '@/lib/geo'
import { addDays, addMinutes, localDate, toInstant } from '@/lib/time'

import { getPersona, setPersona } from './persona'
import { createStore, NEW_ORG, ORG, SAMPLE_EMPLOYEE_ID, SAMPLE_SUPERVISOR_ID, type Store } from './seed'

const ACCOUNT_SERVICE_OFFLINE =
  'Accounts are not connected in this preview. Use a sample role on the sign-in page instead.'
const PIN_ATTEMPT_LIMIT = 5
const PIN_WINDOW_MINUTES = 10

const copy = <T>(value: T): T => (value === undefined ? value : structuredClone(value))

function randomDigits(length: number) {
  const values = crypto.getRandomValues(new Uint32Array(length))
  return Array.from(values, (value) => value % 10).join('')
}

function randomToken(length = 22) {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789'
  const values = crypto.getRandomValues(new Uint32Array(length))
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join('')
}

export function createSampleApi(): NthawiApi {
  // A tab-scoped preview survives reloads during setup. Never used by the HTTP adapter.
  const key = `nthawi.sample.v1:${localDate(new Date(), 'Africa/Blantyre')}`
  let store: Store = createStore()
  try {
    const saved = sessionStorage.getItem(key)
    if (saved) store = JSON.parse(saved)
  } catch { /* Storage may be disabled. The preview still works in memory. */ }
  const nextId = (prefix: string) => `${prefix}_${crypto.randomUUID()}`
  const failedPins: number[] = []
  const correctionIdempotency = new Map<string, { fingerprint: string; request: CorrectionRequest }>()
  const platformAdmins: PlatformAdmin[] = [
    {
      id: 'padm_primary',
      userId: store.users.platform.id,
      email: store.users.platform.email,
      fullName: store.users.platform.fullName,
      userStatus: 'ACTIVE',
      status: 'ACTIVE',
      mfaEnrolled: true,
      createdAt: '2026-10-01T08:00:00Z',
      activatedAt: '2026-10-01T08:15:00Z',
      revokedAt: null,
      lastLoginAt: new Date().toISOString(),
    },
  ]
  const platformInvitations: PlatformAdminInvitation[] = []
  const platformAuditLogs: PlatformAuthAudit[] = []
  const platformMailStatus: PlatformMailStatus = {
    queued: 0,
    sending: 0,
    accepted: 0,
    temporaryFailure: 0,
    permanentFailure: 0,
    exhausted: 0,
    providerAcceptanceOnly: true,
    confirmedDeliverySupported: false,
    recentFailures: [],
  }

  /* ── Who is asking ──────────────────────────────────────────────── */

  function session(): Session | null {
    const persona = getPersona()
    if (!persona) return null
    const membership = (organisationId: string, role: OrgRole, extra: Partial<Membership> = {}) => {
      const organisation = store.organisations.find((item) => item.id === organisationId)!
      return {
        organisationId,
        organisationSlug: organisation.slug,
        organisationName: organisation.name,
        role,
        ...extra,
      }
    }
    const memberships: Record<typeof persona, Membership[]> = {
      owner: [membership(ORG, 'owner'), membership(NEW_ORG, 'owner')],
      supervisor: [
        membership(ORG, 'supervisor', {
          employeeId: SAMPLE_SUPERVISOR_ID,
          workplaceIds: store.employees.find((item) => item.id === SAMPLE_SUPERVISOR_ID)!
            .supervisedWorkplaceIds,
        }),
      ],
      employee: [membership(ORG, 'employee', { employeeId: SAMPLE_EMPLOYEE_ID })],
      platform: [],
    }
    return {
      user: store.users[persona],
      platformAdmin: persona === 'platform',
      memberships: memberships[persona],
    }
  }

  function access(slug: string, roles: OrgRole[] = ['owner', 'supervisor']) {
    const current = session()
    if (!current) throw new ApiError('unauthenticated')
    const membership = current.memberships.find((item) => item.organisationSlug === slug)
    if (!membership || !roles.includes(membership.role)) throw new ApiError('forbidden')
    const organisation = store.organisations.find((item) => item.id === membership.organisationId)!
    const scope = membership.role === 'supervisor' ? new Set(membership.workplaceIds ?? []) : null
    const inScope = (workplaceId: string | null | undefined) =>
      !scope || (workplaceId !== null && workplaceId !== undefined && scope.has(workplaceId))
    return { organisation, membership, user: current.user, inScope }
  }

  const ownerOnly = (slug: string) => access(slug, ['owner'])

  function platform() {
    const current = session()
    if (!current) throw new ApiError('unauthenticated')
    if (!current.platformAdmin) throw new ApiError('forbidden')
    return current
  }

  function me() {
    const current = session()
    if (!current) throw new ApiError('unauthenticated')
    const membership = current.memberships.find((item) => item.employeeId)
    if (!membership) throw new ApiError('forbidden')
    const organisation = store.organisations.find((item) => item.id === membership.organisationId)!
    const employee = store.employees.find((item) => item.id === membership.employeeId)!
    if (employee.status !== 'active') throw new ApiError('forbidden')
    return { organisation, employee, user: current.user }
  }

  /* ── Lookups ────────────────────────────────────────────────────── */

  const employeesOf = (organisationId: string) =>
    store.employees.filter((item) => item.organisationId === organisationId && item.status !== 'removed')
  const workplacesOf = (organisationId: string) =>
    store.workplaces.filter((item) => item.organisationId === organisationId)

  function find<T extends { id: string; organisationId?: string }>(
    list: T[],
    id: string,
    organisationId?: string,
  ): T {
    const item = list.find(
      (entry) => entry.id === id && (!organisationId || entry.organisationId === organisationId),
    )
    if (!item) throw new ApiError('not_found')
    return item
  }

  function subscriptionOf(organisationId: string): Subscription {
    const base = store.subscriptions.find((item) => item.organisationId === organisationId)!
    return {
      ...base,
      activeEmployees: employeesOf(organisationId).filter((item) => item.status !== 'deactivated')
        .length,
      // This development adapter never enforces plan limits, so it reports them as suspended.
      employeeLimitEnforced: false,
    }
  }

  function assertUniqueEmployee(organisationId: string, input: { email: string; employeeCode?: string }, exceptId?: string) {
    const others = employeesOf(organisationId).filter((item) => item.id !== exceptId)
    const fields: Record<string, string> = {}
    if (others.some((item) => item.email.toLowerCase() === input.email.toLowerCase())) {
      fields.email = 'Another employee already uses this email address.'
    }
    const code = input.employeeCode?.trim()
    if (code && others.some((item) => item.employeeCode.toLowerCase() === code.toLowerCase())) {
      fields.employeeCode = 'Another employee already has this ID.'
    }
    if (Object.keys(fields).length) throw new ApiError('validation', undefined, fields)
  }

  function nextEmployeeCode(organisationId: string) {
    const existing = store.employees.filter((item) => item.organisationId === organisationId)
    let maxNumber = existing.length
    for (const item of existing) {
      const match = /(\d+)$/.exec(item.employeeCode)
      if (match) maxNumber = Math.max(maxNumber, Number(match[1]))
    }
    let candidate = ''
    let next = maxNumber + 1
    do {
      candidate = `EMP-${String(next).padStart(4, '0')}`
      next += 1
    } while (existing.some((item) => item.employeeCode.toLowerCase() === candidate.toLowerCase()))
    return candidate
  }

  function grossCompletedSeconds(record: AttendanceRecord | null): number | null {
    if (!record?.checkIn || !record?.checkOut) return null
    const start = Date.parse(record.checkIn.at)
    const end = Date.parse(record.checkOut.at)
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null
    return Math.round((end - start) / 1000)
  }

  function buildDashboardAnalyticsData(
    organisation: (typeof store.organisations)[number],
    inScope: (workplaceId: string | null | undefined) => boolean,
    range: { from: ISODate; to: ISODate; workplaceId?: string; employeeId?: string },
  ): DashboardAnalytics {
    const now = new Date()
    const scopedEmployees = employeesOf(organisation.id).filter(
      (employee) =>
        inScope(employee.workplaceId) &&
        (!range.workplaceId || employee.workplaceId === range.workplaceId) &&
        (!range.employeeId || employee.id === range.employeeId),
    )
    const employeeById = new Map(scopedEmployees.map((employee) => [employee.id, employee]))
    const scopedWorkplaces = workplacesOf(organisation.id).filter(
      (workplace) =>
        inScope(workplace.id) &&
        (!range.workplaceId || workplace.id === range.workplaceId),
    )
    const byWorkplace: DashboardWorkforceWorkplace[] = scopedWorkplaces.map((workplace) => {
      const members = scopedEmployees.filter((employee) => employee.workplaceId === workplace.id)
      return {
        workplaceId: workplace.id,
        workplaceName: workplace.name,
        total: members.length,
        active: members.filter((employee) => employee.status === 'active').length,
        invited: members.filter((employee) => employee.status === 'invited').length,
        awaitingActivation: 0,
        deactivated: members.filter((employee) => employee.status === 'deactivated').length,
      }
    })
    const unassigned = scopedEmployees.filter((employee) => !employee.workplaceId)
    if (unassigned.length > 0 && !range.workplaceId) {
      byWorkplace.push({
        workplaceId: null,
        workplaceName: 'Unassigned',
        total: unassigned.length,
        active: unassigned.filter((employee) => employee.status === 'active').length,
        invited: unassigned.filter((employee) => employee.status === 'invited').length,
        awaitingActivation: 0,
        deactivated: unassigned.filter((employee) => employee.status === 'deactivated').length,
      })
    }

    const schedules = store.schedules.filter((item) => item.organisationId === organisation.id)
    const allWorkplaces = workplacesOf(organisation.id)
    const records = store.attendance.filter(
      (record) =>
        record.organisationId === organisation.id &&
        record.date >= range.from &&
        record.date <= range.to &&
        inScope(record.workplaceId) &&
        (!range.workplaceId || record.workplaceId === range.workplaceId) &&
        (!range.employeeId || record.employeeId === range.employeeId),
    )

    const rows = buildRows(
      { employees: scopedEmployees, schedules, workplaces: allWorkplaces, records },
      range,
      now,
      organisation.timezone,
    ).filter((row) => {
      const employee = employeeById.get(row.employee.id)
      const workplaceId = row.workplace?.id ?? employee?.workplaceId
      return !range.workplaceId || workplaceId === range.workplaceId
    })

    const summarizeBucketRows = (bucketRows: typeof rows) => {
      const summary = summarise(bucketRows)
      const settled = bucketRows.filter(isSettled)
      let completedSessions = 0
      let incompleteSessions = 0
      let openSessions = 0
      let totalCompletedSeconds = 0
      for (const row of bucketRows) {
        if (row.presence === 'checked_out') {
          completedSessions += 1
          const seconds = grossCompletedSeconds(row.record)
          if (seconds !== null) totalCompletedSeconds += seconds
        } else if (row.presence === 'missing_checkout') {
          incompleteSessions += 1
        } else if (row.presence === 'working') {
          openSessions += 1
        }
      }
      const totalHours = completedSessions > 0 ? Math.round((totalCompletedSeconds / 3600) * 100) / 100 : null
      const averageHours = completedSessions > 0 ? Math.round((totalCompletedSeconds / 3600 / completedSessions) * 100) / 100 : null
      return {
        summary,
        settledCount: settled.length,
        completedSessions,
        incompleteSessions,
        openSessions,
        totalCompletedSeconds: completedSessions > 0 ? totalCompletedSeconds : null,
        totalCompletedHours: totalHours,
        averageCompletedSeconds: completedSessions > 0 ? Math.round(totalCompletedSeconds / completedSessions) : null,
        averageCompletedHours: averageHours,
      }
    }

    const overall = summarizeBucketRows(rows)
    const trendFor = (granularity: Granularity): DashboardTrendBucket[] =>
      Array.from(groupBy(rows, (row) => periodKey(row.date, granularity)).entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([period, bucketRows]) => {
          const calc = summarizeBucketRows(bucketRows)
          const dates = bucketRows.map((row) => row.date).sort()
          return {
            period,
            from: dates[0] ?? range.from,
            to: dates[dates.length - 1] ?? range.to,
            expected: calc.summary.expected,
            checkedIn: calc.summary.checkedIn,
            onTime: calc.summary.onTime,
            late: calc.summary.late,
            absent: calc.summary.absent,
            overdue: calc.summary.notCheckedIn,
            notYet: calc.summary.notDue,
            working: calc.summary.working,
            incomplete: calc.summary.missingCheckout,
            checkedOut: calc.summary.checkedOut,
            grossDurationSeconds: calc.totalCompletedSeconds,
            attendancePercent: percentage(calc.summary.checkedIn, calc.settledCount),
            punctualityPercent: percentage(calc.summary.onTime, calc.summary.checkedIn),
            absentPercent: percentage(calc.summary.absent, calc.settledCount),
            latePercent: percentage(calc.summary.late, calc.summary.checkedIn),
            completedHours: calc.totalCompletedHours,
            averageCompletedHours: calc.averageCompletedHours,
          }
        })

    const byEmployee: WorkingHoursEmployee[] = Array.from(groupBy(rows, (row) => row.employee.id).entries())
      .map(([employeeId, empRows]) => {
        const calc = summarizeBucketRows(empRows)
        const emp = empRows[0]!.employee
        return {
          employeeId,
          employeeCode: emp.employeeCode,
          fullName: emp.fullName,
          completedSessions: calc.completedSessions,
          incompleteSessions: calc.incompleteSessions,
          openSessions: calc.openSessions,
          totalCompletedSeconds: calc.totalCompletedSeconds,
          totalCompletedHours: calc.totalCompletedHours,
          averageCompletedSeconds: calc.averageCompletedSeconds,
          averageCompletedHours: calc.averageCompletedHours,
        }
      })
      .sort((a, b) => (b.totalCompletedHours ?? 0) - (a.totalCompletedHours ?? 0))

    const byHoursWorkplace: WorkingHoursWorkplace[] = Array.from(
      groupBy(rows.filter((row) => row.workplace), (row) => row.workplace!.id).entries(),
    )
      .map(([workplaceId, wpRows]) => {
        const calc = summarizeBucketRows(wpRows)
        return {
          workplaceId,
          workplaceName: wpRows[0]!.workplace!.name,
          completedSessions: calc.completedSessions,
          incompleteSessions: calc.incompleteSessions,
          openSessions: calc.openSessions,
          totalCompletedSeconds: calc.totalCompletedSeconds,
          totalCompletedHours: calc.totalCompletedHours,
          averageCompletedSeconds: calc.averageCompletedSeconds,
          averageCompletedHours: calc.averageCompletedHours,
        }
      })
      .sort((a, b) => (b.totalCompletedHours ?? 0) - (a.totalCompletedHours ?? 0))

    return {
      range: { from: range.from, to: range.to, timezone: organisation.timezone },
      workforce: {
        total: scopedEmployees.length,
        active: scopedEmployees.filter((employee) => employee.status === 'active').length,
        invited: scopedEmployees.filter((employee) => employee.status === 'invited').length,
        awaitingActivation: 0,
        deactivated: scopedEmployees.filter((employee) => employee.status === 'deactivated').length,
        byWorkplace,
      },
      attendance: {
        expected: overall.summary.expected,
        checkedIn: overall.summary.checkedIn,
        onTime: overall.summary.onTime,
        late: overall.summary.late,
        absent: overall.summary.absent,
        overdue: overall.summary.notCheckedIn,
        notYet: overall.summary.notDue,
        working: overall.summary.working,
        incomplete: overall.summary.missingCheckout,
        checkedOut: overall.summary.checkedOut,
        grossDurationSeconds: overall.totalCompletedSeconds,
        attendancePercent: percentage(overall.summary.checkedIn, overall.settledCount),
        punctualityPercent: percentage(overall.summary.onTime, overall.summary.checkedIn),
        scheduledEmployees: new Set(rows.map((row) => row.employee.id)).size,
        presentEmployees: new Set(
          rows.filter((row) => row.status === 'on_time' || row.status === 'late').map((row) => row.employee.id),
        ).size,
        absentEmployees: new Set(rows.filter((row) => row.status === 'absent').map((row) => row.employee.id)).size,
        lateEmployees: new Set(rows.filter((row) => row.status === 'late').map((row) => row.employee.id)).size,
        missingClockOuts: overall.summary.missingCheckout,
        missingClockOutEmployees: new Set(
          rows.filter((row) => row.presence === 'missing_checkout').map((row) => row.employee.id),
        ).size,
      },
      trends: {
        daily: trendFor('daily'),
        weekly: trendFor('weekly'),
        monthly: trendFor('monthly'),
      },
      workingHours: {
        completedSessions: overall.completedSessions,
        incompleteSessions: overall.incompleteSessions,
        openSessions: overall.openSessions,
        totalCompletedSeconds: overall.totalCompletedSeconds,
        totalCompletedHours: overall.totalCompletedHours,
        averageCompletedSeconds: overall.averageCompletedSeconds,
        averageCompletedHours: overall.averageCompletedHours,
        byEmployee,
        byWorkplace: byHoursWorkplace,
      },
    }
  }

  function recordFor(employeeId: string, date: ISODate) {
    return store.attendance.find((item) => item.employeeId === employeeId && item.date === date)
  }

  function newRecord(employee: Employee, date: ISODate): AttendanceRecord {
    const schedule = store.schedules.find((item) => item.id === employee.scheduleId)
    if (!schedule || !employee.workplaceId) {
      throw new ApiError('conflict', 'This employee has no workplace or schedule assigned yet.')
    }
    const record: AttendanceRecord = {
      id: nextId('att'),
      organisationId: employee.organisationId,
      employeeId: employee.id,
      workplaceId: employee.workplaceId,
      date,
      scheduledStart: schedule.startTime,
      scheduledEnd: schedule.endTime,
      graceMinutes: schedule.flexible ? 24 * 60 : schedule.graceMinutes,
      breakMinutes: schedule.breakMinutes,
    }
    store.attendance.push(record)
    return record
  }

  const notImplemented = async (): Promise<never> => {
    throw new ApiError('not_available', ACCOUNT_SERVICE_OFFLINE)
  }

  const api: NthawiApi = {
    /* ── Session and account ──────────────────────────────────────── */

    getSession: async () => copy(session()),
    signIn: notImplemented,
    signOut: async () => setPersona(null),
    registerOrganisation: notImplemented,
    requestPasswordReset: notImplemented,
    resetPassword: notImplemented,
    activateAccount: notImplemented,
    getInvitation: notImplemented,
    acceptInvitation: notImplemented,
    updateProfile: async (input) => {
      const persona = getPersona()
      if (!persona) throw new ApiError('unauthenticated')
      Object.assign(store.users[persona], input)
      const employeeId = session()?.memberships[0]?.employeeId
      if (employeeId) Object.assign(find(store.employees, employeeId), input)
      return copy(store.users[persona])
    },
    deactivateAccount: notImplemented,
    listPlans: async () => copy(DEFAULT_PLANS),

    /* ── Organisation ─────────────────────────────────────────────── */

    listOrganisations: async () => copy(session()?.memberships ?? []),
    createOrganisation: notImplemented,
    getOrganisation: async (slug) => copy(access(slug).organisation),
    getOnboarding: async (slug) => copy(access(slug).organisation),
    updateOrganisation: async (slug, patch) => {
      const { organisation } = ownerOnly(slug)
      const { settings, ...rest } = patch
      Object.assign(organisation, rest)
      if (settings) Object.assign(organisation.settings, settings)
      return copy(organisation)
    },
    setOnboardingStep: async (slug, step) => {
      const { organisation } = ownerOnly(slug)
      organisation.onboardingStep = step
      return copy(organisation)
    },
    listAuditLogs: async (slug) => {
      ownerOnly(slug)
      return []
    },

    /* ── Employees ────────────────────────────────────────────────── */

    listEmployees: async (slug) => {
      const { organisation, inScope } = access(slug)
      return copy(employeesOf(organisation.id).filter((item) => inScope(item.workplaceId)))
    },
    getEmployee: async (slug, id) => {
      const { organisation, inScope } = access(slug)
      const employee = find(store.employees, id, organisation.id)
      if (!inScope(employee.workplaceId)) throw new ApiError('forbidden')
      return copy(employee)
    },
    createEmployee: async (slug, input) => {
      const { organisation } = ownerOnly(slug)
      const employeeCode = input.employeeCode?.trim() || nextEmployeeCode(organisation.id)
      assertUniqueEmployee(organisation.id, { email: input.email, employeeCode })
      const now = new Date().toISOString()
      const employee: Employee = {
        ...input,
        employeeCode,
        id: nextId('emp'),
        organisationId: organisation.id,
        supervisedWorkplaceIds: input.role === 'supervisor' && input.workplaceId ? [input.workplaceId] : [],
        status: 'invited',
        createdAt: now,
        invitedAt: now,
        attendanceRegistrationState: 'not_registered',
        attendanceReady: false,
        approvedAttendanceDeviceId: null,
      }
      store.employees.push(employee)
      return copy(employee)
    },
    updateEmployee: async (slug, id, input) => {
      const { organisation } = ownerOnly(slug)
      const employee = find(store.employees, id, organisation.id)
      if (employee.status === 'removed') throw new ApiError('not_found')
      const employeeCode = input.employeeCode?.trim() || employee.employeeCode
      assertUniqueEmployee(organisation.id, { email: input.email, employeeCode }, id)
      Object.assign(employee, input, {
        employeeCode,
        supervisedWorkplaceIds: input.role === 'supervisor' && input.workplaceId ? [input.workplaceId] : [],
      })
      return copy(employee)
    },
    setEmployeeActive: async (slug, id, active) => {
      const { organisation } = ownerOnly(slug)
      const employee = find(store.employees, id, organisation.id)
      if (employee.status === 'removed') throw new ApiError('not_found')
      employee.status = active ? 'active' : 'deactivated'
      employee.deactivatedAt = active ? undefined : new Date().toISOString()
      return copy(employee)
    },
    removeEmployee: async (slug, id) => {
      const { organisation, membership } = ownerOnly(slug)
      if (membership.employeeId === id) {
        throw new ApiError('conflict', 'You cannot remove your own employee profile.')
      }
      const employee = find(store.employees, id, organisation.id)
      if (employee.status === 'removed') throw new ApiError('not_found')
      employee.status = 'removed'
      employee.deactivatedAt ??= new Date().toISOString()
    },
    getEmployeeInvitationStatus: async (slug, id): Promise<EmployeeInvitationStatus> => {
      const { organisation, inScope } = access(slug)
      const employee = find(store.employees, id, organisation.id)
      if (employee.status === 'removed') throw new ApiError('not_found')
      if (!inScope(employee.workplaceId)) throw new ApiError('forbidden')
      if (employee.status === 'active') {
        return {
          status: 'accepted',
          expiresAt: null,
          validityHours: 72,
          lastSendingAttemptAt: employee.invitedAt ?? null,
          deliveryStatus: 'accepted',
          attempts: employee.invitedAt ? 1 : 0,
          providerAccepted: true,
          confirmedDelivery: false,
          failureReason: null,
          resendPermitted: false,
        }
      }
      if (employee.status === 'deactivated') {
        return {
          status: 'revoked',
          expiresAt: null,
          validityHours: 72,
          lastSendingAttemptAt: employee.invitedAt ?? null,
          deliveryStatus: 'not_sent',
          attempts: employee.invitedAt ? 1 : 0,
          providerAccepted: false,
          confirmedDelivery: false,
          failureReason: null,
          resendPermitted: false,
        }
      }
      return {
        status: employee.invitedAt ? 'pending' : 'not_invited',
        expiresAt: employee.invitedAt ? addMinutes(new Date(employee.invitedAt), 72 * 60).toISOString() : null,
        validityHours: 72,
        lastSendingAttemptAt: employee.invitedAt ?? null,
        deliveryStatus: employee.invitedAt ? 'queued' : 'not_sent',
        attempts: employee.invitedAt ? 1 : 0,
        providerAccepted: false,
        confirmedDelivery: false,
        failureReason: null,
        resendPermitted: true,
      }
    },
    resendInvitation: async (slug, id) => {
      const { organisation } = ownerOnly(slug)
      find(store.employees, id, organisation.id).invitedAt = new Date().toISOString()
    },
    createEmployeeActivationLink: async (slug, id) => {
      const { organisation } = ownerOnly(slug)
      find(store.employees, id, organisation.id)
      return { activationLink: `/invitation?token=sample` }
    },

    /* ── Workplaces ───────────────────────────────────────────────── */

    listWorkplaces: async (slug) => {
      const { organisation, membership, inScope } = access(slug)
      return copy(workplacesOf(organisation.id).filter((item) => inScope(item.id))).map((item) =>
        membership.role === 'owner' ? item : { ...item, credentials: null },
      )
    },
    getWorkplace: async (slug, id) => {
      const { organisation, membership, inScope } = access(slug)
      const workplace = find(store.workplaces, id, organisation.id)
      if (!inScope(workplace.id)) throw new ApiError('forbidden')
      return copy(membership.role === 'owner' ? workplace : { ...workplace, credentials: null })
    },
    createWorkplace: async (slug, input) => {
      const { organisation } = ownerOnly(slug)
      const { confirmation, ...fields } = input
      if (!confirmation) throw new ApiError('validation', 'Confirm the workplace location.')
      const now = new Date().toISOString()
      const workplace: Workplace = {
        status: 'active',
        ...fields,
        ...confirmation,
        locationConfirmedAt: now,
        id: nextId('wp'),
        organisationId: organisation.id,
        createdAt: now,
        credentials: {
          qrToken: randomToken(),
          pin: randomDigits(organisation.settings.pinLength),
          updatedAt: now,
        },
      }
      store.workplaces.push(workplace)
      return copy(workplace)
    },
    updateWorkplace: async (slug, id, input) => {
      const { organisation } = ownerOnly(slug)
      const { confirmation, ...fields } = input
      const workplace = find(store.workplaces, id, organisation.id)
      if (confirmation) Object.assign(workplace, {
        locationAccuracyMetres: null,
        locationCapturedAt: null,
        locationConfirmedAt: new Date().toISOString(),
      }, confirmation)
      return copy(Object.assign(workplace, fields))
    },
    deleteWorkplace: async (slug, id) => {
      const { organisation } = ownerOnly(slug)
      const workplace = find(store.workplaces, id, organisation.id)
      store.workplaces.splice(store.workplaces.indexOf(workplace), 1)
      for (const employee of employeesOf(organisation.id)) {
        if (employee.workplaceId === id) employee.workplaceId = null
      }
    },
    revealWorkplacePin: async (slug, id) => {
      const { organisation } = ownerOnly(slug)
      const credentials = find(store.workplaces, id, organisation.id).credentials!
      return { pin: credentials.pin ?? null, updatedAt: credentials.updatedAt }
    },
    regenerateWorkplaceCredential: async (slug, id, credential) => {
      const { organisation } = ownerOnly(slug)
      const workplace = find(store.workplaces, id, organisation.id)
      const current = workplace.credentials!
      workplace.credentials = {
        qrToken: credential === 'qr' || credential === 'both' ? randomToken() : current.qrToken,
        pin: credential === 'pin' || credential === 'both' ? randomDigits(organisation.settings.pinLength) : current.pin,
        updatedAt: new Date().toISOString(),
      }
      return copy(workplace)
    },

    /* ── Schedules ────────────────────────────────────────────────── */

    listSchedules: async (slug) => {
      const { organisation, membership, inScope } = access(slug)
      const assigned = new Set(employeesOf(organisation.id).filter(e => inScope(e.workplaceId)).map(e => e.scheduleId))
      return copy(store.schedules.filter((item) => item.organisationId === organisation.id && (membership.role === 'owner' || assigned.has(item.id))))
    },
    createSchedule: async (slug, input) => {
      const { organisation } = ownerOnly(slug)
      const schedule = { ...input, id: nextId('sch'), organisationId: organisation.id }
      store.schedules.push(schedule)
      return copy(schedule)
    },
    updateSchedule: async (slug, id, input) => {
      const { organisation } = ownerOnly(slug)
      return copy(Object.assign(find(store.schedules, id, organisation.id), input))
    },
    deleteSchedule: async (slug, id) => {
      const { organisation } = ownerOnly(slug)
      find(store.schedules, id, organisation.id)
      if (employeesOf(organisation.id).some((item) => item.scheduleId === id && item.status !== 'deactivated')) {
        throw new ApiError('conflict', 'Move the assigned employees to another schedule before deleting this one.')
      }
      store.schedules = store.schedules.filter((item) => item.id !== id)
    },

    /* ── Attendance ───────────────────────────────────────────────── */

    listAttendance: async (slug, range) => {
      const { organisation, inScope } = access(slug)
      return copy(
        store.attendance.filter(
          (item) =>
            item.organisationId === organisation.id &&
            item.date >= range.from &&
            item.date <= range.to &&
            (!range.workplaceId || item.workplaceId === range.workplaceId) &&
            (!range.employeeId || item.employeeId === range.employeeId) &&
            inScope(item.workplaceId),
        ),
      )
    },
    listLiveAttendance: async (slug, range) => api.listAttendance(slug, range),
    listAttendanceRecords: async (slug, range) => api.listAttendance(slug, range),
    listTimesheets: async (slug, range) => api.listAttendance(slug, range),
    listAttendanceAttempts: async (slug, range) => {
      const { organisation, inScope } = access(slug)
      return copy(
        store.attempts.filter((item) => {
          const date = localDate(item.at, organisation.timezone)
          return (
            item.organisationId === organisation.id &&
            date >= range.from &&
            date <= range.to &&
            (!range.workplaceId || item.workplaceId === range.workplaceId) &&
            (!range.employeeId || item.employeeId === range.employeeId) &&
            inScope(item.workplaceId)
          )
        }),
      )
    },
    getDashboardSummary: async (slug, range) => {
      const { organisation, inScope } = access(slug)
      return copy(buildDashboardAnalyticsData(organisation, inScope, range).attendance)
    },
    getDashboardAnalytics: async (slug, range) => {
      const { organisation, inScope } = access(slug)
      return copy(buildDashboardAnalyticsData(organisation, inScope, range))
    },
    getReportTrends: notImplemented,
    downloadReportCsv: notImplemented,
    createStoredExport: notImplemented,
    getStoredExportUrl: notImplemented,
    listCorrections: async (slug) => {
      const { organisation, inScope } = access(slug)
      const visible = new Set(
        employeesOf(organisation.id)
          .filter((item) => inScope(item.workplaceId))
          .map((item) => item.id),
      )
      return copy(
        store.corrections
          .filter((item) => item.organisationId === organisation.id && visible.has(item.employeeId))
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
      )
    },
    reviewCorrection: async (slug, id, review) => {
      const { organisation, user, inScope } = access(slug)
      const request = find(store.corrections, id, organisation.id)
      const employee = find(store.employees, request.employeeId, organisation.id)
      if (!inScope(employee.workplaceId)) throw new ApiError('forbidden')
      if (request.status !== 'pending') throw new ApiError('conflict')

      const now = new Date().toISOString()
      if (review.decision === 'approved') {
        const record = recordFor(employee.id, request.date) ?? newRecord(employee, request.date)
        // The values first recorded are preserved; a correction never overwrites history.
        record.original ??= {
          checkInAt: record.checkIn?.at ?? null,
          checkOutAt: record.checkOut?.at ?? null,
        }
        const corrected = (date: ISODate, time: string): AttendanceEvent => ({
          at: toInstant(date, time, organisation.timezone).toISOString(),
          method: 'correction',
          verification: 'corrected',
          correctionId: request.id,
        })
        if (request.proposedCheckIn) record.checkIn = corrected(request.date, request.proposedCheckIn)
        if (request.proposedCheckOut) {
          const nextDay =
            isOvernight(record.scheduledStart, record.scheduledEnd) &&
            request.proposedCheckOut < record.scheduledStart
          record.checkOut = corrected(
            nextDay ? addDays(request.date, 1) : request.date,
            request.proposedCheckOut,
          )
        }
      }
      request.status = review.decision
      request.history.push({
        at: now,
        actorName: user.fullName,
        action: review.decision,
        note: review.note?.trim() || undefined,
      })
      return copy(request)
    },

    /* ── Notifications ────────────────────────────────────────────── */

    listNotifications: async (slug) => {
      const { organisation, membership, inScope } = access(slug)
      return copy(
        store.notifications.filter(
          (item) =>
            item.organisationId === organisation.id &&
            (membership.role === 'owner' || (item.kind !== 'subscription' && inScope(item.workplaceId))),
        ),
      )
    },
    markNotificationsRead: async (slug, ids) => {
      const { organisation, membership, inScope } = access(slug)
      const now = new Date().toISOString()
      for (const item of store.notifications) {
        if (item.organisationId !== organisation.id || item.readAt) continue
        if (membership.role === 'supervisor' && (item.kind === 'subscription' || !inScope(item.workplaceId))) continue
        if (ids === 'all' || ids.includes(item.id)) item.readAt = now
      }
    },

    /* ── Subscription ─────────────────────────────────────────────── */

    getSubscription: async (slug) => subscriptionOf(ownerOnly(slug).organisation.id),
    listPayments: async (slug) => {
      const { organisation } = ownerOnly(slug)
      return copy(store.payments.filter((item) => item.organisationId === organisation.id))
    },
    submitPayment: async (slug, input) => {
      const { organisation } = ownerOnly(slug)
      const plan = DEFAULT_PLANS.find((item) => item.id === input.planId)
      if (!plan || plan.monthlyPrice === null) throw new ApiError('validation')
      const payment = {
        id: nextId('pay'),
        organisationId: organisation.id,
        organisationName: organisation.name,
        planId: plan.id,
        amount: plan.monthlyPrice,
        method: input.method,
        reference: input.reference.trim(),
        status: 'awaiting_confirmation' as const,
        submittedAt: new Date().toISOString(),
        reviewedAt: null,
      }
      store.payments.unshift(payment)
      return copy(payment)
    },

    /* ── Employee self-service ────────────────────────────────────── */

    getMyWorkContext: async () => {
      const { organisation, employee } = me()
      const workplace = store.workplaces.find((item) => item.id === employee.workplaceId)
      const schedule = store.schedules.find((item) => item.id === employee.scheduleId) ?? null
      const today = localDate(new Date(), organisation.timezone)
      const todayRecord = recordFor(employee.id, today) ?? null
      const openSession =
        todayRecord?.checkIn && !todayRecord.checkOut
          ? todayRecord
          : (() => {
              const yesterday = recordFor(employee.id, addDays(today, -1))
              return yesterday?.checkIn &&
                !yesterday.checkOut &&
                isOvernight(yesterday.scheduledStart, yesterday.scheduledEnd)
                ? yesterday
                : null
            })()
      const complete = Boolean(!openSession && todayRecord?.checkIn && todayRecord?.checkOut)
      return copy({
        organisation: {
          id: organisation.id,
          slug: organisation.slug,
          name: organisation.name,
          timezone: organisation.timezone,
          pinLength: organisation.settings.pinLength,
          allowPinEntry: organisation.settings.allowPinEntry ?? false,
        },
        employee,
        // Employees never receive workplace credentials.
        workplace: workplace
          ? {
              id: workplace.id,
              name: workplace.name,
              address: workplace.address,
              latitude: workplace.latitude,
              longitude: workplace.longitude,
              radiusMeters: workplace.radiusMeters,
              geofenceEnabled: workplace.geofenceEnabled,
              timezone: organisation.timezone,
            }
          : null,
        schedule,
        deviceRegistration: {
          status: 'registered',
          detail: 'registered_and_approved',
          policy: 'optional',
          deviceRequired: false,
          canClockInWithDevice: true,
          approvedDeviceReference: null,
          revocationReason: null,
        },
        clockInEligibility: !schedule
          ? {
              eligible: false,
              action: null,
              code: 'missing_schedule_assignment',
              message: 'No work schedule is assigned to your profile yet.',
              windowOpensAt: null,
              windowClosesAt: null,
            }
          : complete
            ? {
                eligible: false,
                action: null,
                code: 'duplicate_check_in',
                message: 'Your attendance for this shift is already recorded.',
                windowOpensAt: null,
                windowClosesAt: null,
              }
            : {
                eligible: true,
                action: openSession || todayRecord?.checkIn ? 'CHECK_OUT' : 'CHECK_IN',
                code: null,
                message: null,
                windowOpensAt: null,
                windowClosesAt: null,
              },
      })
    },
    listMyAttendance: async (_slug, range) => {
      const { employee } = me()
      return copy(
        store.attendance.filter(
          (item) => item.employeeId === employee.id && item.date >= range.from && item.date <= range.to,
        ),
      )
    },
    submitAttendance: async (_slug, input) => {
      const { organisation, employee } = me()
      const now = new Date()
      const timezone = organisation.timezone
      const candidates = workplacesOf(organisation.id).filter((item) => item.status === 'active')

      const reject = (reason: 'outside_boundary' | 'low_accuracy' | 'invalid_qr' | 'invalid_pin' | 'workplace_not_assigned', workplaceId: string | null, extra: { distanceMeters?: number; radiusMeters?: number } = {}) => {
        store.attempts.push({
          id: nextId('try'),
          organisationId: organisation.id,
          employeeId: employee.id,
          workplaceId,
          at: now.toISOString(),
          action: input.action,
          reason,
          distanceMeters: extra.distanceMeters,
        })
        return { ok: false as const, code: reason, ...extra }
      }

      let workplace: Workplace | undefined
      if (input.method === 'pin') {
        const windowStart = now.getTime() - PIN_WINDOW_MINUTES * 60_000
        const recentFailures = failedPins.filter((time) => time > windowStart)
        if (recentFailures.length >= PIN_ATTEMPT_LIMIT) return { ok: false, code: 'rate_limited' }
        workplace = organisation.settings.allowPinEntry
          ? candidates.find((item) => item.credentials?.pin === input.credential)
          : undefined
        if (!workplace) {
          failedPins.push(now.getTime())
          return reject('invalid_pin', null)
        }
      } else {
        workplace = candidates.find((item) => item.credentials?.qrToken === input.credential)
        if (!workplace) return reject('invalid_qr', null)
      }
      if (workplace.id !== employee.workplaceId) return reject('workplace_not_assigned', workplace.id)

      const proximity = checkProximity(input.position, workplace, organisation.settings.minGpsAccuracyMeters ?? 50)
      if (!proximity.ok) {
        return reject(proximity.reason, workplace.id, {
          distanceMeters: Math.round(proximity.distanceMeters),
          radiusMeters: workplace.radiusMeters,
        })
      }

      const today = localDate(now, timezone)
      const yesterday = recordFor(employee.id, addDays(today, -1))
      // An overnight shift that started yesterday is still the open record.
      const open =
        yesterday?.checkIn && !yesterday.checkOut && isOvernight(yesterday.scheduledStart, yesterday.scheduledEnd)
          ? yesterday
          : recordFor(employee.id, today)

      if (input.action === 'check_in' && open?.checkIn) {
        return { ok: false, code: open.checkOut ? 'already_complete' : 'duplicate_check_in', record: copy(open) }
      }
      if (input.action === 'check_out') {
        if (!open?.checkIn) return { ok: false, code: 'no_open_check_in' }
        if (open.checkOut) return { ok: false, code: 'already_complete', record: copy(open) }
      }

      // Server time is authoritative. Offline captures keep the device time and wait for review.
      const event: AttendanceEvent = {
        at: input.capturedOffline ? input.deviceTime : now.toISOString(),
        deviceAt: input.deviceTime,
        method: input.method,
        verification: input.capturedOffline ? 'pending_review' : 'verified',
        distanceMeters: Math.round(proximity.distanceMeters),
        accuracyMeters: Math.round(input.position.accuracyMeters),
      }
      const record = open ?? newRecord(employee, today)
      if (input.action === 'check_in') record.checkIn = event
      else record.checkOut = event

      const schedule = store.schedules.find((item) => item.id === employee.scheduleId) ?? null
      const resolved = resolveDay({
        date: record.date,
        now: addMinutes(now, 1),
        timezone,
        employee,
        schedule,
        workplace,
        record,
      })
      return {
        ok: true,
        action: input.action,
        record: copy(record),
        workplaceName: workplace.name,
        status: resolved?.status ?? 'on_time',
      }
    },
    getAttendanceReceiptByRequest: notImplemented,
    listMyCorrections: async () => {
      const { employee } = me()
      return copy(
        store.corrections
          .filter((item) => item.employeeId === employee.id)
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
      )
    },
    createCorrection: async (_slug, input) => {
      const { organisation, employee, user } = me()
      const fingerprint = JSON.stringify({
        date: input.date,
        type: input.type,
        proposedCheckIn: input.proposedCheckIn ?? null,
        proposedCheckOut: input.proposedCheckOut ?? null,
        reason: input.reason.trim(),
        supportingInfo: input.supportingInfo?.trim() ?? null,
      })
      if (input.clientRequestId) {
        const previous = correctionIdempotency.get(input.clientRequestId)
        if (previous) {
          if (previous.fingerprint !== fingerprint) {
            throw new ApiError(
              'conflict',
              'This request ID was already used for a different correction. Review your entries and submit again.',
            )
          }
          return copy(previous.request)
        }
      }
      if (store.corrections.some((item) => item.employeeId === employee.id && item.date === input.date && item.status === 'pending')) {
        throw new ApiError('conflict', 'You already have a request waiting for review for this date.')
      }
      const record = recordFor(employee.id, input.date)
      const now = new Date().toISOString()
      const request = {
        ...input,
        id: nextId('cor'),
        organisationId: organisation.id,
        employeeId: employee.id,
        status: 'pending' as const,
        submittedAt: now,
        originalCheckInAt: record?.checkIn?.at ?? null,
        originalCheckOutAt: record?.checkOut?.at ?? null,
        history: [{ at: now, actorName: user.fullName, action: 'submitted' as const }],
      }
      store.corrections.push(request)
      if (input.clientRequestId) {
        correctionIdempotency.set(input.clientRequestId, { fingerprint, request: copy(request) })
      }
      store.notifications.unshift({
        id: nextId('ntf'),
        organisationId: organisation.id,
        kind: 'correction_request',
        title: `${employee.fullName} asked for a correction`,
        body: input.reason,
        createdAt: now,
        readAt: null,
        target: 'attendance/corrections',
        workplaceId: employee.workplaceId ?? undefined,
      })
      return copy(request)
    },

    /* ── Platform administration ──────────────────────────────────── */

    listTenants: async () => {
      platform()
      return copy(store.tenants.map(t => {
        const org = store.organisations.find(o => o.id === t.id)
        return org ? { ...t, name: org.name, employeeCount: subscriptionOf(t.id).activeEmployees } : t
      }))
    },
    updateTenant: async (id, patch) => {
      platform()
      const tenant = find(store.tenants, id)
      Object.assign(tenant, patch)
      const subscription = store.subscriptions.find((item) => item.organisationId === id)
      if (subscription) {
        if (patch.planId) subscription.planId = patch.planId
        if (patch.trialEndsAt) subscription.trialEndsAt = patch.trialEndsAt
        if (patch.status) {
          subscription.status = patch.status === 'trial' ? 'trialing' : patch.status
        }
      }
      return copy(tenant)
    },
    listAllPayments: async () => {
      platform()
      return copy(store.payments)
    },
    reviewPayment: async (id, decision) => {
      platform()
      const payment = find(store.payments, id)
      if (payment.status !== 'awaiting_confirmation') throw new ApiError('conflict')
      const now = new Date()
      payment.status = decision
      payment.reviewedAt = now.toISOString()
      if (decision === 'confirmed') {
        const periodEnd = addMinutes(now, 30 * 24 * 60).toISOString()
        const tenant = store.tenants.find((item) => item.id === payment.organisationId)
        if (tenant) Object.assign(tenant, { status: 'active', planId: payment.planId, trialEndsAt: null })
        const subscription = store.subscriptions.find((item) => item.organisationId === payment.organisationId)
        if (subscription) {
          Object.assign(subscription, { status: 'active', planId: payment.planId, trialEndsAt: null, currentPeriodEnd: periodEnd })
        }
      }
      return copy(payment)
    },
    listSupportTickets: async () => {
      platform()
      return copy(store.tickets)
    },
    updateSupportTicket: async (id, status) => {
      platform()
      return copy(Object.assign(find(store.tickets, id), { status, updatedAt: new Date().toISOString() }))
    },
    listSupportAccess: async () => {
      platform()
      return copy(store.accessGrants)
    },
    requestSupportAccess: async (input) => {
      const { user } = platform()
      const tenant = find(store.tenants, input.organisationId)
      const now = new Date()
      const grant = {
        id: nextId('acc'),
        organisationId: tenant.id,
        organisationName: tenant.name,
        grantedTo: user.fullName,
        reason: input.reason.trim(),
        grantedAt: now.toISOString(),
        expiresAt: addMinutes(now, input.hours * 60).toISOString(),
      }
      store.accessGrants.unshift(grant)
      return copy(grant)
    },
    getPlatformHealth: async () => {
      platform()
      return {
        checkedAt: new Date().toISOString(),
        services: [
          { id: 'attendance', name: 'Attendance recording', state: 'operational' },
          { id: 'accounts', name: 'Sign-in and accounts', state: 'operational' },
          { id: 'notifications', name: 'Notifications', state: 'operational' },
          { id: 'exports', name: 'Reports and exports', state: 'operational' },
        ],
      }
    },
    requestPlatformPasswordReset: notImplemented,
    resetPlatformPassword: notImplemented,
    previewPlatformInvitation: notImplemented,
    enrolPlatformInvitation: notImplemented,
    activatePlatformInvitation: notImplemented,
    listPlatformAdmins: async () => {
      platform()
      return copy(platformAdmins)
    },
    updatePlatformAdminStatus: async (id, status) => {
      const { user } = platform()
      const target = find(platformAdmins, id)
      if (target.userId === user.id && status !== 'ACTIVE') {
        throw new ApiError('conflict', 'You cannot suspend or revoke your own Super Admin account.')
      }
      const activeCount = platformAdmins.filter((item) => item.status === 'ACTIVE').length
      if (target.status === 'ACTIVE' && status !== 'ACTIVE' && activeCount <= 1) {
        throw new ApiError('conflict', 'At least one active Super Administrator with MFA must remain.')
      }
      target.status = status
      if (status === 'REVOKED') target.revokedAt = new Date().toISOString()
      platformAuditLogs.unshift({
        id: nextId('paud'),
        userId: target.userId,
        actorUserId: user.id,
        targetUserId: target.userId,
        action: `PLATFORM_ADMIN_${status}`,
        metadata: { email: target.email },
        createdAt: new Date().toISOString(),
      })
      return copy(target)
    },
    revokePlatformAdminSessions: async (id) => {
      const { user } = platform()
      const target = find(platformAdmins, id)
      platformAuditLogs.unshift({
        id: nextId('paud'),
        userId: target.userId,
        actorUserId: user.id,
        targetUserId: target.userId,
        action: 'PLATFORM_ADMIN_SESSIONS_REVOKED',
        metadata: { email: target.email },
        createdAt: new Date().toISOString(),
      })
    },
    listPlatformAdminInvitations: async () => {
      platform()
      return copy(platformInvitations)
    },
    invitePlatformAdmin: async ({ email, fullName }) => {
      const { user } = platform()
      const normalizedEmail = email.trim().toLowerCase()
      if (platformAdmins.some((item) => item.email.toLowerCase() === normalizedEmail && item.status !== 'REVOKED')) {
        throw new ApiError('conflict', 'A Super Administrator already exists for this email address.')
      }
      const now = new Date()
      const invitation: PlatformAdminInvitation = {
        id: nextId('pinv'),
        email: normalizedEmail,
        fullName: fullName.trim(),
        kind: 'invite',
        status: 'pending',
        expiresAt: addMinutes(now, 48 * 60).toISOString(),
        acceptedAt: null,
        revokedAt: null,
        emailVerifiedAt: null,
        createdAt: now.toISOString(),
      }
      platformInvitations.unshift(invitation)
      platformAuditLogs.unshift({
        id: nextId('paud'),
        userId: null,
        actorUserId: user.id,
        targetUserId: null,
        action: 'PLATFORM_ADMIN_INVITED',
        metadata: { email: normalizedEmail },
        createdAt: now.toISOString(),
      })
      return copy(invitation)
    },
    resendPlatformAdminInvitation: async (id) => {
      const { user } = platform()
      const invitation = find(platformInvitations, id)
      if (invitation.status === 'accepted' || invitation.status === 'revoked') {
        throw new ApiError('conflict', 'This invitation can no longer be resent.')
      }
      const now = new Date()
      invitation.status = 'pending'
      invitation.expiresAt = addMinutes(now, 48 * 60).toISOString()
      platformAuditLogs.unshift({
        id: nextId('paud'),
        userId: null,
        actorUserId: user.id,
        targetUserId: null,
        action: 'PLATFORM_ADMIN_INVITATION_RESENT',
        metadata: { email: invitation.email },
        createdAt: now.toISOString(),
      })
      return copy(invitation)
    },
    revokePlatformAdminInvitation: async (id) => {
      const { user } = platform()
      const invitation = find(platformInvitations, id)
      invitation.status = 'revoked'
      invitation.revokedAt = new Date().toISOString()
      platformAuditLogs.unshift({
        id: nextId('paud'),
        userId: null,
        actorUserId: user.id,
        targetUserId: null,
        action: 'PLATFORM_ADMIN_INVITATION_REVOKED',
        metadata: { email: invitation.email },
        createdAt: new Date().toISOString(),
      })
    },
    listPlatformAuditLogs: async () => {
      platform()
      return copy(platformAuditLogs)
    },
    getPlatformMailStatus: async () => {
      platform()
      return copy(platformMailStatus)
    },
  }
  return new Proxy(api, {
    get(target, method: keyof NthawiApi) {
      const fn = target[method]
      if (typeof fn !== 'function' || method.startsWith('get') || method.startsWith('list') || method === 'downloadReportCsv') return fn
      return async (...args: unknown[]) => {
        const result = await Reflect.apply(fn, target, args)
        try { sessionStorage.setItem(key, JSON.stringify(store)) } catch { /* Memory-only preview. */ }
        return result
      }
    }
  })
}
