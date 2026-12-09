import type { components } from '@/docs/contracts/v1/api-types'
import { isRejectedAttendanceReceipt, type AttendanceAttemptReceipt } from '@/lib/api/attendance'
import { getApiClient } from '@/lib/api/client'
import type { AttendanceFilterRange } from '@/lib/api/contract'
import { ApiError } from '@/lib/api/errors'
import type {
  AttendanceAttempt,
  AttendanceRecord,
  AttendanceResult,
  AttendanceStatus,
  AttendanceSubmission,
  MyWorkContext,
} from '@/lib/domain/types'
import { mapEmployee, mapSchedule, mapWorkplace } from './workforce'

type AttendanceRecordResponse = components['schemas']['AttendanceRecordResponse']
type AttendanceContextResponse = components['schemas']['AttendanceContextResponse']
type AttendanceAttemptListItemResponse = components['schemas']['AttendanceAttemptListItemResponse']

export function mapAttendanceRecord(record: AttendanceRecordResponse): AttendanceRecord {
  return {
    id: record.id,
    organisationId: record.organisationId,
    employeeId: record.employeeId,
    workplaceId: record.workplaceId,
    date: record.date,
    scheduledStart: record.scheduledStart,
    scheduledEnd: record.scheduledEnd,
    graceMinutes: record.graceMinutes,
    breakMinutes: record.breakMinutes,
    timezone: record.timezone,
    scheduledStartAt: record.scheduledStartAt,
    scheduledEndAt: record.scheduledEndAt,
    serverAttendanceStatus: record.attendanceStatus,
    arrivalStatus: record.arrivalStatus,
    sessionStatus: record.sessionStatus,
    grossDurationSeconds: record.grossDurationSeconds,
    checkIn: record.checkIn
      ? {
          at: record.checkIn.at,
          method: record.checkIn.method,
          verification: record.checkIn.verification,
        }
      : undefined,
    checkOut: record.checkOut
      ? {
          at: record.checkOut.at,
          method: record.checkOut.method,
          verification: record.checkOut.verification,
        }
      : undefined,
  }
}

export function mapWorkContext(ctx: AttendanceContextResponse): MyWorkContext {
  return {
    organisation: {
      id: ctx.organisation.id,
      slug: ctx.organisation.slug,
      name: ctx.organisation.name,
      timezone: ctx.organisation.timezone,
      pinLength: ctx.organisation.pinLength,
      allowPinEntry: ctx.organisation.allowPinEntry,
      attendanceSecurity: ctx.organisation.attendanceSecurity,
    },
    employee: mapEmployee(ctx.employee),
    workplace: ctx.workplace ? mapWorkplace(ctx.workplace) : null,
    schedule: ctx.schedule ? mapSchedule(ctx.schedule) : null,
    date: ctx.date,
    scheduleDay: ctx.scheduleDay,
    records: ctx.records?.map(mapAttendanceRecord),
    openSession: ctx.openSession ? mapAttendanceRecord(ctx.openSession) : null,
    deviceRegistration: ctx.deviceRegistration,
    clockInEligibility: ctx.clockInEligibility,
  }
}

export function mapAttendanceAttempt(item: AttendanceAttemptListItemResponse): AttendanceAttempt {
  return {
    id: item.id,
    organisationId: item.organisationId,
    employeeId: item.employeeId,
    workplaceId: item.workplaceId,
    at: item.at,
    action: item.action,
    reason: item.reason ?? item.rejectionReason ?? 'rejected',
    distanceMeters: item.distanceMeters ?? undefined,
  }
}

export function mapAttendanceReceipt(
  receipt: AttendanceAttemptReceipt,
  fallbackAction: 'check_in' | 'check_out' = 'check_in',
): AttendanceResult {
  if (isRejectedAttendanceReceipt(receipt)) {
    return {
      ok: false,
      attemptId: receipt.attemptId,
      verificationStatus: receipt.verificationStatus,
      code: receipt.error.code,
      detail: receipt.error.detail,
      canRetry: receipt.error.canRetry,
      canRequestCorrection: receipt.error.canRequestCorrection,
    }
  }
  const data = receipt.data
  const mappedRecord = mapAttendanceRecord(data.record)
  const action = data.action === 'CHECK_OUT' ? 'check_out' : data.action === 'CHECK_IN' ? 'check_in' : fallbackAction
  const status: AttendanceStatus = data.attendanceStatus === 'LATE' ? 'late' : 'on_time'
  return {
    ok: true,
    attemptId: data.attemptId,
    action,
    record: mappedRecord,
    workplaceName: data.workplace.name,
    status,
    distanceMetres: data.distanceMetres,
    verificationStatus: data.verificationStatus,
  }
}

function buildRangeQuery(range: AttendanceFilterRange) {
  return {
    from: range.from,
    to: range.to,
    ...(range.workplaceId ? { workplaceId: range.workplaceId } : {}),
    ...(range.employeeId ? { employeeId: range.employeeId } : {}),
  }
}

/**
 * Build the exact credential/location payload bound by the backend challenge.
 * The clock signs this same object, so changing any field invalidates the
 * assertion and the server rejects the attempt.
 */
export function buildAttemptCredential(input: Pick<AttendanceSubmission, 'method' | 'credential' | 'workplaceId'>): components['schemas']['AttemptInput']['credential'] {
  if (input.method === 'qr') return { method: 'QR', token: input.credential }
  if (!input.workplaceId) {
    throw new ApiError('validation', 'No active workplace is assigned for PIN clocking.')
  }
  return { method: 'PIN', workplaceId: input.workplaceId, pin: input.credential }
}

export function buildAttemptLocation(input: Pick<AttendanceSubmission, 'position' | 'deviceTime'>): components['schemas']['AttemptInput']['location'] {
  return {
    latitude: input.position.latitude,
    longitude: input.position.longitude,
    accuracyMetres: input.position.accuracyMeters,
    capturedAt: input.deviceTime,
  }
}

export const attendanceService = {
  async getMyWorkContext(org: string): Promise<MyWorkContext> {
    const ctx = await getApiClient().request('/organisations/{org}/attendance/me/today', 'get', {
      pathParams: { org },
    })
    return mapWorkContext(ctx)
  },

  async listMyAttendance(
    org: string,
    range: AttendanceFilterRange,
  ): Promise<AttendanceRecord[]> {
    const rows = await getApiClient().request(
      '/organisations/{org}/attendance/me/history',
      'get',
      {
        pathParams: { org },
        query: buildRangeQuery(range),
      },
    )
    return rows.map(mapAttendanceRecord)
  },

  async submitAttendance(org: string, input: AttendanceSubmission): Promise<AttendanceResult> {
    const clientRequestId = input.clientRequestId ?? crypto.randomUUID()
    const action = input.action === 'check_out' ? 'CHECK_OUT' : 'CHECK_IN'

    const credential = buildAttemptCredential(input)
    const location = buildAttemptLocation(input)

    const receipt = await getApiClient().request(
      '/organisations/{org}/attendance/attempts',
      'post',
      {
        pathParams: { org },
        body: {
          clientRequestId,
          action,
          credential,
          ...(input.assertion ? { assertion: input.assertion } : {}),
          location,
        },
      },
    )
    return mapAttendanceReceipt(receipt, input.action)
  },

  async getAttendanceReceiptByRequest(
    org: string,
    clientRequestId: string,
  ): Promise<AttendanceResult> {
    const receipt = await getApiClient().request(
      '/organisations/{org}/attendance/attempts/by-request/{id}',
      'get',
      {
        pathParams: { org, id: clientRequestId },
      },
    )
    return mapAttendanceReceipt(receipt)
  },

  async listAttendance(org: string, range: AttendanceFilterRange): Promise<AttendanceRecord[]> {
    const rows = await getApiClient().request('/organisations/{org}/attendance', 'get', {
      pathParams: { org },
      query: buildRangeQuery(range),
    })
    return rows.map(mapAttendanceRecord)
  },

  async listLiveAttendance(
    org: string,
    range: AttendanceFilterRange,
  ): Promise<AttendanceRecord[]> {
    const rows = await getApiClient().request('/organisations/{org}/attendance/live', 'get', {
      pathParams: { org },
      query: buildRangeQuery(range),
    })
    return rows.map(mapAttendanceRecord)
  },

  async listAttendanceRecords(
    org: string,
    range: AttendanceFilterRange,
  ): Promise<AttendanceRecord[]> {
    const rows = await getApiClient().request('/organisations/{org}/attendance/records', 'get', {
      pathParams: { org },
      query: buildRangeQuery(range),
    })
    return rows.map(mapAttendanceRecord)
  },

  async listTimesheets(org: string, range: AttendanceFilterRange): Promise<AttendanceRecord[]> {
    const rows = await getApiClient().request('/organisations/{org}/timesheets', 'get', {
      pathParams: { org },
      query: buildRangeQuery(range),
    })
    return rows.map(mapAttendanceRecord)
  },

  async listAttendanceAttempts(
    org: string,
    range: AttendanceFilterRange,
  ): Promise<AttendanceAttempt[]> {
    const rows = await getApiClient().request(
      '/organisations/{org}/attendance-attempts',
      'get',
      {
        pathParams: { org },
        query: buildRangeQuery(range),
      },
    )
    return rows.map(mapAttendanceAttempt)
  },
}
