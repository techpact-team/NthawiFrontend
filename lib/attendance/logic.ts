import type {
  AttendanceRecord,
  AttendanceStatus,
  Employee,
  ISODate,
  Presence,
  Schedule,
  TimeOfDay,
  VerificationStatus,
  Workplace,
} from '@/lib/domain/types'
import {
  addDays,
  addMinutes,
  eachDate,
  localDate,
  minutesBetween,
  startOfWeek,
  timeToMinutes,
  toInstant,
  weekdayOf,
} from '@/lib/time'

export const CHECKOUT_WINDOW_MINUTES = 90
/** The unpaid break is only deducted from shifts longer than this. */
export const BREAK_APPLIES_AFTER_MINUTES = 300

export function isOvernight(startTime: TimeOfDay, endTime: TimeOfDay): boolean {
  return timeToMinutes(endTime) <= timeToMinutes(startTime)
}

export function shiftLengthMinutes(startTime: TimeOfDay, endTime: TimeOfDay): number {
  const length = timeToMinutes(endTime) - timeToMinutes(startTime)
  return length > 0 ? length : length + 24 * 60
}

export function shiftWindow(
  date: ISODate,
  startTime: TimeOfDay,
  endTime: TimeOfDay,
  timezone: string,
) {
  return {
    start: toInstant(date, startTime, timezone),
    end: toInstant(isOvernight(startTime, endTime) ? addDays(date, 1) : date, endTime, timezone),
  }
}

export function isScheduledOn(schedule: Schedule, date: ISODate): boolean {
  return schedule.days.includes(weekdayOf(date))
}

export interface DayRow {
  key: string
  date: ISODate
  employee: Pick<Employee, 'id' | 'fullName' | 'employeeCode'>
  workplace: Workplace | null
  record: AttendanceRecord | null
  scheduledStart: TimeOfDay
  scheduledEnd: TimeOfDay
  status: AttendanceStatus
  presence: Presence
  lateByMinutes: number | null
  /** Net of break. `null` when there is no check-in or the check-out is missing. */
  workedMinutes: number | null
  verification: VerificationStatus | null
}

interface ResolveInput {
  date: ISODate
  now: Date
  timezone: string
  employee: Employee
  schedule: Schedule | null
  workplace: Workplace | null
  record: AttendanceRecord | null
}

/** True when the employee was expected to work on `date`. */
function wasExpected({ employee, schedule, date, timezone }: ResolveInput): boolean {
  if (!schedule || !isScheduledOn(schedule, date)) return false
  if (employee.status === 'invited') return false
  if (localDate(employee.createdAt, timezone) > date) return false
  if (employee.deactivatedAt && localDate(employee.deactivatedAt, timezone) <= date) return false
  return true
}

/**
 * Resolves one employee's standing for one working day. Returns `null` for
 * days the employee was not scheduled and did not attend.
 *
 * An employee is never reported absent before their shift has ended, and
 * never reported overdue before the start time plus grace period has passed.
 */
export function resolveDay(input: ResolveInput): DayRow | null {
  const { date, now, timezone, employee, schedule, workplace, record } = input
  if (!record && !wasExpected(input)) return null

  const scheduledStart = record?.scheduledStart ?? schedule!.startTime
  const scheduledEnd = record?.scheduledEnd ?? schedule!.endTime
  const flexible = !record && schedule ? schedule.flexible : false
  const graceMinutes = flexible
    ? shiftLengthMinutes(scheduledStart, scheduledEnd)
    : (record?.graceMinutes ?? schedule!.graceMinutes)
  const breakMinutes = record?.breakMinutes ?? schedule?.breakMinutes ?? 0

  const { start, end } = shiftWindow(date, scheduledStart, scheduledEnd, timezone)
  const lateAfter = addMinutes(start, graceMinutes)

  let status: AttendanceStatus
  let lateByMinutes: number | null = null
  if (record?.checkIn) {
    const arrivedAt = new Date(record.checkIn.at)
    if (arrivedAt > lateAfter) {
      status = 'late'
      lateByMinutes = minutesBetween(start, arrivedAt)
    } else {
      status = 'on_time'
    }
  } else if (now <= lateAfter) {
    status = 'not_due'
  } else if (now <= end) {
    status = 'not_checked_in'
  } else {
    status = 'absent'
  }

  let presence: Presence = 'none'
  if (record?.checkIn) {
    if (record.checkOut) presence = 'checked_out'
    else presence = now <= addMinutes(end, CHECKOUT_WINDOW_MINUTES) ? 'working' : 'missing_checkout'
  }

  let workedMinutes: number | null = null
  if (record?.checkIn && presence !== 'missing_checkout') {
    const gross = minutesBetween(record.checkIn.at, record.checkOut?.at ?? now)
    workedMinutes = Math.max(0, gross > BREAK_APPLIES_AFTER_MINUTES ? gross - breakMinutes : gross)
  }

  return {
    key: `${employee.id}:${date}`,
    date,
    employee,
    workplace,
    record,
    scheduledStart,
    scheduledEnd,
    status,
    presence,
    lateByMinutes,
    workedMinutes,
    verification: worstVerification(record),
  }
}

/** A record is only as trustworthy as its least-verified event. */
function worstVerification(record: AttendanceRecord | null): VerificationStatus | null {
  const states = [record?.checkIn?.verification, record?.checkOut?.verification].filter(
    (value): value is VerificationStatus => Boolean(value),
  )
  if (states.length === 0) return null
  if (states.includes('pending_review')) return 'pending_review'
  if (states.includes('corrected')) return 'corrected'
  return 'verified'
}

export interface RowSource {
  employees: Employee[]
  schedules: Schedule[]
  workplaces: Workplace[]
  records: AttendanceRecord[]
}

/** One row per expected (or attended) employee-day in the range, newest first. */
export function buildRows(
  source: RowSource,
  range: { from: ISODate; to: ISODate },
  now: Date,
  timezone: string,
): DayRow[] {
  const today = localDate(now, timezone)
  const last = range.to > today ? today : range.to
  if (range.from > last) return []

  const scheduleById = new Map(source.schedules.map((item) => [item.id, item]))
  const workplaceById = new Map(source.workplaces.map((item) => [item.id, item]))
  const recordByKey = new Map(
    source.records.map((record) => [`${record.employeeId}:${record.date}`, record]),
  )

  const rows: DayRow[] = []
  for (const date of eachDate(range.from, last).reverse()) {
    for (const employee of source.employees) {
      const record = recordByKey.get(`${employee.id}:${date}`) ?? null
      const row = resolveDay({
        date,
        now,
        timezone,
        employee,
        record,
        schedule: employee.scheduleId ? (scheduleById.get(employee.scheduleId) ?? null) : null,
        workplace:
          workplaceById.get(record?.workplaceId ?? employee.workplaceId ?? '') ?? null,
      })
      if (row) rows.push(row)
    }
  }
  return rows
}

export interface AttendanceSummary {
  expected: number
  checkedIn: number
  onTime: number
  late: number
  notDue: number
  notCheckedIn: number
  absent: number
  working: number
  checkedOut: number
  missingCheckout: number
  pendingReview: number
  workedMinutes: number | null
}

export function summarise(rows: DayRow[]): AttendanceSummary {
  const summary: AttendanceSummary = {
    expected: rows.length,
    checkedIn: 0,
    onTime: 0,
    late: 0,
    notDue: 0,
    notCheckedIn: 0,
    absent: 0,
    working: 0,
    checkedOut: 0,
    missingCheckout: 0,
    pendingReview: 0,
    workedMinutes: null,
  }
  for (const row of rows) {
    if (row.status === 'on_time') summary.onTime += 1
    else if (row.status === 'late') summary.late += 1
    else if (row.status === 'not_due') summary.notDue += 1
    else if (row.status === 'not_checked_in') summary.notCheckedIn += 1
    else summary.absent += 1

    if (row.presence === 'working') summary.working += 1
    else if (row.presence === 'checked_out') summary.checkedOut += 1
    else if (row.presence === 'missing_checkout') summary.missingCheckout += 1

    if (row.verification === 'pending_review') summary.pendingReview += 1
    if (row.presence === 'checked_out' && row.workedMinutes !== null) {
      summary.workedMinutes = (summary.workedMinutes ?? 0) + row.workedMinutes
    }
  }
  summary.checkedIn = summary.onTime + summary.late
  return summary
}

/** Days whose outcome is final: the employee arrived, or the shift ended without them. */
export function isSettled(row: DayRow): boolean {
  return row.status === 'on_time' || row.status === 'late' || row.status === 'absent'
}

/** Share of `part` in `whole` as a whole percentage, or `null` when there is nothing to measure. */
export function percentage(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 100)
}

export function groupBy<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}

export type Granularity = 'daily' | 'weekly' | 'monthly'

export function periodKey(date: ISODate, granularity: Granularity): string {
  if (granularity === 'weekly') return startOfWeek(date)
  if (granularity === 'monthly') return date.slice(0, 7)
  return date
}
