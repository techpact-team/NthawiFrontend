'use client'

import { useSyncExternalStore, type ReactNode } from 'react'
import {
  Bar,
  BarChart,
  BarStack,
  CartesianGrid,
  Cell,
  Label,
  Line,
  LineChart,
  Pie,
  PieChart,
  XAxis,
  YAxis,
  usePlotArea,
  useXAxisScale,
  useYAxisScale,
  type LabelProps,
} from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipCard,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import type { DashboardAnalytics, DashboardTrendBucket, WorkingHoursBucket } from '@/lib/domain/types'
import { addDays, eachDate, formatDate, formatDuration } from '@/lib/time'
import { Empty, Filter, Grid, Metrics, Panel } from './work-ui'
import { Loading, Recovery } from './recovery'

export type TrendGranularity = 'daily' | 'weekly' | 'monthly'

/**
 * Nthawi brand colours, unchanged. Colour is never the only identity channel:
 * every bar row is named, every multi-series chart has a legend, and every
 * chart has a table view.
 */
const tone = {
  active: '#0f6b47',
  invited: '#a16207',
  deactivated: '#64748b',
  present: '#0f6b47',
  late: '#d97706',
  absent: '#b42318',
  missing: '#7c3aed',
  attendance: '#0f6b47',
  punctuality: '#0284c7',
  absenteeism: '#b42318',
} as const

const GRID_STROKE = 'var(--border)'
const AXIS_TEXT = { fontSize: 11, fill: 'var(--muted-foreground)' }

// Directory statuses that are mutually exclusive. "Awaiting activation" is a
// subset of "Invited" in the API, so it is reported as a note, never stacked.
const STATUS_KEYS = ['active', 'invited', 'deactivated'] as const
type StatusKey = (typeof STATUS_KEYS)[number]

const workforceConfig = {
  active: { label: 'Active', color: tone.active },
  invited: { label: 'Invited', color: tone.invited },
  deactivated: { label: 'Deactivated', color: tone.deactivated },
} satisfies ChartConfig

const shiftConfig = {
  value: { label: 'Shifts', color: tone.present },
} satisfies ChartConfig

const trendConfig = {
  attendancePercent: { label: 'Attendance', color: tone.attendance },
  punctualityPercent: { label: 'Punctuality', color: tone.punctuality },
  absentPercent: { label: 'Absenteeism', color: tone.absenteeism },
} satisfies ChartConfig

const hoursConfig = {
  value: { label: 'Completed hours', color: tone.present },
} satisfies ChartConfig

const TREND_LINES = [
  ['attendancePercent', 'Attendance', 'Attendance %', tone.attendance],
  ['punctualityPercent', 'Punctuality', 'Punctuality %', tone.punctuality],
  ['absentPercent', 'Absenteeism', 'Absenteeism %', tone.absenteeism],
] as const

/* ── Responsive geometry ─────────────────────────────────────────────────── */

const NARROW_QUERY = '(max-width: 640px)'

function subscribeNarrow(notify: () => void) {
  const query = window.matchMedia(NARROW_QUERY)
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}

type BarGeometry = { thickness: number; row: number }

/** Thin bars: 16px on phones, 22px on wider screens; each row holds its name above the bar. */
function useBarGeometry(): BarGeometry {
  const narrow = useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false,
  )
  const thickness = narrow ? 16 : 22
  return { thickness, row: thickness + 28 }
}

/** Plot rows plus the top margin and the value axis band, so the axis is never clipped. */
const rowsHeight = (rows: number, geometry: BarGeometry) => rows * geometry.row + 46

/* ── Labels ──────────────────────────────────────────────────────────────── */

type RowLabel = {
  /** Unique category key of the row on the hidden Y axis. */
  key: string
  name: string
  /** Data value where the bar (or the whole stack) ends. */
  end: number
  /** The one number written after the bar end. */
  text: string
}

/**
 * Each row's name above its bar and its value after the bar end, placed from
 * the chart's own scales. Zero-length rows keep their name and show their "0".
 */
function RowLabels({ rows, thickness }: { rows: RowLabel[]; thickness: number }) {
  const yScale = useYAxisScale()
  const xScale = useXAxisScale()
  const plot = usePlotArea()
  if (!yScale || !xScale || !plot) return null
  const limit = Math.max(8, Math.floor((plot.width - 4) / 6.8))
  return (
    <g className="analytics-row-labels">
      {rows.map((row) => {
        const middle = yScale(row.key, { position: 'middle' })
        if (middle === undefined) return null
        const endX = xScale(row.end) ?? plot.x
        const shown = row.name.length > limit ? `${row.name.slice(0, limit - 1)}…` : row.name
        return (
          <g key={row.key}>
            <text x={plot.x} y={middle - thickness / 2 - 7} className="analytics-row-name">
              <title>{row.name}</title>
              {shown}
            </text>
            <text x={endX + 6} y={middle} dominantBaseline="central" className="analytics-bar-value">
              {row.text}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/** The employee total in the middle of the donut. */
function donutCentre(total: number) {
  return function Centre(props: LabelProps) {
    const circle = props.viewBox as { cx?: unknown; cy?: unknown } | undefined
    if (typeof circle?.cx !== 'number' || typeof circle?.cy !== 'number') return null
    return (
      <text x={circle.cx} y={circle.cy} textAnchor="middle">
        <tspan x={circle.cx} dy="-0.1em" className="analytics-donut-total">
          {total}
        </tspan>
        <tspan x={circle.cx} dy="1.4em" className="analytics-donut-caption">
          {total === 1 ? 'employee' : 'employees'}
        </tspan>
      </text>
    )
  }
}

/* ── Formatting ──────────────────────────────────────────────────────────── */

const count = (value: number, unit: string) => `${value.toLocaleString()} ${value === 1 ? unit : `${unit}s`}`

/** The backend's completed seconds as working time: "0h 06m", or "Under 1 min" for a few seconds. */
function durationText(seconds: number): string {
  if (seconds > 0 && seconds < 60) return 'Under 1 min'
  return formatDuration(Math.round(seconds / 60))
}

function completedSeconds(bucket: WorkingHoursBucket): number | null {
  if (bucket.totalCompletedSeconds !== null) return bucket.totalCompletedSeconds
  return bucket.totalCompletedHours !== null ? Math.round(bucket.totalCompletedHours * 3600) : null
}

/** Plot durations in minutes below two hours and in hours above, so ticks stay readable. */
function durationScale(maxSeconds: number) {
  return maxSeconds < 2 * 3600
    ? { divisor: 60, unit: 'min', decimals: false }
    : { divisor: 3600, unit: 'h', decimals: true }
}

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

const percent = (value: number | null | undefined) =>
  value === null || value === undefined ? null : Number(value.toFixed(1))

function nextMonth(period: string): string {
  const [year, month] = period.split('-').map(Number)
  const next = month === 12 ? [year + 1, 1] : [year, month + 1]
  return `${next[0]}-${String(next[1]).padStart(2, '0')}`
}

/**
 * Every period in the selected range, in order. The API omits periods without
 * scheduled shifts; listing them as empty keeps the line from joining across
 * dates that have no observations.
 */
function trendPeriods(
  buckets: DashboardTrendBucket[],
  granularity: TrendGranularity,
  range: DashboardAnalytics['range'],
): { period: string; bucket: DashboardTrendBucket | null }[] {
  const byPeriod = new Map(buckets.map((bucket) => [bucket.period, bucket]))
  const known = [...byPeriod.keys()].sort()
  let periods: string[]
  if (granularity === 'daily') {
    periods = /^\d{4}-\d{2}-\d{2}$/.test(range.from) && range.from <= range.to ? eachDate(range.from, range.to) : []
  } else {
    // Weeks and months keep the API's own alignment: only gaps between
    // returned periods are filled.
    const step = granularity === 'weekly' ? (period: string) => addDays(period, 7) : nextMonth
    periods = []
    for (let index = 0; index < known.length; index++) {
      periods.push(known[index])
      const following = known[index + 1]
      if (!following) break
      for (let cursor = step(known[index]); cursor < following && periods.length < 800; cursor = step(cursor)) {
        periods.push(cursor)
      }
    }
  }
  const all = [...new Set([...periods, ...known])].sort()
  return all.map((period) => ({ period, bucket: byPeriod.get(period) ?? null }))
}

/* ── Tooltips ────────────────────────────────────────────────────────────── */

type TooltipArgs = { active?: boolean; payload?: ReadonlyArray<{ payload?: unknown }> }

type SiteRow = {
  key: string
  name: string
  total: number
  awaiting: number
} & Record<StatusKey, number>

function workplaceTooltip({ active, payload }: TooltipArgs) {
  const row = active ? (payload?.[0]?.payload as SiteRow | undefined) : undefined
  if (!row) return null
  return (
    <ChartTooltipCard
      title={row.name}
      rows={STATUS_KEYS.map((key) => ({
        key,
        label: workforceConfig[key].label,
        value: row[key].toLocaleString(),
        color: tone[key],
      }))}
      note={`${count(row.total, 'employee')}${row.awaiting ? ` · ${row.awaiting} awaiting activation` : ''}`}
    />
  )
}

type ShiftRow = { key: string; name: string; value: number; fill: string }

function shiftTooltip(expected: number) {
  return function ShiftTooltip({ active, payload }: TooltipArgs) {
    const row = active ? (payload?.[0]?.payload as ShiftRow | undefined) : undefined
    if (!row) return null
    return (
      <ChartTooltipCard
        title={row.name}
        rows={[{ key: 'shifts', label: 'Shifts', value: row.value.toLocaleString(), color: row.fill }]}
        note={`of ${count(expected, 'scheduled shift')}`}
      />
    )
  }
}

type HourRow = { key: string; name: string; seconds: number; sessions: number; value: number }

function hoursTooltip({ active, payload }: TooltipArgs) {
  const row = active ? (payload?.[0]?.payload as HourRow | undefined) : undefined
  if (!row) return null
  return (
    <ChartTooltipCard
      title={row.name}
      rows={[
        { key: 'hours', label: 'Completed', value: durationText(row.seconds), color: tone.present },
        { key: 'sessions', label: 'Sessions', value: row.sessions.toLocaleString() },
      ]}
    />
  )
}

/* ── Charts ──────────────────────────────────────────────────────────────── */

function ChartCard({
  label,
  title,
  caption,
  aside,
  wide = false,
  children,
}: {
  label: string
  title: string
  caption?: ReactNode
  aside?: ReactNode
  wide?: boolean
  children: ReactNode
}) {
  return (
    <section className={wide ? 'analytics-card analytics-card-wide' : 'analytics-card'} aria-label={label}>
      <div className="analytics-card-head">
        <div>
          <h3>{title}</h3>
          {caption && <p className="caption">{caption}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Legend({ items, line = false }: { items: { key: string; label: ReactNode; color: string }[]; line?: boolean }) {
  return (
    <div className="analytics-legend" role="list">
      {items.map((item) => (
        <span key={item.key} className="analytics-legend-item" role="listitem">
          <span
            aria-hidden="true"
            className={line ? 'analytics-line-key' : 'analytics-swatch'}
            style={{ backgroundColor: item.color }}
          />
          {item.label}
        </span>
      ))}
    </div>
  )
}

/** `resetKey` resets the table's sort order without collapsing an open disclosure. */
function DataTable({ summary, headers, rows, resetKey }: {
  summary: string
  headers: string[]
  rows: (string | number)[][]
  resetKey?: string
}) {
  return (
    <details className="caption analytics-data">
      <summary className="text-link">{summary}</summary>
      <Grid key={resetKey} headers={headers} rows={rows} />
    </details>
  )
}

function HoursChart({ rows, geometry }: { rows: Omit<HourRow, 'value' | 'key'>[]; geometry: BarGeometry }) {
  const scale = durationScale(Math.max(...rows.map((row) => row.seconds)))
  const data: HourRow[] = rows.map((row, index) => ({ ...row, key: `row-${index}`, value: row.seconds / scale.divisor }))
  return (
    <ChartContainer
      config={hoursConfig}
      className="analytics-chart analytics-bars"
      style={{ height: rowsHeight(data.length, geometry) }}
    >
      <BarChart
        layout="vertical"
        data={data}
        margin={{ top: 20, right: 76, bottom: 0, left: 4 }}
        barSize={geometry.thickness}
        maxBarSize={geometry.thickness}
      >
        <CartesianGrid horizontal={false} stroke={GRID_STROKE} />
        <XAxis
          type="number"
          dataKey="value"
          domain={[0, 'auto']}
          allowDecimals={scale.decimals}
          axisLine={false}
          tickLine={false}
          tick={AXIS_TEXT}
          tickMargin={6}
          height={24}
          tickFormatter={(value: number) => (value === 0 ? '0' : `${Number(value.toFixed(1))} ${scale.unit}`)}
        />
        <YAxis type="category" dataKey="key" hide />
        <ChartTooltip cursor={{ fill: 'var(--muted)', opacity: 0.55 }} content={hoursTooltip} />
        <Bar dataKey="value" name="Completed hours" fill={tone.present} radius={[0, 4, 4, 0]} isAnimationActive={false} />
        <RowLabels
          thickness={geometry.thickness}
          rows={data.map((row) => ({ key: row.key, name: row.name, end: row.value, text: durationText(row.seconds) }))}
        />
      </BarChart>
    </ChartContainer>
  )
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
  const geometry = useBarGeometry()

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

  const statusSlices = STATUS_KEYS.map((key) => ({
    key,
    name: workforceConfig[key].label,
    value: workforce[key],
    fill: tone[key],
  }))
  const drawnSlices = statusSlices.filter((slice) => slice.value > 0)

  const sites: SiteRow[] = workforce.byWorkplace.map((site, index) => ({
    key: `site-${index}`,
    name: site.workplaceName,
    total: site.total,
    active: site.active,
    invited: site.invited,
    deactivated: site.deactivated,
    awaiting: site.awaitingActivation,
  }))

  const shiftRows: ShiftRow[] = [
    { key: 'present', name: 'Present', value: attendance.checkedIn, fill: tone.present },
    { key: 'late', name: 'Late', value: attendance.late, fill: tone.late },
    { key: 'absent', name: 'Absent', value: attendance.absent, fill: tone.absent },
    { key: 'missing', name: 'Missing clock-out', value: attendance.missingClockOuts, fill: tone.missing },
  ]

  const trendSeries = trendPeriods(trends[granularity], granularity, analytics.range).map(({ period, bucket }) => ({
    label: formatTrendLabel(period, granularity),
    attendancePercent: percent(bucket?.attendancePercent),
    punctualityPercent: percent(bucket?.punctualityPercent),
    absentPercent: percent(bucket?.absentPercent),
  }))
  const observed = trendSeries.some((point) =>
    TREND_LINES.some(([key]) => point[key] !== null),
  )

  const workplaceHours = workingHours.byWorkplace
    .map((item) => ({ name: item.workplaceName, seconds: completedSeconds(item), sessions: item.completedSessions }))
    .filter((item): item is Omit<HourRow, 'value' | 'key'> => item.seconds !== null)
    .sort((a, b) => b.seconds - a.seconds)

  const employeeHours = workingHours.byEmployee
    .map((item) => ({
      name: item.employeeCode ? `${item.fullName} (${item.employeeCode})` : item.fullName,
      seconds: completedSeconds(item),
      sessions: item.completedSessions,
    }))
    .filter((item): item is Omit<HourRow, 'value' | 'key'> => item.seconds !== null)
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 15)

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
        <ChartCard
          label="Workforce statuses"
          title="Workforce statuses"
          caption={`${count(workforce.total, 'employee')} by directory status${
            workforce.awaitingActivation > 0
              ? `; ${workforce.awaitingActivation} of the invited ${workforce.awaitingActivation === 1 ? 'is' : 'are'} awaiting activation`
              : ''
          }.`}
        >
          {workforce.total === 0 ? (
            <Empty>No employees match the current filters.</Empty>
          ) : (
            <div className="analytics-donut-row">
              <ChartContainer config={workforceConfig} className="analytics-chart analytics-donut">
                <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        nameKey="name"
                        hideLabel
                        valueFormatter={(value) => count(Number(value ?? 0), 'employee')}
                      />
                    }
                  />
                  <Pie
                    data={drawnSlices}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="62%"
                    outerRadius="92%"
                    paddingAngle={drawnSlices.length > 1 ? 2 : 0}
                    stroke="var(--card)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  >
                    {drawnSlices.map((slice) => (
                      <Cell key={slice.key} fill={slice.fill} />
                    ))}
                    <Label position="center" content={donutCentre(workforce.total)} />
                  </Pie>
                </PieChart>
              </ChartContainer>
              <div className="analytics-legend analytics-legend-stacked" role="list" aria-label="Workforce status counts">
                {statusSlices.map((slice) => (
                  <span key={slice.key} className="analytics-legend-item" role="listitem">
                    <span aria-hidden="true" className="analytics-swatch" style={{ backgroundColor: slice.fill }} />
                    {slice.name}
                    <strong>{slice.value}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </ChartCard>

        <ChartCard
          label="Employees by workplace"
          title="Employees by workplace"
          caption="Employees per primary workplace, by directory status."
        >
          {!sites.length ? (
            <Empty>No workplace assignments match the current filters.</Empty>
          ) : (
            <>
              <ChartContainer
                config={workforceConfig}
                className="analytics-chart analytics-bars"
                style={{ height: rowsHeight(sites.length, geometry) }}
              >
                <BarChart
                  layout="vertical"
                  data={sites}
                  margin={{ top: 20, right: 40, bottom: 0, left: 4 }}
                  barSize={geometry.thickness}
                  maxBarSize={geometry.thickness}
                >
                  <CartesianGrid horizontal={false} stroke={GRID_STROKE} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    domain={[0, 'auto']}
                    axisLine={false}
                    tickLine={false}
                    tick={AXIS_TEXT}
                    tickMargin={6}
                    height={24}
                  />
                  <YAxis type="category" dataKey="key" hide />
                  <ChartTooltip cursor={{ fill: 'var(--muted)', opacity: 0.55 }} content={workplaceTooltip} />
                  {/* One stack radius rounds only the outer end, with no gaps between segments. */}
                  <BarStack radius={[0, 4, 4, 0]}>
                    {STATUS_KEYS.map((key) => (
                      <Bar key={key} dataKey={key} name={workforceConfig[key].label} fill={tone[key]} isAnimationActive={false} />
                    ))}
                  </BarStack>
                  <RowLabels
                    thickness={geometry.thickness}
                    rows={sites.map((site) => ({
                      key: site.key,
                      name: site.name,
                      end: STATUS_KEYS.reduce((sum, key) => sum + site[key], 0),
                      text: String(site.total),
                    }))}
                  />
                </BarChart>
              </ChartContainer>
              <Legend items={statusSlices.map((slice) => ({ key: slice.key, label: slice.name, color: slice.fill }))} />
              <DataTable
                summary="View workplace data"
                headers={['Workplace', 'Active', 'Invited', 'Awaiting activation', 'Deactivated']}
                rows={sites.map((site) => [site.name, site.active, site.invited, site.awaiting, site.deactivated])}
              />
            </>
          )}
        </ChartCard>

        <ChartCard
          label="Attendance by shift"
          title="Attendance by shift"
          caption={
            <>
              {count(attendance.expected, 'scheduled shift')} in this period. Late arrivals also count as present.
              <span className="analytics-employee-counts">
                Employees: {attendance.scheduledEmployees} scheduled · {attendance.presentEmployees} present ·{' '}
                {attendance.absentEmployees} with an absence · {attendance.lateEmployees} with a late arrival ·{' '}
                {attendance.missingClockOutEmployees} with a missing clock-out
              </span>
            </>
          }
        >
          {attendance.expected === 0 ? (
            <Empty>No scheduled shifts in the selected reporting period.</Empty>
          ) : (
            <>
              <ChartContainer
                config={shiftConfig}
                className="analytics-chart analytics-bars"
                style={{ height: rowsHeight(shiftRows.length, geometry) }}
              >
                <BarChart
                  layout="vertical"
                  data={shiftRows}
                  margin={{ top: 20, right: 40, bottom: 0, left: 4 }}
                  barSize={geometry.thickness}
                  maxBarSize={geometry.thickness}
                >
                  <CartesianGrid horizontal={false} stroke={GRID_STROKE} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    domain={[0, 'auto']}
                    axisLine={false}
                    tickLine={false}
                    tick={AXIS_TEXT}
                    tickMargin={6}
                    height={24}
                  />
                  <YAxis type="category" dataKey="key" hide />
                  <ChartTooltip cursor={{ fill: 'var(--muted)', opacity: 0.55 }} content={shiftTooltip(attendance.expected)} />
                  <Bar dataKey="value" name="Shifts" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                    {shiftRows.map((row) => (
                      <Cell key={row.key} fill={row.fill} />
                    ))}
                  </Bar>
                  <RowLabels
                    thickness={geometry.thickness}
                    rows={shiftRows.map((row) => ({ key: row.key, name: row.name, end: row.value, text: String(row.value) }))}
                  />
                </BarChart>
              </ChartContainer>
              <DataTable
                summary="View shift data"
                headers={['Outcome', 'Shifts']}
                rows={shiftRows.map((row) => [row.name, row.value])}
              />
            </>
          )}
        </ChartCard>

        <ChartCard
          label="Working hours by workplace"
          title="Working hours by workplace"
          caption="Completed working time per workplace (gross shift duration)."
        >
          {!workplaceHours.length ? (
            <Empty>No completed working hours recorded by workplace.</Empty>
          ) : (
            <>
              <HoursChart rows={workplaceHours} geometry={geometry} />
              <DataTable
                summary="View workplace hours"
                headers={['Workplace', 'Completed hours', 'Sessions']}
                rows={workplaceHours.map((row) => [row.name, durationText(row.seconds), row.sessions])}
              />
            </>
          )}
        </ChartCard>

        <ChartCard
          wide
          label="Attendance, punctuality and absenteeism trends"
          title="Attendance, punctuality and absenteeism trends"
          caption="Percentages computed by the backend. Gaps mark periods without scheduled shifts."
          aside={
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
          }
        >
          {!observed ? (
            <Empty>No trend data available for the selected period.</Empty>
          ) : (
            <>
              <ChartContainer config={trendConfig} className="analytics-chart analytics-trend">
                <LineChart data={trendSeries} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke={GRID_STROKE} />
                  <XAxis
                    dataKey="label"
                    axisLine={{ stroke: GRID_STROKE }}
                    tickLine={false}
                    tick={AXIS_TEXT}
                    tickMargin={6}
                    minTickGap={16}
                    interval="preserveStartEnd"
                    height={24}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    axisLine={false}
                    tickLine={false}
                    tick={AXIS_TEXT}
                    width={40}
                    tickFormatter={(value: number) => `${value}%`}
                  />
                  <ChartTooltip
                    cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
                    content={
                      <ChartTooltipContent
                        indicator="line"
                        valueFormatter={(value) => (value === null || value === undefined ? '—' : `${value}%`)}
                      />
                    }
                  />
                  {TREND_LINES.map(([key, name, , color]) => (
                    <Line
                      key={key}
                      type="linear"
                      dataKey={key}
                      name={name}
                      stroke={color}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      dot={trendSeries.length <= 45 ? { r: 3, strokeWidth: 1.5, stroke: 'var(--card)', fill: color } : false}
                      activeDot={{ r: 4.5, strokeWidth: 2, stroke: 'var(--card)', fill: color }}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ChartContainer>
              <Legend line items={TREND_LINES.map(([key, , legend, color]) => ({ key, label: legend, color }))} />
              <DataTable
                resetKey={granularity}
                summary="View trend data"
                headers={['Period', 'Attendance %', 'Punctuality %', 'Absenteeism %']}
                rows={trendSeries.map((point) => [
                  point.label,
                  point.attendancePercent === null ? '—' : `${point.attendancePercent}%`,
                  point.punctualityPercent === null ? '—' : `${point.punctualityPercent}%`,
                  point.absentPercent === null ? '—' : `${point.absentPercent}%`,
                ])}
              />
            </>
          )}
        </ChartCard>

        <ChartCard
          wide
          label="Working hours by employee"
          title="Working hours by employee"
          caption="Completed working time per employee, highest first (top 15 in the selected scope)."
        >
          {!employeeHours.length ? (
            <Empty>No completed employee working hours in this reporting period.</Empty>
          ) : (
            <>
              <HoursChart rows={employeeHours} geometry={geometry} />
              <DataTable
                summary="View employee hours"
                headers={['Employee', 'Completed hours', 'Sessions']}
                rows={employeeHours.map((row) => [row.name, durationText(row.seconds), row.sessions])}
              />
            </>
          )}
        </ChartCard>
      </div>
    </>
  )
}
