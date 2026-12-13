/**
 * Development sample data. Entirely fictional, generated relative to "now" so
 * today's dashboard is always populated, and kept in memory only: a reload
 * restores it. Never imported by production code paths (see lib/api/client.ts).
 */
import { buildRows, isScheduledOn, shiftWindow } from '@/lib/attendance/logic'
import { formatPlanPrice } from '@/lib/config/plans'
import { DEFAULT_COUNTRY, DEFAULT_TIMEZONE } from '@/lib/config/site'
import type {
  AppNotification,
  AttendanceAttempt,
  AttendanceEvent,
  AttendanceRecord,
  CorrectionRequest,
  Employee,
  ISODate,
  Organisation,
  OrganisationSettings,
  Payment,
  Schedule,
  Subscription,
  SupportAccessGrant,
  SupportTicket,
  Tenant,
  User,
  Workplace,
} from '@/lib/domain/types'
import { addDays, addMinutes, formatDuration, formatTime, localDate, toInstant } from '@/lib/time'

import type { PersonaId } from './persona'

const TZ = DEFAULT_TIMEZONE
const HISTORY_DAYS = 45

export interface Store {
  users: Record<PersonaId, User>
  organisations: Organisation[]
  workplaces: Workplace[]
  schedules: Schedule[]
  employees: Employee[]
  attendance: AttendanceRecord[]
  attempts: AttendanceAttempt[]
  corrections: CorrectionRequest[]
  notifications: AppNotification[]
  subscriptions: Omit<Subscription, 'activeEmployees' | 'employeeLimitEnforced'>[]
  payments: Payment[]
  tenants: Tenant[]
  tickets: SupportTicket[]
  accessGrants: SupportAccessGrant[]
}

export const ORG = 'org_chitsime'
export const NEW_ORG = 'org_mzati'
export const SAMPLE_EMPLOYEE_ID = 'emp_02'
export const SAMPLE_SUPERVISOR_ID = 'emp_01'

/** Deterministic pseudo-random stream, so the same day always looks the same. */
function seeded(key: string) {
  let hash = 1779033703 ^ key.length
  for (let index = 0; index < key.length; index += 1) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 3432918353)
    hash = (hash << 13) | (hash >>> 19)
  }
  let state = hash >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const settings: OrganisationSettings = {
  pinLength: 5,
  allowPinEntry: true,
  minGpsAccuracyMeters: 100,
  notifyLateArrivals: true,
  notifyMissedCheckouts: true,
  notifyCorrectionRequests: true,
  dailySummaryEmail: false,
}

export function createStore(now = new Date()): Store {
  const today = localDate(now, TZ)
  const ago = (days: number, time = '09:00') => toInstant(addDays(today, -days), time, TZ).toISOString()
  const ahead = (days: number) => toInstant(addDays(today, days), '23:59', TZ).toISOString()

  const organisations: Organisation[] = [
    {
      id: ORG,
      slug: 'chitsime-hardware',
      name: 'Chitsime Hardware & Supplies',
      industry: 'Retail and wholesale',
      timezone: TZ,
      country: DEFAULT_COUNTRY,
      contactEmail: 'accounts@chitsime.example',
      contactPhone: '+265 999 000 111',
      createdAt: ago(18),
      onboardingStep: 'done',
      settings: { ...settings },
    },
    {
      id: NEW_ORG,
      slug: 'mzati-pharmacy',
      name: 'Mzati Pharmacy',
      industry: 'Pharmacy',
      timezone: TZ,
      country: DEFAULT_COUNTRY,
      contactEmail: 'linda@chitsime.example',
      createdAt: ago(1),
      onboardingStep: 'workplace',
      settings: { ...settings },
    },
  ]

  const workplaces: Workplace[] = [
    {
      id: 'wp_area3',
      organisationId: ORG,
      name: 'Area 3 Shop',
      address: 'Off Paul Kagame Road, Area 3, Lilongwe',
      latitude: -13.98312,
      longitude: 33.77418,
      radiusMeters: 80,
      locationSource: 'MANUAL_MAP',
      locationAccuracyMetres: null,
      locationCapturedAt: null,
      locationConfirmedAt: ago(18),
      locationConfirmedBy: null,
      geofenceEnabled: true,
      status: 'active',
      createdAt: ago(18),
      credentials: { qrToken: 'q7m2x9k4d1a8w3e6r5t0yz', pin: '48213', updatedAt: ago(18) },
    },
    {
      // Deliberately legacy: this row predates location provenance tracking.
      id: 'wp_kanengo',
      organisationId: ORG,
      name: 'Kanengo Warehouse',
      address: 'Kanengo Industrial Area, Lilongwe',
      latitude: -13.90465,
      longitude: 33.78852,
      radiusMeters: 150,
      geofenceEnabled: true,
      status: 'active',
      createdAt: ago(17),
      credentials: { qrToken: 'h5c8n1v6b3p9l2j7g4f0sd', pin: '70596', updatedAt: ago(6) },
    },
  ]

  const schedules: Schedule[] = [
    {
      id: 'sch_shop',
      organisationId: ORG,
      name: 'Shop hours',
      days: [1, 2, 3, 4, 5, 6],
      startTime: '07:30',
      endTime: '17:00',
      graceMinutes: 10,
      breakMinutes: 60,
      flexible: false,
    },
    {
      id: 'sch_warehouse',
      organisationId: ORG,
      name: 'Warehouse day shift',
      days: [1, 2, 3, 4, 5],
      startTime: '06:00',
      endTime: '14:00',
      graceMinutes: 5,
      breakMinutes: 30,
      flexible: false,
    },
    {
      id: 'sch_night',
      organisationId: ORG,
      name: 'Night security',
      days: [0, 1, 2, 3, 4, 5, 6],
      startTime: '18:00',
      endTime: '06:00',
      graceMinutes: 10,
      breakMinutes: 0,
      flexible: false,
    },
  ]

  const person = (
    index: number,
    fullName: string,
    position: string,
    workplaceId: string,
    scheduleId: string,
    extra: Partial<Employee> = {},
  ): Employee => ({
    id: `emp_${String(index).padStart(2, '0')}`,
    organisationId: ORG,
    fullName,
    email: `${fullName.toLowerCase().replace(/\s+/g, '.')}@chitsime.example`,
    phone: `+265 99${index} 55${index} ${String(100 + index * 7)}`,
    employeeCode: `CH-${String(index).padStart(3, '0')}`,
    position,
    workplaceId,
    scheduleId,
    role: 'employee',
    supervisedWorkplaceIds: [],
    status: 'active',
    createdAt: ago(HISTORY_DAYS + 20),
    ...extra,
  })

  const employees: Employee[] = [
    person(1, 'Kondwani Nyirenda', 'Warehouse Supervisor', 'wp_kanengo', 'sch_warehouse', {
      role: 'supervisor',
      supervisedWorkplaceIds: ['wp_kanengo'],
    }),
    person(2, 'Thandiwe Phiri', 'Shop Assistant', 'wp_area3', 'sch_shop'),
    person(3, 'Mphatso Mwale', 'Cashier', 'wp_area3', 'sch_shop'),
    person(4, 'Chikondi Banda', 'Sales Assistant', 'wp_area3', 'sch_shop'),
    person(5, 'Grace Kamanga', 'Shop Supervisor', 'wp_area3', 'sch_shop', {
      role: 'supervisor',
      supervisedWorkplaceIds: ['wp_area3'],
    }),
    person(6, 'Yamikani Gondwe', 'Stores Clerk', 'wp_kanengo', 'sch_warehouse'),
    person(7, 'Limbani Mbewe', 'Forklift Operator', 'wp_kanengo', 'sch_warehouse'),
    person(8, 'Chisomo Tembo', 'Loader', 'wp_kanengo', 'sch_warehouse'),
    person(9, 'Madalitso Zulu', 'Driver', 'wp_kanengo', 'sch_warehouse'),
    person(10, 'Tadala Moyo', 'Accounts Clerk', 'wp_area3', 'sch_shop'),
    person(11, 'Blessings Kachale', 'Night Guard', 'wp_kanengo', 'sch_night'),
    person(12, 'Tiyamike Jere', 'Sales Assistant', 'wp_area3', 'sch_shop', {
      status: 'invited',
      createdAt: ago(2),
      invitedAt: ago(2),
    }),
    person(13, 'Dalitso Kaunda', 'Loader', 'wp_kanengo', 'sch_warehouse', {
      status: 'deactivated',
      deactivatedAt: ago(9),
    }),
  ]

  const scheduleById = new Map(schedules.map((item) => [item.id, item]))
  const workplaceById = new Map(workplaces.map((item) => [item.id, item]))

  /* ── Attendance history ───────────────────────────────────────────── */

  const attendance: AttendanceRecord[] = []
  const recordFor = (employeeId: string, date: ISODate) =>
    attendance.find((record) => record.employeeId === employeeId && record.date === date)

  const blankRecord = (employee: Employee, date: ISODate): AttendanceRecord => {
    const schedule = scheduleById.get(employee.scheduleId!)!
    return {
      id: `att_${employee.id}_${date}`,
      organisationId: ORG,
      employeeId: employee.id,
      workplaceId: employee.workplaceId!,
      date,
      scheduledStart: schedule.startTime,
      scheduledEnd: schedule.endTime,
      graceMinutes: schedule.graceMinutes,
      breakMinutes: schedule.breakMinutes,
    }
  }

  for (let offset = HISTORY_DAYS; offset >= 0; offset -= 1) {
    const date = addDays(today, -offset)
    for (const employee of employees) {
      // Leave the sample employee's current shift open for the clock workflow.
      if (offset === 0 && employee.id === SAMPLE_EMPLOYEE_ID) continue
      const schedule = scheduleById.get(employee.scheduleId!)!
      if (employee.status === 'invited' || !isScheduledOn(schedule, date)) continue
      if (employee.deactivatedAt && localDate(employee.deactivatedAt, TZ) <= date) continue

      const random = seeded(`${employee.id}:${date}`)
      const [absent, late, spread, method, offline, missing, leave] = Array.from({ length: 7 }, random)
      if (absent < 0.04) continue

      const { start, end } = shiftWindow(date, schedule.startTime, schedule.endTime, TZ)
      const isLate = late < (employee.id === 'emp_03' ? 0.42 : 0.12)
      const arrival = addMinutes(
        start,
        isLate
          ? schedule.graceMinutes + 2 + Math.floor(spread * 44)
          : -18 + Math.floor(spread * (18 + schedule.graceMinutes)),
      )
      if (arrival > now) continue

      const workplace = workplaceById.get(employee.workplaceId!)!
      const event = (at: Date, salt: number): AttendanceEvent => ({
        at: at.toISOString(),
        method: method < 0.8 ? 'qr' : 'pin',
        verification: 'verified',
        distanceMeters: Math.round(4 + ((spread + salt) % 1) * workplace.radiusMeters * 0.55),
        accuracyMeters: Math.round(6 + ((late + salt) % 1) * 30),
      })

      const record = blankRecord(employee, date)
      record.checkIn = event(arrival, 0)
      if (offline < 0.025) {
        record.checkIn.verification = 'pending_review'
        record.checkIn.deviceAt = record.checkIn.at
      }
      const departure = addMinutes(end, -4 + Math.floor(leave * 38))
      if (missing >= 0.03 && departure <= now) record.checkOut = event(departure, 0.37)
      attendance.push(record)
    }
  }

  /* ── Correction scenarios pinned to recent working days ───────────── */

  const workdayBefore = (schedule: Schedule, count: number) => {
    let date = today
    for (let found = 0; found < count; ) {
      date = addDays(date, -1)
      if (isScheduledOn(schedule, date)) found += 1
    }
    return date
  }
  const employee = (id: string) => employees.find((item) => item.id === id)!
  const ensure = (id: string, date: ISODate) => {
    let record = recordFor(id, date)
    if (!record) {
      record = blankRecord(employee(id), date)
      attendance.push(record)
    }
    return record
  }
  const at = (date: ISODate, time: string) => toInstant(date, time, TZ).toISOString()
  const verified = (iso: string): AttendanceEvent => ({
    at: iso,
    method: 'qr',
    verification: 'verified',
    distanceMeters: 18,
    accuracyMeters: 12,
  })

  const shop = scheduleById.get('sch_shop')!
  const warehouse = scheduleById.get('sch_warehouse')!
  const shopYesterday = workdayBefore(shop, 1)
  const warehouseYesterday = workdayBefore(warehouse, 1)
  const shopLastWeek = workdayBefore(shop, 4)
  const shopEarlier = workdayBefore(shop, 6)

  const forgotCheckout = ensure('emp_04', shopYesterday)
  forgotCheckout.checkIn = verified(at(shopYesterday, '07:24'))
  delete forgotCheckout.checkOut

  const noLocation = attendance.findIndex(
    (record) => record.employeeId === 'emp_07' && record.date === warehouseYesterday,
  )
  if (noLocation >= 0) attendance.splice(noLocation, 1)

  const corrected = ensure('emp_10', shopLastWeek)
  corrected.original = { checkInAt: null, checkOutAt: at(shopLastWeek, '17:06') }
  corrected.checkIn = {
    at: at(shopLastWeek, '07:28'),
    method: 'correction',
    verification: 'corrected',
    correctionId: 'cor_3',
  }
  corrected.checkOut = verified(at(shopLastWeek, '17:06'))

  const disputed = ensure('emp_03', shopEarlier)
  disputed.checkIn = verified(at(shopEarlier, '08:14'))
  disputed.checkOut = verified(at(shopEarlier, '17:02'))

  const corrections: CorrectionRequest[] = [
    {
      id: 'cor_1',
      organisationId: ORG,
      employeeId: 'emp_04',
      date: shopYesterday,
      type: 'missed_check_out',
      proposedCheckOut: '17:05',
      reason: 'I locked up with Grace and forgot to check out before leaving.',
      status: 'pending',
      submittedAt: at(shopYesterday, '19:12'),
      originalCheckInAt: forgotCheckout.checkIn.at,
      originalCheckOutAt: null,
      history: [{ at: at(shopYesterday, '19:12'), actorName: 'Chikondi Banda', action: 'submitted' }],
    },
    {
      id: 'cor_2',
      organisationId: ORG,
      employeeId: 'emp_07',
      date: warehouseYesterday,
      type: 'location_unverified',
      proposedCheckIn: '05:56',
      proposedCheckOut: '14:03',
      reason: 'My phone could not find my location inside the warehouse. I was on the forklift all shift.',
      supportingInfo: 'Kondwani saw me arrive before 6.',
      status: 'pending',
      submittedAt: at(warehouseYesterday, '14:20'),
      originalCheckInAt: null,
      originalCheckOutAt: null,
      history: [{ at: at(warehouseYesterday, '14:20'), actorName: 'Limbani Mbewe', action: 'submitted' }],
    },
    {
      id: 'cor_3',
      organisationId: ORG,
      employeeId: 'emp_10',
      date: shopLastWeek,
      type: 'missed_check_in',
      proposedCheckIn: '07:28',
      reason: 'I went straight to the bank deposit and forgot to check in when I got back.',
      status: 'approved',
      submittedAt: at(shopLastWeek, '12:40'),
      originalCheckInAt: null,
      originalCheckOutAt: null,
      history: [
        { at: at(shopLastWeek, '12:40'), actorName: 'Tadala Moyo', action: 'submitted' },
        {
          at: at(shopLastWeek, '16:15'),
          actorName: 'Linda Chirwa',
          action: 'approved',
          note: 'Confirmed with the bank deposit slip.',
        },
      ],
    },
    {
      id: 'cor_4',
      organisationId: ORG,
      employeeId: 'emp_03',
      date: shopEarlier,
      type: 'incorrect_record',
      proposedCheckIn: '07:30',
      reason: 'I was at the shop on time but only checked in later.',
      status: 'rejected',
      submittedAt: at(shopEarlier, '09:05'),
      originalCheckInAt: disputed.checkIn.at,
      originalCheckOutAt: null,
      history: [
        { at: at(shopEarlier, '09:05'), actorName: 'Mphatso Mwale', action: 'submitted' },
        {
          at: at(shopEarlier, '11:30'),
          actorName: 'Grace Kamanga',
          action: 'rejected',
          note: 'The shop was opened at 07:25 and you had not arrived.',
        },
      ],
    },
  ]

  const attempts: AttendanceAttempt[] = [
    {
      id: 'try_1',
      organisationId: ORG,
      employeeId: 'emp_07',
      workplaceId: 'wp_kanengo',
      at: at(warehouseYesterday, '05:57'),
      action: 'check_in',
      reason: 'low_accuracy',
    },
  ]
  const strayAttempt = toInstant(today, '05:52', TZ)
  if (isScheduledOn(warehouse, today) && strayAttempt <= now) {
    attempts.push({
      id: 'try_2',
      organisationId: ORG,
      employeeId: 'emp_09',
      workplaceId: 'wp_kanengo',
      at: strayAttempt.toISOString(),
      action: 'check_in',
      reason: 'outside_boundary',
      distanceMeters: 640,
    })
  }

  /* ── Notifications derived from the data above ────────────────────── */

  const subscriptions: Store['subscriptions'] = [
    { organisationId: ORG, planId: 'growth', status: 'trialing', trialEndsAt: ahead(12), currentPeriodEnd: null },
    { organisationId: NEW_ORG, planId: 'micro', status: 'trialing', trialEndsAt: ahead(29), currentPeriodEnd: null },
  ]

  const orgEmployees = employees.filter((item) => item.organisationId === ORG)
  const recent = buildRows(
    { employees: orgEmployees, schedules, workplaces, records: attendance },
    { from: addDays(today, -2), to: today },
    now,
    TZ,
  )
  const notifications: AppNotification[] = []
  const notify = (entry: Omit<AppNotification, 'id' | 'organisationId' | 'readAt'>, read = false) =>
    notifications.push({
      ...entry,
      id: `ntf_${notifications.length + 1}`,
      organisationId: ORG,
      readAt: read ? entry.createdAt : null,
    })

  for (const row of recent) {
    if (row.status === 'late' && row.record?.checkIn) {
      notify(
        {
          kind: 'late_arrival',
          title: `${row.employee.fullName} checked in late`,
          body: `Arrived at ${formatTime(row.record.checkIn.at, TZ)}, ${formatDuration(row.lateByMinutes)} after the ${row.scheduledStart} start at ${row.workplace?.name}.`,
          createdAt: row.record.checkIn.at,
          target: 'attendance/records',
          workplaceId: row.workplace?.id,
        },
        row.date !== today,
      )
    }
    if (row.presence === 'missing_checkout') {
      const { end } = shiftWindow(row.date, row.scheduledStart, row.scheduledEnd, TZ)
      notify({
        kind: 'missed_checkout',
        title: `${row.employee.fullName} did not check out`,
        body: `No check-out was recorded for the shift ending ${row.scheduledEnd} at ${row.workplace?.name}.`,
        createdAt: addMinutes(end, 90).toISOString(),
        target: 'attendance/records',
        workplaceId: row.workplace?.id,
      })
    }
  }
  for (const request of corrections.filter((item) => item.status === 'pending')) {
    const requester = employee(request.employeeId)
    notify({
      kind: 'correction_request',
      title: `${requester.fullName} asked for a correction`,
      body: request.reason,
      createdAt: request.submittedAt,
      target: 'attendance/corrections',
      workplaceId: requester.workplaceId ?? undefined,
    })
  }
  for (const attempt of attempts) {
    notify({
      kind: 'unverified_attempt',
      title: `${employee(attempt.employeeId).fullName}'s attendance could not be verified`,
      body:
        attempt.reason === 'outside_boundary'
          ? 'The check-in was attempted from outside the workplace boundary and was not recorded.'
          : 'The phone could not provide an accurate enough location, so the check-in was not recorded.',
      createdAt: attempt.at,
      target: 'attendance/live',
      workplaceId: attempt.workplaceId ?? undefined,
    })
  }
  notify({
    kind: 'subscription',
    title: 'Your free trial ends in 12 days',
    body: `Choose a plan to keep recording attendance. Growth is ${formatPlanPrice({ id: 'growth', name: 'Growth', minEmployees: 11, maxEmployees: 25, monthlyPrice: 25_000 })} per month.`,
    createdAt: ago(0, '06:00'),
    target: 'subscription',
  })
  notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  /* ── Platform ─────────────────────────────────────────────────────── */

  const tenants: Tenant[] = [
    { id: ORG, slug: 'chitsime-hardware', name: 'Chitsime Hardware & Supplies', contactEmail: 'accounts@chitsime.example', registeredAt: ago(18), planId: 'growth', employeeCount: 12, status: 'trial', trialEndsAt: ahead(12) },
    { id: NEW_ORG, slug: 'mzati-pharmacy', name: 'Mzati Pharmacy', contactEmail: 'linda@chitsime.example', registeredAt: ago(1), planId: 'micro', employeeCount: 0, status: 'trial', trialEndsAt: ahead(29) },
    { id: 'org_lakeside', slug: 'lakeside-lodge', name: 'Nkhotakota Lakeside Lodge', contactEmail: 'manager@lakesidelodge.example', registeredAt: ago(152), planId: 'starter', employeeCount: 9, status: 'active', trialEndsAt: null },
    { id: 'org_zomba', slug: 'zomba-agro', name: 'Zomba Agro Dealers', contactEmail: 'office@zombaagro.example', registeredAt: ago(96), planId: 'starter', employeeCount: 14, status: 'active', trialEndsAt: null },
    { id: 'org_mzuzu', slug: 'mzuzu-motor-spares', name: 'Mzuzu Motor Spares', contactEmail: 'info@mzuzuspares.example', registeredAt: ago(64), planId: 'micro', employeeCount: 3, status: 'active', trialEndsAt: null },
    { id: 'org_tiyeni', slug: 'tiyeni-tailoring', name: 'Tiyeni Tailoring', contactEmail: 'tiyeni@tailoring.example', registeredAt: ago(27), planId: 'micro', employeeCount: 2, status: 'trial', trialEndsAt: ahead(3) },
    { id: 'org_dedza', slug: 'dedza-pottery', name: 'Dedza Pottery Works', contactEmail: 'admin@dedzapottery.example', registeredAt: ago(120), planId: 'starter', employeeCount: 6, status: 'suspended', trialEndsAt: null },
    { id: 'org_kasungu', slug: 'kasungu-grain', name: 'Kasungu Grain Stores', contactEmail: 'stores@kasungugrain.example', registeredAt: ago(200), planId: 'starter', employeeCount: 5, status: 'cancelled', trialEndsAt: null },
  ]

  const payments: Payment[] = [
    { id: 'pay_3', organisationId: 'org_zomba', organisationName: 'Zomba Agro Dealers', planId: 'growth', amount: 25_000, method: 'bank_transfer', reference: 'NBM-TRF-2291847', status: 'awaiting_confirmation', submittedAt: ago(1, '15:40'), reviewedAt: null },
    { id: 'pay_2', organisationId: 'org_lakeside', organisationName: 'Nkhotakota Lakeside Lodge', planId: 'starter', amount: 12_500, method: 'mobile_money_manual', reference: 'AM-7Q2K91XD', status: 'confirmed', submittedAt: ago(12, '10:05'), reviewedAt: ago(12, '14:30') },
    { id: 'pay_1', organisationId: 'org_mzuzu', organisationName: 'Mzuzu Motor Spares', planId: 'micro', amount: 5_000, method: 'mobile_money_manual', reference: 'MP-55810342', status: 'confirmed', submittedAt: ago(20, '08:50'), reviewedAt: ago(20, '11:10') },
  ]

  const tickets: SupportTicket[] = [
    { id: 'tkt_3', organisationId: 'org_lakeside', organisationName: 'Nkhotakota Lakeside Lodge', requesterName: 'Lodge manager', subject: 'Employees cannot scan the QR code at the gate', summary: 'The printed poster at the staff gate has faded and phones no longer read it. They are using the PIN for now.', status: 'open', createdAt: ago(1, '07:45'), updatedAt: ago(1, '07:45') },
    { id: 'tkt_2', organisationId: 'org_zomba', organisationName: 'Zomba Agro Dealers', requesterName: 'Office administrator', subject: 'Moving from Starter to Growth', summary: 'They have grown to 14 employees and paid for Growth by bank transfer. Waiting for the payment to be confirmed.', status: 'in_progress', createdAt: ago(2, '11:20'), updatedAt: ago(1, '15:45') },
    { id: 'tkt_1', organisationId: 'org_mzuzu', organisationName: 'Mzuzu Motor Spares', requesterName: 'Owner', subject: 'How do we add a second workplace?', summary: 'Opening a second counter in Katoto. Walked through adding a workplace and printing its poster.', status: 'resolved', createdAt: ago(9, '13:00'), updatedAt: ago(8, '09:30') },
  ]

  const accessGrants: SupportAccessGrant[] = [
    { id: 'acc_1', organisationId: 'org_mzuzu', organisationName: 'Mzuzu Motor Spares', grantedTo: 'Nthawi Operations', reason: 'Owner asked us to check why the new workplace did not appear for employees (ticket: second workplace).', grantedAt: ago(9, '13:20'), expiresAt: ago(9, '17:20') },
  ]

  return {
    users: {
      owner: { id: 'usr_linda', fullName: 'Linda Chirwa', email: 'linda@chitsime.example', phone: '+265 999 000 111' },
      supervisor: { id: 'usr_kondwani', fullName: 'Kondwani Nyirenda', email: employee(SAMPLE_SUPERVISOR_ID).email },
      employee: { id: 'usr_thandiwe', fullName: 'Thandiwe Phiri', email: employee(SAMPLE_EMPLOYEE_ID).email },
      platform: { id: 'usr_ops', fullName: 'Nthawi Operations', email: 'operations@nthawi.example' },
    },
    organisations,
    workplaces,
    schedules,
    employees,
    attendance,
    attempts,
    corrections,
    notifications,
    subscriptions,
    payments,
    tenants,
    tickets,
    accessGrants,
  }
}
