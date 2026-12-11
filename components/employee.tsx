'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { MapPin, ScanLine } from 'lucide-react'
import { DATA_SOURCE } from '@/lib/api/client'
import { useMyAttendance, useMyCorrections, useMyWorkContext, useNow } from '@/lib/api/hooks'
import type { AttendanceRecord, Presence, Schedule, VerificationStatus, Weekday } from '@/lib/domain/types'
import { isOvernight, resolveDay } from '@/lib/attendance/logic'
import {
  addDays,
  formatDate,
  formatDuration,
  formatScheduleTime,
  formatTime,
  localDate,
  WEEK_ORDER,
  WEEKDAY_NAMES,
  weekdayOf,
} from '@/lib/time'
import { Clock, Pending } from './clock'
import { OfflineAttendance } from './offline-attendance'
import { CorrectionList, CorrectionRequestForm } from './corrections'
import {
  Grid,
  Heading,
  human,
  Metrics,
  TaskModal,
  Panel,
  Status,
  Wait,
  waiting,
} from './work-ui'
import { SignOut, useShell } from './shell'
import { Range } from './attendance-data'
import {
  AttendanceReadiness,
  canRecordAttendance,
  EmployeeDeviceSetup,
  HomeDeviceStatus,
  useDeviceStatus,
  useEmployeeCredentials,
} from './device-registration'

function workingHours(schedule: Schedule, day: Weekday) {
  if (schedule.workingDays) return schedule.workingDays.find((entry) => entry.dayOfWeek === day)
  if (!schedule.days.includes(day)) return
  const { startTime, endTime, breakMinutes } = schedule
  return { startTime, endTime, breakMinutes, endsNextDay: isOvernight(startTime, endTime) }
}

function shiftHours(start: string, end: string) {
  return `${formatScheduleTime(start)} – ${formatScheduleTime(end)}`
}

function serverPresence(record: AttendanceRecord | null): Presence {
  if (!record?.checkIn) return 'none'
  if (record.sessionStatus === 'COMPLETED' || record.checkOut) return 'checked_out'
  if (record.sessionStatus === 'INCOMPLETE') return 'missing_checkout'
  return 'working'
}

function serverVerification(record: AttendanceRecord | null): VerificationStatus | null {
  const states = [record?.checkIn?.verification, record?.checkOut?.verification].filter(
    (value): value is VerificationStatus => Boolean(value),
  )
  if (!states.length) return null
  if (states.includes('pending_review')) return 'pending_review'
  if (states.includes('corrected')) return 'corrected'
  return 'verified'
}

export function EmployeeApp({ page }: { page: string }) {
  if (page === 'profile') return <>
    <Heading title="My profile" />
    <SignOut />
  </>
  return <EmployeeRecords page={page} />
}

function EmployeeRecords({ page }: { page: string }) {
  const searchParams = useSearchParams()
  const requestingCredentialException = searchParams.get('action') === 'credential-exception'
  const liveMode = DATA_SOURCE === 'api'
  const home = page === 'home'
  const deviceSetup = page === 'device-setup'
  const { session, slug } = useShell(),
    work = useMyWorkContext(slug, liveMode ? (deviceSetup ? 15_000 : home || page === 'clock' ? 60_000 : 0) : 0),
    now = useNow(),
    tz = work.data?.workplace?.timezone || work.data?.organisation.timezone
  const roster = work.data?.scheduleDay !== undefined
  const today = (home && roster && work.data?.date) || (now && tz ? localDate(now, tz) : ''),
    yesterday = today ? addDays(today, -1) : ''
  const [selected, setRange] = useState<{ from: string; to: string } | null>(null)
  const range = selected || {
    from: today ? addDays(today, page === 'history' ? -29 : -1) : '',
    to: today,
  }
  const needsHistory = page === 'history' || page === 'clock' || (home && !roster)
  const records = useMyAttendance(slug, today && needsHistory ? range : null),
    cor = useMyCorrections(page === 'history' ? slug : null)
  const credentials = useEmployeeCredentials(slug, liveMode &&
    (page === 'clock' || deviceSetup || (home && !!work.data && !work.data.employee.attendanceRegistrationState)))
  const deviceStatus = useDeviceStatus(slug, liveMode && deviceSetup)
  if (home && (!work.data || work.error)) return <>
    <Heading title={`Hello, ${session.user.fullName.split(' ')[0]}`} />
    <section className="shift-card" aria-labelledby="employee-shift">
      <h2 id="employee-shift">Your shift</h2>
      {work.error ? <>
        <p role="alert">Your shift could not be loaded.</p>
        <button className="btn outline" type="button" disabled={work.isValidating}
          onClick={() => void work.mutate()}>Try again</button>
      </> : <p role="status">Loading your shift…</p>}
    </section>
  </>
  const queries = page === 'history' ? [work, records, cor] : page === 'clock' ? [work, records] : [work]
  if (waiting(...queries) || !now || !tz) return <Wait queries={queries} message="Retrieving your attendance records…" />
  const ctx = work.data!,
    { employee: e, workplace, schedule: s } = ctx
  const attendance = home && roster ? ctx.records ?? [] : records.data ?? []
  const recordForToday = attendance.find((r) => r.date === today)
  const open = home && roster ? ctx.openSession : attendance.find((r) =>
    r.date === yesterday && r.checkIn && !r.checkOut && isOvernight(r.scheduledStart, r.scheduledEnd),
  )
  const prior = open?.date === yesterday ? open : null
  const record = open || recordForToday || null
  const policy = ctx.organisation.attendanceSecurity

  const row = liveMode
    ? record
      ? {
          status: record.serverAttendanceStatus,
          presence: serverPresence(record),
          workedMinutes:
            record.grossDurationSeconds !== null && record.grossDurationSeconds !== undefined
              ? Math.round(record.grossDurationSeconds / 60)
              : null,
          verification: serverVerification(record),
        }
      : null
    : resolveDay({
        date: record?.date || today,
        now,
        timezone: tz,
        employee: e,
        schedule: s,
        record,
        workplace: null,
      })

  const eligibility = ctx.clockInEligibility
  const complete = eligibility
    ? Boolean(record?.checkOut || (!eligibility.eligible && eligibility.code === 'duplicate_check_in'))
    : Boolean(record?.checkOut)
  const action = eligibility?.action === 'CHECK_OUT'
    ? 'check_out'
    : eligibility?.action === 'CHECK_IN'
      ? 'check_in'
      : record?.checkIn
        ? 'check_out'
        : 'check_in'

  if (deviceSetup)
    return <>
      <Heading title="Device setup" />
      <EmployeeDeviceSetup policy={policy} timezone={tz} keys={credentials}
        deviceStatus={deviceStatus} employee={e} refreshWork={work.mutate} />
    </>
  if (page === 'clock')
    return (
      <>
        <Clock key={`${ctx.organisation.id}:${e.id}:${workplace?.id}`} work={ctx} complete={complete} action={action}
          shiftDate={record?.date || today}
          eligibility={eligibility}
          registrationNeeded={liveMode && !canRecordAttendance(e, policy, credentials, ctx.deviceRegistration)}
          readiness={<AttendanceReadiness policy={policy} credentials={credentials} deviceStatus={ctx.deviceRegistration} employee={e} />} />
        {liveMode && <OfflineAttendance work={ctx} />}
      </>
    )
  if (page === 'schedule')
    return (
      <>
        <Heading
          title="My schedule"
          note={`${workplace?.name || 'No workplace assigned'} · ${tz}`}
        />
        <Panel title={s?.name || 'No schedule assigned'}>
          {s ? (
            <>
              <Grid
                headers={['Day', 'Working hours']}
                rows={WEEK_ORDER.map((d) => {
                  const hours = workingHours(s, d)
                  return [
                    WEEKDAY_NAMES[d],
                    hours ? `${shiftHours(hours.startTime, hours.endTime)}${hours.endsNextDay ? ' (+1 day)' : ''}` : 'Rest day',
                  ]
                })}
              />
              <p>
                {s.flexible ? 'Flexible start' : `${s.graceMinutes} min grace period`}
                {!s.workingDays?.some((day) => day.breakMinutes !== s.breakMinutes) && ` · ${s.breakMinutes} min break`}
              </p>
            </>
          ) : (
            <p>Ask your supervisor for a working schedule.</p>
          )}
        </Panel>
      </>
    )
  if (page === 'history')
    return (
      <>
        <Heading
          title="My attendance"
          note="Recorded times and the decisions behind any changes."
        />
        <Pending work={ctx} />
        <Panel title="Shift history">
          <div className="filters">
            <Range {...range} today={today} setRange={setRange} />
          </div>
          {liveMode && (
            <p className="caption">
              Durations show gross elapsed hours without unpaid break deductions. Past ranges list
              materialised shifts only.
            </p>
          )}
          <Grid
            className="attendance-table mobile-records"
            headers={[
              'Date',
              'Check-in',
              'Check-out',
              liveMode ? 'Gross elapsed hours' : 'Hours',
              'Verification',
            ]}
            rows={[...records.data!]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((r) => {
                const day = liveMode
                  ? {
                      workedMinutes:
                        r.grossDurationSeconds !== null && r.grossDurationSeconds !== undefined
                          ? Math.round(r.grossDurationSeconds / 60)
                          : null,
                      verification: serverVerification(r) ?? r.serverAttendanceStatus ?? null,
                    }
                  : resolveDay({
                      employee: e,
                      schedule: s,
                      record: r,
                      workplace: null,
                      now,
                      timezone: tz,
                      date: r.date,
                    })
                return [
                  r.date,
                  formatTime(r.checkIn?.at, tz),
                  formatTime(r.checkOut?.at, tz),
                  formatDuration(day?.workedMinutes),
                  human(day?.verification || 'unconfirmed'),
                ]
              })}
          />
          <p className="caption">
            These are the effective times. Original times are shown with your correction requests
            below.
          </p>
        </Panel>
        <Panel title="My correction requests">
          <TaskModal
            action={requestingCredentialException ? 'credential-exception' : 'correct-shift'}
            label={requestingCredentialException ? 'Request attendance exception' : 'Request correction'}
          >
            {(done) => (
              <CorrectionRequestForm
                slug={slug}
                today={today}
                requestingCredentialException={requestingCredentialException}
                done={done}
              />
            )}
          </TaskModal>
          <CorrectionList requests={cor.data!} timezone={tz} />
        </Panel>
      </>
    )
  const day = roster ? ctx.scheduleDay : s && workingHours(s, weekdayOf(today))
  const hours = prior
    ? { startTime: prior.scheduledStart, endTime: prior.scheduledEnd, endsNextDay: isOvernight(prior.scheduledStart, prior.scheduledEnd) }
    : day
  const clockTimesKnown = roster || Boolean(records.data && !records.error)
  return (
    <>
      <Heading
        title={`Hello, ${session.user.fullName.split(' ')[0]}`}
        note={formatDate(today, 'long')}
      />
      <Pending work={ctx} />
      {liveMode && <OfflineAttendance work={ctx} />}
      {liveMode && <HomeDeviceStatus policy={policy} employee={e} credentials={credentials} deviceStatus={ctx.deviceRegistration} />}
      <section className="shift-card" aria-labelledby="employee-shift">
        <h2 id="employee-shift">Your shift</h2>
        <strong>
          {hours?.startTime && hours.endTime ? shiftHours(hours.startTime, hours.endTime)
            : s ? 'Rest day' : 'No shift assigned.'}
        </strong>
        {hours?.endsNextDay && <p>{prior ? 'Overnight shift · started yesterday' : 'Overnight shift · ends next day'}</p>}
        <p>
          <MapPin size={16} aria-hidden="true" /> {workplace ? `${workplace.name} · ${workplace.address}` : 'No assigned workplace'}
        </p>
        <hr />
        {row && <p>
          <Status value={row.presence === 'none' ? row.status : row.presence} />
        </p>}
        <Link className="btn primary" href={complete ? '/employee/history' : '/employee/clock'}>
          <ScanLine size={18} />
          {complete ? 'View completed shift' : !clockTimesKnown ? 'Open time clock' : action === 'check_in' ? 'Clock in' : 'Clock out'}
        </Link>
      </section>
      {clockTimesKnown && <Metrics
        items={[
           ['Check-in', formatTime(record?.checkIn?.at, tz)],
           ['Check-out', formatTime(record?.checkOut?.at, tz)],
          [
            liveMode ? 'Gross elapsed hours' : 'Recorded hours',
            formatDuration(row?.workedMinutes),
          ],
        ]}
      />}
      <Link className="text-link" href="/employee/history">
        View history or request a correction →
      </Link>
    </>
  )
}
