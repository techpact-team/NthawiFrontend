'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { MapPin, ScanLine } from 'lucide-react'
import { DATA_SOURCE } from '@/lib/api/client'
import { useMyAttendance, useMyCorrections, useMyWorkContext, useNow } from '@/lib/api/hooks'
import type { AttendanceRecord, CorrectionType, Presence, VerificationStatus } from '@/lib/domain/types'
import { isOvernight, resolveDay } from '@/lib/attendance/logic'
import {
  addDays,
  formatDate,
  formatDuration,
  formatTime,
  localDate,
  WEEK_ORDER,
  WEEKDAY_NAMES,
  weekdayOf,
} from '@/lib/time'
import { Clock, Pending } from './clock'
import { CorrectionList } from './corrections'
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
  Form,
} from './work-ui'
import { SignOut, useShell } from './shell'
import { Range } from './attendance-data'
import { AttendanceReadiness, EmployeeDeviceSetup, useEmployeeCredentials } from './device-registration'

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

function isRealCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function EmployeeApp({ page }: { page: string }) {
  if (page === 'profile') return <SignOut />
  return <EmployeeRecords page={page} />
}

function EmployeeRecords({ page }: { page: string }) {
  const searchParams = useSearchParams()
  const requestingCredentialException = searchParams.get('action') === 'credential-exception'
  const { session, slug } = useShell(),
    work = useMyWorkContext(slug),
    now = useNow(),
    tz = work.data?.organisation.timezone
  const today = now && tz ? localDate(now, tz) : '',
    yesterday = today ? addDays(today, -1) : ''
  const [selected, setRange] = useState<{ from: string; to: string } | null>(null)
  const range = selected || {
    from: today ? addDays(today, page === 'history' ? -29 : -1) : '',
    to: today,
  }
  const records = useMyAttendance(slug, today ? range : null),
    cor = useMyCorrections(page === 'history' ? slug : null)
  const devicePages = page === 'clock' || page === 'home' || page === 'device-setup'
  const credentials = useEmployeeCredentials(slug, devicePages && DATA_SOURCE === 'api')
  const queries = page === 'history' ? [work, records, cor] : [work, records]
  if (waiting(...queries) || !now || !tz) return <Wait queries={queries} message="Retrieving your attendance records…" />
  const ctx = work.data!,
    { employee: e, workplace, schedule: s } = ctx
  const prior = records.data!.find(
    (r) =>
      r.date === yesterday &&
      r.checkIn &&
      !r.checkOut &&
      isOvernight(r.scheduledStart, r.scheduledEnd),
  )
  const record = prior || records.data!.find((r) => r.date === today) || null

  const liveMode = DATA_SOURCE === 'api'
  const row = liveMode
    ? record
      ? {
          scheduledStart: record.scheduledStart,
          scheduledEnd: record.scheduledEnd,
           status: record.serverAttendanceStatus,
          presence: serverPresence(record),
          workedMinutes:
            record.grossDurationSeconds !== null && record.grossDurationSeconds !== undefined
              ? Math.round(record.grossDurationSeconds / 60)
              : null,
          verification: serverVerification(record),
        }
      : s && s.days.includes(weekdayOf(today))
        ? {
            scheduledStart: s.startTime,
            scheduledEnd: s.endTime,
             status: null,
            presence: 'none' as const,
            workedMinutes: null,
            verification: null,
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

  const complete = Boolean(record?.checkOut),
    action = record?.checkIn ? 'check_out' : 'check_in'

  if (page === 'device-setup')
    return <EmployeeDeviceSetup policy={ctx.organisation.attendanceSecurity} timezone={tz} keys={credentials}
      replacementRequestedAt={e.replacementRequestedAt} />
  if (page === 'clock')
    return (
      <>
        <Clock key={`${ctx.organisation.id}:${e.id}:${workplace?.id}`} work={ctx} complete={complete} action={action}
          shiftDate={record?.date || today}
          registrationNeeded={liveMode && ctx.organisation.attendanceSecurity !== 'optional' &&
            (!ctx.organisation.attendanceSecurity || !credentials.data?.some(key => key.status === 'approved'))}
          readiness={<AttendanceReadiness policy={ctx.organisation.attendanceSecurity} credentials={credentials} />} />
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
                rows={WEEK_ORDER.map((d) => [
                  WEEKDAY_NAMES[d],
                  s.days.includes(d)
                    ? `${s.startTime}–${s.endTime}${isOvernight(s.startTime, s.endTime) ? ' (+1 day)' : ''}`
                    : 'Rest day',
                ])}
              />
              <p>
                {s.flexible ? 'Flexible start' : `${s.graceMinutes} min grace period`} ·{' '}
                {s.breakMinutes} min break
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
            className="attendance-table"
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
              <Form
                fields={[
                  {
                    group: 'Shift to correct',
                    name: 'date',
                    label: 'Shift date',
                    type: 'date',
                    max: today,
                    value: today,
                  },
                  {
                    name: 'type',
                    group: 'Shift to correct',
                    label: 'Correction type',
                    value: requestingCredentialException ? 'credential_exception' : undefined,
                    options: (requestingCredentialException
                      ? ['credential_exception']
                      : [
                          'missed_check_in',
                          'missed_check_out',
                          'connection_failed',
                          'location_unverified',
                          'incorrect_record',
                        ]).map((v) => [v, human(v)]),
                  },
                  {
                    name: 'proposedCheckIn',
                    group: 'Proposed times',
                    label: requestingCredentialException ? 'Attempted check-in time, if applicable' : 'Proposed check-in',
                    type: 'time',
                    optional: true,
                  },
                  {
                    name: 'proposedCheckOut',
                    group: 'Proposed times',
                    label: requestingCredentialException ? 'Attempted check-out time, if applicable' : 'Proposed check-out',
                    type: 'time',
                    optional: true,
                  },
                  {
                    group: 'Reason and evidence',
                    name: 'reason',
                    label: 'Reason',
                    type: 'textarea',
                    maxLength: 2000,
                  },
                  {
                    name: 'supportingInfo',
                    group: 'Reason and evidence',
                    label: 'Supporting details',
                    type: 'textarea',
                    optional: true,
                    maxLength: 2000,
                  },
                ]}
                validate={(v) => {
                  if (!isRealCalendarDate(v.date)) {
                    return 'Enter a valid shift calendar date.'
                  }
                  if (!v.proposedCheckIn && !v.proposedCheckOut) {
                    return requestingCredentialException
                      ? 'Enter the actual check-in or check-out time you are asking the employer to review.'
                      : 'Enter at least one proposed time.'
                  }
                  if (v.reason.length < 5 || v.reason.length > 2000) {
                    return 'Reason must be between 5 and 2000 characters.'
                  }
                  if (v.supportingInfo && v.supportingInfo.length > 2000) {
                    return 'Supporting details must be 2000 characters or fewer.'
                  }
                }}
                submit={(api, v) =>
                  api.createCorrection(slug, {
                    date: v.date,
                    type: v.type as CorrectionType,
                    reason: v.reason,
                    proposedCheckIn: v.proposedCheckIn || undefined,
                    proposedCheckOut: v.proposedCheckOut || undefined,
                    supportingInfo: v.supportingInfo || undefined,
                  })
                }
                done={done}
                refresh={['my-work', 'my-attendance', 'my-corrections', 'corrections', 'notifications']}
                button="Submit for review"
              />
            )}
          </TaskModal>
          <CorrectionList requests={cor.data!} timezone={tz} />
        </Panel>
      </>
    )
  return (
    <>
      <Heading
        title={`Hello, ${session.user.fullName.split(' ')[0]}`}
        note={formatDate(today, 'long')}
      />
      <Pending work={ctx} />
      {liveMode && <AttendanceReadiness policy={ctx.organisation.attendanceSecurity} credentials={credentials} />}
      <section className="shift-card">
        <p className="eyebrow">Your shift</p>
        <h2>{workplace?.name || 'No assigned workplace'}</h2>
        <p>
          <MapPin size={16} /> {workplace?.address || 'Contact your supervisor for an assignment.'}
        </p>
        <hr />
        <p>
          {prior
            ? 'Overnight shift'
            : s?.days.includes(weekdayOf(today))
              ? 'Scheduled today'
              : 'No scheduled shift today'}
        </p>
        <strong>{row ? `${row.scheduledStart} – ${row.scheduledEnd}` : '—'}</strong>
        <p>
          <Status value={row?.presence === 'none' ? row.status : row?.presence} />
        </p>
        <Link className="btn primary" href={complete ? '/employee/history' : '/employee/clock'}>
          <ScanLine size={18} />
          {complete ? 'View completed shift' : action === 'check_in' ? 'Clock in' : 'Clock out'}
        </Link>
      </section>
      <Metrics
        items={[
           ['Check-in', formatTime(record?.checkIn?.at, tz)],
           ['Check-out', formatTime(record?.checkOut?.at, tz)],
          [
            liveMode ? 'Gross elapsed hours' : 'Recorded hours',
            formatDuration(row?.workedMinutes),
          ],
        ]}
      />
      <Link className="text-link" href="/employee/history">
        View history or request a correction →
      </Link>
    </>
  )
}
