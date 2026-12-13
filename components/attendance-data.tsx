'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { DATA_SOURCE } from '@/lib/api/client'
import { describeError } from '@/lib/api/errors'
import {
  useApiAction,
  useAttendance,
  useAttendanceAttempts,
  useAttendanceRecords,
  useCorrections,
  useDashboardAnalytics,
  useDashboardSummary,
  useEmployees,
  useLiveAttendance,
  useNow,
  useOrganisation,
  useReportTrends,
  useSchedules,
  useTimesheets,
  useWorkplaces,
} from '@/lib/api/hooks'
import {
  buildRows,
  groupBy,
  periodKey,
  summarise,
  type DayRow,
  type Granularity,
} from '@/lib/attendance/logic'
import { DEFAULT_TIMEZONE } from '@/lib/config/site'
import { downloadFile } from '@/lib/csv'
import type {
  AttendanceRecord,
  DashboardSummary,
  DashboardTrendRow,
  Employee,
  Presence,
  VerificationStatus,
  Workplace,
} from '@/lib/domain/types'
import {
  addDays,
  formatDate,
  formatDuration,
  formatTime,
  isValidRange,
  localDate,
  startOfWeek,
} from '@/lib/time'
import { DashboardToolbar } from './dashboard-toolbar'
import { useShell } from './shell'
import {
  badge,
  Empty,
  Filter,
  Grid,
  Heading,
  human,
  Metrics,
  Panel,
  Wait,
  waiting,
  type Cell,
} from './work-ui'

import type { TrendGranularity } from './dashboard-analytics'

const Trend = dynamic(() => import('./trend'), { ssr: false })
const DashboardAnalyticsPanel = dynamic(
  () => import('./dashboard-analytics').then((mod) => mod.DashboardAnalyticsView),
  { ssr: false },
)
const options = (items: string[]): [string, string][] => items.map((v) => [v, human(v)])

function serverPresence(record: AttendanceRecord): Presence {
  if (!record.checkIn) return 'none'
  if (record.sessionStatus === 'COMPLETED' || record.checkOut) return 'checked_out'
  if (record.sessionStatus === 'INCOMPLETE') return 'missing_checkout'
  return 'working'
}

function serverVerification(record: AttendanceRecord): VerificationStatus | null {
  const states = [record.checkIn?.verification, record.checkOut?.verification].filter(
    (value): value is VerificationStatus => Boolean(value),
  )
  if (!states.length) return null
  if (states.includes('pending_review')) return 'pending_review'
  if (states.includes('corrected')) return 'corrected'
  return 'verified'
}

function mapServerRecordsToRows(
  records: AttendanceRecord[],
  employees: Employee[],
  workplaces: Workplace[],
): DayRow[] {
  const employeeById = new Map(employees.map((e) => [e.id, e]))
  const workplaceById = new Map(workplaces.map((w) => [w.id, w]))
  return records.map((record) => {
    const employee = employeeById.get(record.employeeId) ?? {
      id: record.employeeId,
      fullName: record.employeeId,
      employeeCode: '',
    }
    return {
      key: `${record.id}:${record.date}`,
      date: record.date,
      employee,
      workplace: workplaceById.get(record.workplaceId) ?? null,
      record,
      scheduledStart: record.scheduledStart,
      scheduledEnd: record.scheduledEnd,
      status: record.serverAttendanceStatus ?? 'not_due',
      presence: serverPresence(record),
      lateByMinutes: null,
      workedMinutes:
        record.grossDurationSeconds !== null && record.grossDurationSeconds !== undefined
          ? Math.round(record.grossDurationSeconds / 60)
          : null,
      verification: serverVerification(record),
    }
  })
}

export function useRoster() {
  const { slug } = useShell()
  const org = useOrganisation(slug),
    employees = useEmployees(slug),
    schedules = useSchedules(slug),
    workplaces = useWorkplaces(slug)
  return { org, employees, schedules, workplaces, queries: [org, employees, schedules, workplaces] }
}

export function useDayBook(
  days: number,
  live = false,
  filters?: { workplaceId?: string; employeeId?: string },
) {
  const roster = useRoster(),
    { slug } = useShell(),
    now = useNow()
  const tz = roster.org.data?.timezone || DEFAULT_TIMEZONE
  const today = now ? localDate(now, tz) : ''
  const [selected, setRange] = useState<{ from: string; to: string } | null>(null)
  const from = selected?.from || (today ? addDays(today, 1 - days) : ''),
    to = selected?.to || today
  const rangeParam =
    today && isValidRange(from, to)
      ? {
          from,
          to,
          ...(filters?.workplaceId ? { workplaceId: filters.workplaceId } : {}),
          ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
        }
      : null
  const attendance = useAttendance(slug, rangeParam, live)
  const { employees, schedules, workplaces } = roster
  const rows = useMemo(() => {
    if (!now || !employees.data || !workplaces.data || !attendance.data) return []
    if (DATA_SOURCE === 'api') {
      return mapServerRecordsToRows(attendance.data, employees.data, workplaces.data)
    }
    if (!schedules.data) return []
    return buildRows(
      {
        employees: employees.data,
        schedules: schedules.data,
        workplaces: workplaces.data,
        records: attendance.data,
      },
      { from, to },
      now,
      tz,
    )
  }, [now, employees.data, schedules.data, workplaces.data, attendance.data, from, to, tz])
  return {
    ...roster,
    queries: [...roster.queries, attendance],
    rows,
    now,
    tz,
    today,
    from,
    to,
    setRange,
  }
}

export function Range({
  from,
  to,
  today,
  setRange,
}: {
  from: string
  to: string
  today: string
  setRange: (r: { from: string; to: string }) => void
}) {
  return (
    <>
      <label className="field">
        From
        <input
          type="date"
          value={from}
          min={addDays(to, -366)}
          max={to}
          onChange={(e) => {
            const nextFrom = e.target.value
            if (e.target.validity.valid && isValidRange(nextFrom, to)) {
              setRange({ from: nextFrom, to })
            }
          }}
        />
      </label>
      <label className="field">
        Through
        <input
          type="date"
          value={to}
          max={today < addDays(from, 366) ? today : addDays(from, 366)}
          min={from}
          onChange={(e) => {
            const nextTo = e.target.value
            if (e.target.validity.valid && isValidRange(from, nextTo)) {
              setRange({ from, to: nextTo })
            }
          }}
        />
      </label>
    </>
  )
}

export function DayTable({
  rows,
  tz,
  base,
  exportName,
  onServerExport,
  serverExportPending,
}: {
  rows: DayRow[]
  tz: string
  base: string
  exportName?: string
  onServerExport?: () => void
  serverExportPending?: boolean
}) {
  const liveMode = DATA_SOURCE === 'api'
  return (
    <>
      <Grid
        exportName={liveMode ? undefined : exportName}
        headers={[
          'Employee',
          'Date',
          'Workplace',
          'Expected',
          'Check-in',
          'Check-out',
          'Arrival',
          'Presence',
          'Verification',
          liveMode ? 'Gross elapsed hours' : 'Hours',
        ]}
        className="attendance-table"
        rows={rows.map((r) => [
          {
            text: r.employee.fullName,
            view: (
              <Link className="text-link" href={`${base}/employees/${r.employee.id}`}>
                {r.employee.fullName}
              </Link>
            ),
          },
          r.date,
          r.workplace?.name || 'Unassigned',
          r.scheduledStart,
          formatTime(r.record?.checkIn?.at, tz),
          formatTime(r.record?.checkOut?.at, tz),
          badge(r.status),
          badge(r.presence === 'none' ? null : r.presence),
          badge(r.verification),
          formatDuration(r.workedMinutes),
        ])}
      />
      <p className="caption">
        Check-in and check-out show the effective times. Original times remain in the{' '}
        <Link className="text-link" href={`${base}/attendance/corrections`}>
          correction history
        </Link>
        .
      </p>
      {liveMode && onServerExport && (
        <div className="row" style={{ marginTop: '0.75rem' }}>
          <button
            type="button"
            className="btn outline"
            disabled={serverExportPending}
            onClick={onServerExport}
          >
            {serverExportPending ? 'Preparing CSV…' : 'Export CSV ↓'}
          </button>
        </div>
      )}
    </>
  )
}

const reportOptions = [
  'daily',
  'weekly',
  'monthly',
  'employee_punctuality',
  'absence_records',
  'working_hours',
  'workplace_comparison',
]

function SummaryTable({ rows, mode }: { rows: DayRow[]; mode: string }) {
  const group = (r: DayRow) =>
    mode === 'workplace_comparison'
      ? r.workplace?.name || 'Unassigned'
      : mode === 'employee_punctuality' || mode === 'working_hours'
        ? r.employee.fullName
        : periodKey(r.date, mode as Granularity)
  const data: Cell[][] = Array.from(groupBy(rows, group), ([key, grp]) => {
    const s = summarise(grp)
    return [
      key,
      s.expected,
      s.checkedIn,
      s.onTime,
      s.late,
      s.absent,
      s.pendingReview,
      formatDuration(s.workedMinutes),
    ]
  })
  return (
    <Grid
      className="attendance-table"
      headers={[
        human(mode),
        'Employee-days',
        'Checked in',
        'On time',
        'Late',
        'Absent',
        'Pending review',
        'Completed hours',
      ]}
      rows={data}
      exportName={`${mode}.csv`}
    />
  )
}

function ServerTrendsTable({
  trends,
  workplaces,
}: {
  trends: DashboardTrendRow[]
  workplaces: Workplace[]
}) {
  const nameById = new Map(workplaces.map((w) => [w.id, w.name]))
  return (
    <Grid
      headers={[
        'Date',
        'Workplace',
        'Expected',
        'Checked in',
        'On time',
        'Late',
        'Absent',
        'Incomplete',
        'Gross elapsed hours',
        'Attendance %',
        'Punctuality %',
      ]}
      rows={[...trends]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((row) => [
          row.date,
          nameById.get(row.workplaceId) ?? row.workplaceId,
          row.expected,
          row.checkedIn,
          row.onTime,
          row.late,
          row.absent,
          row.incomplete,
          formatDuration(row.checkedOut && row.grossDurationSeconds !== null
            ? row.grossDurationSeconds / 60
            : null),
          row.attendancePercent === null ? '—' : `${Math.round(row.attendancePercent)}%`,
          row.punctualityPercent === null ? '—' : `${Math.round(row.punctualityPercent)}%`,
        ])}
      empty="No daily summary rows for this period."
    />
  )
}

function AttendanceSummaryMetrics({
  summary,
  hideEmpty,
}: {
  summary: DashboardSummary
  hideEmpty: boolean
}) {
  const items: [string, string | number][] = [
    ['Expected', summary.expected],
    ['Checked in', summary.checkedIn],
    ['On time', summary.onTime],
    ['Late arrivals', summary.late],
    ['Not checked in', summary.overdue + summary.notYet],
    ['Checked out', summary.checkedOut],
  ]
  const rates: [string, number | null][] = [
    ['Attendance rate', summary.attendancePercent],
    ['Punctuality rate', summary.punctualityPercent],
  ]
  for (const [label, percent] of rates) {
    if (percent !== null || !hideEmpty) {
      items.push([label, percent === null ? '—' : `${Math.round(percent)}%`])
    }
  }
  const minutes = summary.grossDurationSeconds === null
    ? null
    : Math.round(summary.grossDurationSeconds / 60)
  const showHours = summary.checkedOut > 0
  if (showHours) items.push(['Gross elapsed hours', formatDuration(minutes)])

  return (
    <>
      <Metrics items={items} />
      {showHours && (
        <p className="caption">
          Gross elapsed hours report total shift duration without unpaid break deductions.
          Incomplete sessions have no completed duration. Historical ranges reflect materialised
          shifts only.
        </p>
      )}
    </>
  )
}

export function AttendanceView({ page }: { page: string }) {
  if (DATA_SOURCE === 'api') return <LiveAttendanceView page={page} />
  return <SampleAttendanceView page={page} />
}

function LiveAttendanceView({ page }: { page: string }) {
  const { slug, base, session, owner, search } = useShell()
  const dashboard = page === 'dashboard',
    live = page === 'attendance/live',
    timesheets = page === 'attendance/timesheets',
    recordsPage = page === 'attendance/records',
    report = page === 'reports'

  const orgQuery = useOrganisation(slug)
  const employeesQuery = useEmployees(slug)
  const workplacesQuery = useWorkplaces(slug)
  const now = useNow()
  const tz = orgQuery.data?.timezone || DEFAULT_TIMEZONE
  const today = now ? localDate(now, tz) : ''
  const [selected, setRange] = useState<{ from: string; to: string } | null>(null)
  const defaultDays = dashboard ? 7 : live ? 1 : 30
  const from = selected?.from || (today ? addDays(today, 1 - defaultDays) : ''),
    to = selected?.to || today

  const [wp, setWp] = useState('')
  const [status, setStatus] = useState('')
  const [verify, setVerify] = useState('')
  const [emp, setEmp] = useState('')
  const [granularity, setGranularity] = useState<TrendGranularity>('daily')
  const [reportKind, setReportKind] = useState<'attendance' | 'punctuality' | 'working-hours'>(
    'attendance',
  )
  const [storedExportId, setStoredExportId] = useState('')
  const [storedExportUrl, setStoredExportUrl] = useState('')
  const [storedExportError, setStoredExportError] = useState('')

  const { run, pending: actionPending } = useApiAction()

  const activeRange =
    today && isValidRange(from, to)
      ? {
          from,
          to,
          ...(wp ? { workplaceId: wp } : {}),
          ...(emp ? { employeeId: emp } : {}),
        }
      : null
  const todayRange = today
    ? {
        from: today,
        to: today,
        ...(wp ? { workplaceId: wp } : {}),
        ...(emp ? { employeeId: emp } : {}),
      }
    : null

  const liveRecordsQuery = useLiveAttendance(
    slug,
    dashboard || live ? todayRange : null,
  )
  // Start the "Needs attention" reads with the rest of the dashboard. FollowUp
  // mounts only after the day book loads and reuses these SWR keys, so this
  // removes a request round trip instead of adding requests.
  useAttendanceAttempts(slug, dashboard && today ? { from: today, to: today, ...(wp ? { workplaceId: wp } : {}) } : null)
  useCorrections(dashboard ? slug : null)
  const historicalRecordsQuery = useAttendanceRecords(
    slug,
    recordsPage ? activeRange : null,
  )
  const timesheetsQuery = useTimesheets(slug, timesheets ? activeRange : null)
  const analyticsQuery = useDashboardAnalytics(
    slug,
    dashboard ? activeRange : null,
    true,
  )
  const summaryQuery = useDashboardSummary(
    slug,
    live ? todayRange : report ? activeRange : null,
    live,
  )
  const trendsQuery = useReportTrends(
    slug,
    report ? reportKind : 'attendance',
    dashboard || report ? activeRange : null,
  )

  const requiredQueries = [
    orgQuery,
    employeesQuery,
    workplacesQuery,
    ...(dashboard ? [liveRecordsQuery] : []),
    ...(live ? [liveRecordsQuery, summaryQuery] : []),
    ...(recordsPage ? [historicalRecordsQuery] : []),
    ...(timesheets ? [timesheetsQuery] : []),
    ...(report ? [summaryQuery, trendsQuery] : []),
  ]

  if (waiting(...requiredQueries) || !now) {
    return <Wait queries={requiredQueries} />
  }

  const org = orgQuery.data!
  const employees = employeesQuery.data!
  const workplaces = workplacesQuery.data!
  const activeRecords = dashboard || live
    ? liveRecordsQuery.data!
    : recordsPage
      ? historicalRecordsQuery.data!
      : timesheets
        ? timesheetsQuery.data!
        : []

  const rows = mapServerRecordsToRows(activeRecords, employees, workplaces)
  const filtered = rows.filter(
    (r) =>
      (!wp || r.workplace?.id === wp) &&
      (!emp || r.employee.id === emp) &&
      (!status || status === r.status) &&
      (!verify || verify === r.verification) &&
      `${r.employee.fullName} ${r.employee.employeeCode}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  )

  const summary = summaryQuery.data
  const trends = trendsQuery.data ?? []
  const analyticsData =
    analyticsQuery.data &&
    typeof analyticsQuery.data === 'object' &&
    'workforce' in analyticsQuery.data &&
    'attendance' in analyticsQuery.data
      ? analyticsQuery.data
      : undefined

  async function triggerCsvExport() {
    if (!activeRange && !todayRange) return
    const queryRange = dashboard || live ? todayRange! : activeRange!
    const result = await run((api) => api.downloadReportCsv(slug, queryRange))
    if (result.ok) {
      downloadFile('attendance.csv', result.data, 'text/csv;charset=utf-8')
    }
  }

  const title = dashboard
    ? owner
      ? `Hello, ${session.user.fullName.split(' ')[0]}`
      : 'Supervisor overview'
    : live
      ? 'Live attendance'
      : report
        ? 'Reports'
        : timesheets
          ? 'Timesheets'
          : 'Attendance records'

  return (
    <>
      <Heading
        title={title}
        note={
          dashboard || live
            ? `${formatDate(today, 'long')} · ${tz}`
            : report
              ? 'Server-computed daily summaries, punctuality and gross elapsed hours.'
              : 'Shift history in the organisation’s local timezone.'
        }
      >
        {dashboard && (
          <Link className="btn primary" href={`${base}/attendance/corrections`}>
            Review corrections →
          </Link>
        )}
      </Heading>
      {owner && org.onboardingStep !== 'done' && (
        <p className="notice">
          Finish setting up your organisation.{' '}
          <Link className="text-link" href={`${base}/onboarding`}>
            Resume setup →
          </Link>
        </p>
      )}
      {dashboard ? (
        <DashboardToolbar
          scope={{ workplaceId: wp, employeeId: emp, range: selected }}
          defaultRange={{ from: addDays(today, 1 - defaultDays), to: today }}
          defaultLabel={`Last ${defaultDays} days`}
          today={today}
          employees={employees}
          workplaces={workplaces}
          onChange={(next) => {
            setWp(next.workplaceId)
            setEmp(next.employeeId)
            setRange(next.range)
          }}
        />
      ) : (
        <div className="filters" role="group" aria-label="Filters">
          <Filter
            label="Workplace"
            value={wp}
            set={setWp}
            all="All workplaces"
            options={workplaces.map((w) => [w.id, w.name])}
          />
          {!live && <Range from={from} to={to} today={today} setRange={setRange} />}
        </div>
      )}
      {dashboard && (
        <Panel title="Workforce and attendance analytics">
          <DashboardAnalyticsPanel
            analytics={analyticsData}
            loading={analyticsQuery.isLoading}
            error={analyticsQuery.error}
            onRetry={() => void analyticsQuery.mutate()}
            granularity={granularity}
            onGranularityChange={setGranularity}
          />
        </Panel>
      )}
      {(live || report) && summary && (
        <AttendanceSummaryMetrics summary={summary} hideEmpty={false} />
      )}

      {!report && (
        <Panel
          title={
            dashboard
              ? 'Live attendance'
              : timesheets
                ? 'Employee timesheets'
                : 'Shift register'
          }
        >
          <div className="filters">
            {!dashboard && (
              <Filter
                label="Employee"
                all="All employees"
                options={employees.map((e) => [e.id, e.fullName])}
                value={emp}
                set={setEmp}
              />
            )}
            <Filter
              label="Arrival"
              all="All statuses"
              value={status}
              set={setStatus}
              options={options(['on_time', 'late', 'not_due', 'not_checked_in', 'absent'])}
            />
            {!dashboard && (
              <Filter
                label="Verification"
                all="All states"
                value={verify}
                set={setVerify}
                options={options(['verified', 'corrected', 'pending_review'])}
              />
            )}
          </div>
          <DayTable
            rows={filtered}
            tz={tz}
            base={base}
            onServerExport={dashboard ? undefined : triggerCsvExport}
            serverExportPending={actionPending}
          />
        </Panel>
      )}

      {dashboard && <FollowUp rows={rows} wp={wp} from={today} tz={tz} />}

      {(dashboard || report) && (
        <Panel title={report ? 'Report builder' : 'Daily breakdown by workplace'}>
          <div className="filters" role="group" aria-label="Analysis period">
            {report && (
              <>
                <Filter
                  label="Employee"
                  all="All employees"
                  options={employees.map((e) => [e.id, e.fullName])}
                  value={emp}
                  set={setEmp}
                />
                <Filter
                  label="Report endpoint"
                  value={reportKind}
                  set={(v) => setReportKind(v as 'attendance' | 'punctuality' | 'working-hours')}
                  options={[
                    ['attendance', 'Attendance report'],
                    ['punctuality', 'Punctuality report'],
                    ['working-hours', 'Working hours report'],
                  ]}
                />
              </>
            )}
          </div>
          {report && (
            <p className="caption">
              Attendance, punctuality, and working-hours routes return the same daily workplace
              summary metrics in API v1.
            </p>
          )}
          {!trends.length ? (
            <Empty>No attendance data for this period.</Empty>
          ) : (
            <>
              {report && <Trend trendRows={trends} compact={employees.length <= 3} />}
              <ServerTrendsTable trends={trends} workplaces={workplaces} />
            </>
          )}
          {report && (
            <div className="row" style={{ marginTop: '0.75rem' }}>
              <button
                type="button"
                className="btn outline"
                disabled={actionPending}
                onClick={triggerCsvExport}
              >
                {actionPending ? 'Preparing CSV…' : 'Direct CSV download ↓'}
              </button>
            </div>
          )}
        </Panel>
      )}

      {report && owner && (
        <Panel title="Stored CSV exports">
          <p>
            Generate an export file in object storage and retrieve a short-lived download link
            (valid for 60 seconds). Requires configured server object storage.
          </p>
          <div className="row">
            <button
              type="button"
              className="btn outline"
              disabled={actionPending || !activeRange}
              onClick={async () => {
                if (!activeRange) return
                setStoredExportError('')
                setStoredExportUrl('')
                const result = await run((api) => api.createStoredExport(slug, activeRange), {
                  onError: (err) => setStoredExportError(describeError(err).description),
                })
                if (result.ok) setStoredExportId(result.data.id)
              }}
            >
              Create stored export
            </button>
            {storedExportId && (
              <button
                type="button"
                className="btn primary"
                disabled={actionPending}
                onClick={async () => {
                  setStoredExportError('')
                  const result = await run((api) => api.getStoredExportUrl(slug, storedExportId), {
                    onError: (err) => setStoredExportError(describeError(err).description),
                  })
                  if (result.ok) setStoredExportUrl(result.data.url)
                }}
              >
                Get 60s download link
              </button>
            )}
          </div>
          {storedExportId && (
            <p className="caption">Stored export ID: <code>{storedExportId}</code></p>
          )}
          {storedExportUrl && (
            <p>
              <a
                className="text-link"
                href={storedExportUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Download stored CSV (expires in 60 seconds) →
              </a>
            </p>
          )}
          {storedExportError && (
            <p className="error" role="alert">
              {storedExportError}
            </p>
          )}
        </Panel>
      )}
    </>
  )
}

function SampleAttendanceView({ page }: { page: string }) {
  const { slug, base, session, owner, search } = useShell()
  const dashboard = page === 'dashboard',
    live = page === 'attendance/live',
    timesheets = page === 'attendance/timesheets',
    report = page === 'reports'
  const book = useDayBook(dashboard ? 7 : live ? 1 : 30, dashboard || live)
  const todayRecords = useAttendance(
    dashboard ? slug : null,
    book.today ? { from: book.today, to: book.today } : null,
    true,
  )
  const [wp, setWp] = useState(''),
    [status, setStatus] = useState(''),
    [verify, setVerify] = useState(''),
    [emp, setEmp] = useState(''),
    [mode, setMode] = useState('daily'),
    [granularity, setGranularity] = useState<TrendGranularity>('daily')
  const sampleAnalyticsRange =
    dashboard && book.today && isValidRange(book.from, book.to)
      ? {
          from: book.from,
          to: book.to,
          ...(wp ? { workplaceId: wp } : {}),
          ...(emp ? { employeeId: emp } : {}),
        }
      : null
  const sampleAnalytics = useDashboardAnalytics(slug, sampleAnalyticsRange, true)
  const queries = dashboard ? [...book.queries, todayRecords] : book.queries
  if (waiting(...queries)) return <Wait queries={queries} />
  const { rows, today, tz, org } = book
  const scoped = rows.filter((r) => !wp || r.workplace?.id === wp)
  const day = dashboard
    ? buildRows(
        {
          employees: book.employees.data!,
          schedules: book.schedules.data!,
          workplaces: book.workplaces.data!,
          records: todayRecords.data!,
        },
        { from: today, to: today },
        book.now!,
        tz,
      ).filter((r) => !wp || r.workplace?.id === wp)
    : scoped.filter((r) => r.date === today)
  const filtered = (dashboard ? day : scoped).filter(
    (r) =>
      (!emp || emp === r.employee.id) &&
      (!status || status === r.status) &&
      (!verify || verify === r.verification) &&
      `${r.employee.fullName} ${r.employee.employeeCode}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  const s = summarise(day)
  const title = dashboard
    ? owner
      ? `Hello, ${session.user.fullName.split(' ')[0]}`
      : 'Supervisor overview'
    : live
      ? 'Live attendance'
      : report
        ? 'Reports'
        : timesheets
          ? 'Timesheets'
          : 'Attendance records'
  return (
    <>
      <Heading
        title={title}
        note={
          dashboard || live
            ? `${formatDate(today, 'long')} · ${tz}`
            : report
              ? 'Compare scheduled days, punctuality and completed hours.'
              : 'Review shift history in the organisation’s local time.'
        }
      >
        {dashboard && (
          <Link className="btn primary" href={`${base}/attendance/corrections`}>
            Review corrections →
          </Link>
        )}
      </Heading>
      {owner && org.data?.onboardingStep !== 'done' && (
        <p className="notice">
          Finish setting up your organisation.{' '}
          <Link className="text-link" href={`${base}/onboarding`}>
            Resume setup →
          </Link>
        </p>
      )}
      {dashboard ? (
        <DashboardToolbar
          scope={{
            workplaceId: wp,
            employeeId: emp,
            range:
              book.from === addDays(today, -6) && book.to === today
                ? null
                : { from: book.from, to: book.to },
          }}
          defaultRange={{ from: addDays(today, -6), to: today }}
          defaultLabel="Last 7 days"
          today={today}
          employees={book.employees.data!}
          workplaces={book.workplaces.data!}
          onChange={(next) => {
            setWp(next.workplaceId)
            setEmp(next.employeeId)
            book.setRange(next.range)
          }}
        />
      ) : (
        <div className="filters" role="group" aria-label="Filters">
          <Filter
            label="Workplace"
            value={wp}
            set={setWp}
            all="All workplaces"
            options={book.workplaces.data!.map((w) => [w.id, w.name])}
          />
          {!live && <Range {...book} />}
        </div>
      )}
      {dashboard && (
        <Panel title="Workforce and attendance analytics">
          <DashboardAnalyticsPanel
            analytics={sampleAnalytics.data}
            loading={sampleAnalytics.isLoading}
            error={sampleAnalytics.error}
            onRetry={() => void sampleAnalytics.mutate()}
            granularity={granularity}
            onGranularityChange={setGranularity}
          />
        </Panel>
      )}
      {live && (
        <>
          <Metrics
            items={[
              ['Expected today', s.expected],
              ['Checked in', s.checkedIn],
              ['On time', s.onTime],
              ['Late arrivals', s.late],
              ['Not checked in', s.expected - s.checkedIn],
              ['Checked out', s.checkedOut],
            ]}
          />
          <p className="caption">
            Checked in includes on-time and late arrivals. Not checked in includes shifts still to
            start.
          </p>
        </>
      )}
      <Panel
        title={
          dashboard
            ? 'Live attendance'
            : report
              ? 'Report builder'
              : timesheets
                ? 'Employee timesheets'
                : 'Shift register'
        }
      >
        <div className="filters">
          {!dashboard && (
            <Filter
              label="Employee"
              all="All employees"
              options={book.employees.data!.map((e) => [e.id, e.fullName])}
              value={emp}
              set={setEmp}
            />
          )}
          <Filter
            label="Arrival"
            all="All statuses"
            value={status}
            set={setStatus}
            options={options(['on_time', 'late', 'not_due', 'not_checked_in', 'absent'])}
          />
          {!dashboard && (
            <Filter
              label="Verification"
              all="All states"
              value={verify}
              set={setVerify}
              options={options(['verified', 'corrected', 'pending_review'])}
            />
          )}
          {(report || timesheets) && (
            <Filter
              label="View"
              value={mode}
              set={setMode}
              options={options(report ? reportOptions : ['daily', 'weekly'])}
            />
          )}
        </div>
        {report && mode !== 'absence_records' ? (
          <SummaryTable rows={filtered} mode={mode} />
        ) : timesheets && mode === 'weekly' ? (
          <Grid
            className="attendance-table"
            headers={['Employee', 'Week starting', 'Completed hours', 'Missing check-outs']}
            rows={Array.from(
              groupBy(filtered, (r) => `${r.employee.id}:${startOfWeek(r.date)}`),
              ([, group]) => [
                group[0].employee.fullName,
                startOfWeek(group[0].date),
                formatDuration(summarise(group).workedMinutes),
                summarise(group).missingCheckout,
              ],
            )}
            exportName="weekly-timesheets.csv"
          />
        ) : (
          <DayTable
            rows={report ? filtered.filter((r) => r.status === 'absent') : filtered}
            tz={tz}
            base={base}
            exportName={dashboard ? undefined : 'attendance.csv'}
          />
        )}
      </Panel>
      {dashboard && <FollowUp rows={day} wp={wp} from={today} tz={tz} />}
      {(dashboard || report) && (
        <Panel title="Attendance over the selected period">
          {!scoped.length ? (
            <Empty>No attendance data for this period.</Empty>
          ) : (
            <>
              <Trend rows={scoped} compact={book.employees.data!.length <= 3} />
              <SummaryTable mode="daily" rows={scoped} />
            </>
          )}
        </Panel>
      )}
    </>
  )
}

function FollowUp({
  rows,
  wp,
  from,
  tz,
}: {
  rows: DayRow[]
  wp: string
  from: string
  tz: string
}) {
  const { slug, base } = useShell(),
    attempts = useAttendanceAttempts(slug, { from, to: from, ...(wp ? { workplaceId: wp } : {}) }),
    cor = useCorrections(slug),
    employees = useEmployees(slug)
  if (waiting(attempts, cor, employees)) return <Wait queries={[attempts, cor, employees]} />
  const items = rows.filter(
    (r) =>
      r.status === 'absent' || r.status === 'not_checked_in' || r.presence === 'missing_checkout',
  )
  const requests = cor.data!.filter(
    (c) =>
      c.status === 'pending' &&
      (!wp || employees.data!.find((e) => e.id === c.employeeId)?.workplaceId === wp),
  )
  return (
    <Panel title="Needs attention">
      <p>
        <Link className="text-link" href={`${base}/attendance/corrections`}>
          {requests.length} correction requests awaiting review →
        </Link>
      </p>
      <Grid
        className="attendance-table"
        headers={['Employee', 'Follow-up', 'Time']}
        rows={[
          ...items.map((r) => [
            r.employee.fullName,
            human(r.presence === 'missing_checkout' ? r.presence : r.status),
            r.scheduledStart,
          ]),
          ...attempts
            .data!.filter((a) => !wp || a.workplaceId === wp)
            .map((a) => [
              employees.data!.find((e) => e.id === a.employeeId)?.fullName || 'Employee',
              human(a.reason),
              formatTime(a.at, tz),
            ]),
        ]}
        empty="No missed shifts or rejected attempts to follow up today."
      />
    </Panel>
  )
}
