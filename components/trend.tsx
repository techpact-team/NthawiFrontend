'use client'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { type DayRow, groupBy, summarise } from '@/lib/attendance/logic'
import type { DashboardTrendRow } from '@/lib/domain/types'
import { formatDate } from '@/lib/time'

export default function Trend({
  rows,
  trendRows,
  compact,
}: {
  rows?: DayRow[]
  trendRows?: DashboardTrendRow[]
  compact: boolean
}) {
  if (compact) return null

  const series: { date: string; onTime: number; late: number; absent: number }[] = trendRows
    ? Array.from(groupBy(trendRows, (r) => r.date), ([date, items]) => ({
        date: formatDate(date, 'short'),
        rawDate: date,
        onTime: items.reduce((n, item) => n + item.onTime, 0),
        late: items.reduce((n, item) => n + item.late, 0),
        absent: items.reduce((n, item) => n + item.absent, 0),
      })).sort((a, b) => a.rawDate.localeCompare(b.rawDate))
    : Array.from(groupBy(rows ?? [], (r) => r.date), ([date, day]) => ({
        date: formatDate(date, 'short'),
        ...summarise(day),
      })).reverse()
  if (!series.length) return null
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={series}>
          <CartesianGrid vertical={false} stroke="#e0e0d8" />
          <XAxis dataKey="date" fontSize={11} />
          <YAxis width={28} allowDecimals={false} fontSize={11} />
          <Tooltip />
          <Legend />
          <Bar name="On time" dataKey="onTime" stackId="day" fill="#0f6b47" />
          <Bar name="Late" dataKey="late" stackId="day" fill="#a16207" />
          <Bar name="Absent" dataKey="absent" stackId="day" fill="#b42318" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
