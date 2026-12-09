'use client'

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import type { DashboardAnalytics } from '@/lib/domain/types'
import { formatDate, formatDuration } from '@/lib/time'
import { Empty, Filter, Grid, Metrics, Panel } from './work-ui'
import { Loading, Recovery } from './recovery'

export type TrendGranularity = 'daily' | 'weekly' | 'monthly'

const workforceConfig = {
  active: { label: 'Active', color: '#0f6b47' },
  invited: { label: 'Invited', color: '#a16207' },
  awaitingActivation: { label: 'Awaiting activation', color: '#0284c7' },
  deactivated: { label: 'Deactivated', color: '#64748b' },
} satisfies ChartConfig

const attendanceConfig = {
  value: { label: 'Shifts', color: '#0f6b47' },
  present: { label: 'Present', color: '#0f6b47' },
  late: { label: 'Late', color: '#d97706' },
  absent: { label: 'Absent', color: '#b42318' },
  missing: { label: 'Missing clock-outs', color: '#7c3aed' },
} satisfies ChartConfig

const trendConfig = {
  attendancePercent: { label: 'Attendance %', color: '#0f6b47' },
  punctualityPercent: { label: 'Punctuality %', color: '#0284c7' },
  absentPercent: { label: 'Absenteeism %', color: '#b42318' },
} satisfies ChartConfig

const hoursConfig = {
  hours: { label: 'Completed hours', color: '#0f6b47' },
} satisfies ChartConfig

function formatHoursMetric(seconds: number | null, hours: number | null): string {
  if (seconds !== null) return formatDuration(Math.round(seconds / 60))
  if (hours !== null) return `${hours} h`
  return '—'
}

function formatTrendLabel(period: string, granularity: TrendGranularity): string {
  if (granularity === 'daily') return formatDate(period, 'short')
  if (granularity === 'weekly') return `Wk ${formatDate(period, 'short')}`
  return period
}

export function DashboardAnalyticsView({
  analytics,
  loading,
  error,
  onRetry,
  granularity,
  onGranularityChange,
}: {
  analytics?: DashboardAnalytics
  loading: boolean
  error?: unknown
  onRetry: () => void
  granularity: TrendGranularity
  onGranularityChange: (next: TrendGranularity) => void
}) {
  if (loading && !analytics) {
    return (
      <Panel title="Dashboard analytics">
        <Loading message="Loading dashboard analytics…" />
      </Panel>
    )
  }

  if (error && !analytics) {
    return (
      <Panel title="Dashboard analytics">
        <Recovery error={error} retry={onRetry} />
      </Panel>
    )
  }

  if (
    !analytics ||
    typeof analytics !== 'object' ||
    !analytics.workforce ||
    !analytics.attendance ||
    !analytics.trends ||
    !analytics.workingHours
  ) {
    return (
      <Panel title="Dashboard analytics">
        <Empty>Select a valid reporting period to view analytics.</Empty>
      </Panel>
    )
  }

  const { workforce, attendance, trends, workingHours } = analytics

  const workforceSlices = [
    { key: 'active', name: 'Active', value: workforce.active, fill: '#0f6b47' },
    { key: 'invited', name: 'Invited', value: workforce.invited, fill: '#a16207' },
    ...(workforce.awaitingActivation > 0
      ? [{ key: 'awaitingActivation', name: 'Awaiting activation', value: workforce.awaitingActivation, fill: '#0284c7' }]
      : []),
    { key: 'deactivated', name: 'Deactivated', value: workforce.deactivated, fill: '#64748b' },
  ]
  const activeSlices = workforceSlices.filter((slice) => slice.value > 0)

  const workplaceDistData = workforce.byWorkplace.map((site) => ({
    name: site.workplaceName,
    active: site.active,
    invited: site.invited,
    awaitingActivation: site.awaitingActivation,
    deactivated: site.deactivated,
  }))

  const attendanceOverviewData = [
    { key: 'present', label: 'Present', value: attendance.checkedIn, fill: '#0f6b47' },
    { key: 'absent', label: 'Absent', value: attendance.absent, fill: '#b42318' },
    { key: 'late', label: 'Late', value: attendance.late, fill: '#d97706' },
    { key: 'missing', label: 'Missing clock-outs', value: attendance.missingClockOuts, fill: '#7c3aed' },
  ]
  const hasAttendanceOverview = attendanceOverviewData.some((item) => item.value > 0)

  const trendSeries = trends[granularity].map((bucket) => ({
    label: formatTrendLabel(bucket.period, granularity),
    attendancePercent: bucket.attendancePercent === null ? null : Number(bucket.attendancePercent.toFixed(1)),
    punctualityPercent: bucket.punctualityPercent === null ? null : Number(bucket.punctualityPercent.toFixed(1)),
    absentPercent: bucket.absentPercent === null ? null : Number(bucket.absentPercent.toFixed(1)),
  }))

  const workplaceHoursData = workingHours.byWorkplace
    .filter((item) => item.totalCompletedHours !== null)
    .map((item) => ({
      name: item.workplaceName,
      hours: item.totalCompletedHours ?? 0,
    }))

  const employeeHoursData = workingHours.byEmployee
    .filter((item) => item.totalCompletedHours !== null)
    .slice(0, 15)
    .map((item) => ({
      name: item.employeeCode ? `${item.fullName} (${item.employeeCode})` : item.fullName,
      hours: item.totalCompletedHours ?? 0,
    }))

  return (
    <>
      <Metrics
        items={[
          ['Total employees', workforce.total],
          ['Active employees', workforce.active],
          ['Invited employees', workforce.invited],
          ['Deactivated employees', workforce.deactivated],
          [
            'Attendance rate',
            attendance.attendancePercent === null ? '—' : `${Math.round(attendance.attendancePercent)}%`,
          ],
          [
            'Punctuality rate',
            attendance.punctualityPercent === null ? '—' : `${Math.round(attendance.punctualityPercent)}%`,
          ],
          [
            'Completed hours',
            formatHoursMetric(workingHours.totalCompletedSeconds, workingHours.totalCompletedHours),
          ],
          ['Completed sessions', workingHours.completedSessions],
        ]}
      />
      <p className="caption">
        Completed working hours reflect finished sessions in the selected range ({analytics.range.from} to{' '}
        {analytics.range.to}, {analytics.range.timezone}). Open and incomplete sessions are excluded.
      </p>

      <div className="analytics-grid">
        <section className="analytics-card" aria-label="Workforce statuses">
          <h3>Workforce statuses</h3>
          <p className="caption">
            Mutually exclusive directory statuses ({workforce.total} total
            {workforce.awaitingActivation > 0
              ? `; ${workforce.awaitingActivation} awaiting activation`
              : ''}
            ).
          </p>
          {workforce.total === 0 ? (
            <Empty>No employees match the current filters.</Empty>
          ) : (
            <>
              <ChartContainer config={workforceConfig} className="analytics-chart">
                <PieChart>
                  <ChartTooltip content={<ChartTooltipContent nameKey="name" />} />
                  <Pie
                    data={activeSlices}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {activeSlices.map((slice) => (
                      <Cell key={slice.key} fill={slice.fill} />
                    ))}
                  </Pie>
                </PieChart>
              </ChartContainer>
              <div className="analytics-legend" role="list" aria-label="Workforce status counts">
                {workforceSlices.map((slice) => (
                  <span key={slice.key} className="analytics-legend-item" role="listitem">
                    <span className="analytics-swatch" style={{ backgroundColor: slice.fill }} />
                    {slice.name}: <strong>{slice.value}</strong>
                  </span>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="analytics-card" aria-label="Employees by workplace">
          <h3>Employees by workplace</h3>
          <p className="caption">Current primary workplace distribution by status.</p>
          {!workplaceDistData.length ? (
            <Empty>No workplace assignments match the current filters.</Empty>
          ) : (
            <>
              <ChartContainer config={workforceConfig} className="analytics-chart">
                <BarChart data={workplaceDistData}>
                  <CartesianGrid vertical={false} stroke="#e0e0d8" />
                  <XAxis dataKey="name" fontSize={11} interval={workplaceDistData.length === 1 ? 0 : 'preserveEnd'} />
                  <YAxis width={30} allowDecimals={false} fontSize={11} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar name="Active" dataKey="active" stackId="wp" fill="#0f6b47" />
                  <Bar name="Invited" dataKey="invited" stackId="wp" fill="#a16207" />
                  <Bar name="Awaiting activation" dataKey="awaitingActivation" stackId="wp" fill="#0284c7" />
                  <Bar name="Deactivated" dataKey="deactivated" stackId="wp" fill="#64748b" />
                </BarChart>
              </ChartContainer>
              <div className="analytics-legend">
                {workforceSlices.map((slice) => (
                  <span key={slice.key} className="analytics-legend-item">
                    <span className="analytics-swatch" style={{ backgroundColor: slice.fill }} />
                    {slice.name}
                  </span>
                ))}
              </div>
              <details className="caption">
                <summary className="text-link">View workplace data</summary>
                <Grid
                  headers={['Workplace', 'Active', 'Invited', 'Awaiting activation', 'Deactivated']}
                  rows={workplaceDistData.map((site) => [
                    site.name, site.active, site.invited, site.awaitingActivation, site.deactivated,
                  ])}
                />
              </details>
            </>
          )}
        </section>

        <section className="analytics-card" aria-label="Attendance overview">
          <h3>Attendance overview</h3>
          <p className="caption">
            {attendance.scheduledEmployees} scheduled · {attendance.presentEmployees} present ·{' '}
            {attendance.absentEmployees} absent · {attendance.lateEmployees} late ·{' '}
            {attendance.missingClockOutEmployees} missing clock-out
          </p>
          {!hasAttendanceOverview && attendance.expected === 0 ? (
            <Empty>No scheduled shifts in the selected reporting period.</Empty>
          ) : (
            <ChartContainer config={attendanceConfig} className="analytics-chart">
              <BarChart data={attendanceOverviewData}>
                <CartesianGrid vertical={false} stroke="#e0e0d8" />
                <XAxis dataKey="label" fontSize={11} />
                <YAxis width={30} allowDecimals={false} fontSize={11} />
                <ChartTooltip content={<ChartTooltipContent nameKey="label" />} />
                <Bar dataKey="value" name="Shifts">
                  {attendanceOverviewData.map((item) => (
                    <Cell key={item.key} fill={item.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          )}
        </section>

        <section className="analytics-card" aria-label="Working hours by workplace">
          <h3>Working hours by workplace</h3>
          <p className="caption">Completed gross shift hours per workplace.</p>
          {!workplaceHoursData.length ? (
            <Empty>No completed working hours recorded by workplace.</Empty>
          ) : (
            <ChartContainer config={hoursConfig} className="analytics-chart">
              <BarChart data={workplaceHoursData}>
                <CartesianGrid vertical={false} stroke="#e0e0d8" />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis width={36} fontSize={11} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar name="Completed hours" dataKey="hours" fill="#0f6b47" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          )}
        </section>

        <section className="analytics-card analytics-card-wide" aria-label="Attendance, punctuality and absenteeism trends">
          <div className="row between">
            <div>
              <h3>Attendance, punctuality and absenteeism trends</h3>
              <p className="caption">Percentages computed by the backend for the selected period.</p>
            </div>
            <Filter
              label="Trend interval"
              value={granularity}
              set={(v) => onGranularityChange(v as TrendGranularity)}
              options={[
                ['daily', 'Daily'],
                ['weekly', 'Weekly'],
                ['monthly', 'Monthly'],
              ]}
            />
          </div>
          {!trendSeries.length ? (
            <Empty>No trend data available for the selected period.</Empty>
          ) : (
            <>
              <ChartContainer config={trendConfig} className="analytics-chart">
                <LineChart data={trendSeries}>
                  <CartesianGrid vertical={false} stroke="#e0e0d8" />
                  <XAxis dataKey="label" fontSize={11} interval={trendSeries.length <= 2 ? 0 : 'preserveEnd'} />
                  <YAxis width={36} domain={[0, 100]} fontSize={11} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Line
                    type="monotone"
                    dataKey="attendancePercent"
                    name="Attendance %"
                    stroke="#0f6b47"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="punctualityPercent"
                    name="Punctuality %"
                    stroke="#0284c7"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="absentPercent"
                    name="Absenteeism %"
                    stroke="#b42318"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ChartContainer>
              <div className="analytics-legend">
                <span className="analytics-legend-item">
                  <span className="analytics-swatch" style={{ backgroundColor: '#0f6b47' }} />
                  Attendance %
                </span>
                <span className="analytics-legend-item">
                  <span className="analytics-swatch" style={{ backgroundColor: '#0284c7' }} />
                  Punctuality %
                </span>
                <span className="analytics-legend-item">
                  <span className="analytics-swatch" style={{ backgroundColor: '#b42318' }} />
                  Absenteeism %
                </span>
              </div>
              <details className="caption">
                <summary className="text-link">View trend data</summary>
                <Grid
                  key={granularity}
                  headers={['Period', 'Attendance %', 'Punctuality %', 'Absenteeism %']}
                  rows={trendSeries.map((bucket) => [
                    bucket.label,
                    bucket.attendancePercent === null ? '—' : `${bucket.attendancePercent}%`,
                    bucket.punctualityPercent === null ? '—' : `${bucket.punctualityPercent}%`,
                    bucket.absentPercent === null ? '—' : `${bucket.absentPercent}%`,
                  ])}
                />
              </details>
            </>
          )}
        </section>

        <section className="analytics-card analytics-card-wide" aria-label="Working hours by employee">
          <h3>Working hours by employee</h3>
          <p className="caption">Completed gross shift hours per employee (top 15 in selected scope).</p>
          {!employeeHoursData.length ? (
            <Empty>No completed employee working hours in this reporting period.</Empty>
          ) : (
            <ChartContainer config={hoursConfig} className="analytics-chart">
              <BarChart data={employeeHoursData}>
                <CartesianGrid vertical={false} stroke="#e0e0d8" />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis width={36} fontSize={11} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar name="Completed hours" dataKey="hours" fill="#0f6b47" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          )}
        </section>
      </div>
    </>
  )
}
