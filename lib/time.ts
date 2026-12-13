import type { ISODate, ISODateTime, TimeOfDay, Weekday } from '@/lib/domain/types'


const LOCALE = 'en-GB'
const partsCache = new Map<string, Intl.DateTimeFormat>()

function partsFormatter(timezone: string) {
  let formatter = partsCache.get(timezone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(LOCALE, {
      timeZone: timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    partsCache.set(timezone, formatter)
  }
  return formatter
}

type Instant = Date | ISODateTime

function asDate(instant: Instant): Date {
  return typeof instant === 'string' ? new Date(instant) : instant
}

interface ZonedParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

function zonedParts(instant: Instant, timezone: string): ZonedParts {
  const parts: Record<string, number> = {}
  for (const part of partsFormatter(timezone).formatToParts(asDate(instant))) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  return parts as unknown as ZonedParts
}

const pad = (value: number) => String(value).padStart(2, '0')

export function localDate(instant: Instant, timezone: string): ISODate {
  const { year, month, day } = zonedParts(instant, timezone)
  return `${year}-${pad(month)}-${pad(day)}`
}

export function localTime(instant: Instant, timezone: string): TimeOfDay {
  const { hour, minute } = zonedParts(instant, timezone)
  return `${pad(hour)}:${pad(minute)}`
}

/** The UTC instant at which the given local date and time occur in `timezone`. */
export function toInstant(date: ISODate, time: TimeOfDay, timezone: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const guess = Date.UTC(year, month - 1, day, hour, minute)
  const seen = zonedParts(new Date(guess), timezone)
  const seenAsUtc = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute)
  return new Date(guess - (seenAsUtc - guess))
}

export function timeToMinutes(time: TimeOfDay): number {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

export function minutesBetween(from: Instant, to: Instant): number {
  return Math.round((asDate(to).getTime() - asDate(from).getTime()) / 60_000)
}

export function addMinutes(instant: Instant, minutes: number): Date {
  return new Date(asDate(instant).getTime() + minutes * 60_000)
}

/* ── Calendar-date arithmetic (timezone independent) ──────────────────── */

function dateToUtc(date: ISODate): Date {
  return new Date(`${date}T00:00:00Z`)
}

function utcToDate(value: Date): ISODate {
  return value.toISOString().slice(0, 10)
}

export function addDays(date: ISODate, days: number): ISODate {
  const value = dateToUtc(date)
  value.setUTCDate(value.getUTCDate() + days)
  return utcToDate(value)
}

export function weekdayOf(date: ISODate): Weekday {
  return dateToUtc(date).getUTCDay() as Weekday
}

/** Monday-based week start. */
export function startOfWeek(date: ISODate): ISODate {
  return addDays(date, -((weekdayOf(date) + 6) % 7))
}

export function startOfMonth(date: ISODate): ISODate {
  return `${date.slice(0, 7)}-01`
}

/** A reporting period of real calendar dates, in order, spanning at most 366 days. */
export function isValidRange(from: string, to: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return false
  const start = new Date(`${from}T00:00:00Z`)
  const end = new Date(`${to}T00:00:00Z`)
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    start.toISOString().slice(0, 10) !== from ||
    end.toISOString().slice(0, 10) !== to
  ) {
    return false
  }
  const diffDays = (end.getTime() - start.getTime()) / 86_400_000
  return diffDays >= 0 && diffDays <= 366
}

export function eachDate(from: ISODate, to: ISODate): ISODate[] {
  const dates: ISODate[] = []
  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) dates.push(cursor)
  return dates
}

/* ── Formatting ───────────────────────────────────────────────────────── */

export function formatTime(instant: Instant | null | undefined, timezone: string): string {
  return instant ? localTime(instant, timezone) : '—'
}

/** Format a scheduled wall-clock time without converting it to the browser's timezone. */
export function formatScheduleTime(time: TimeOfDay): string {
  const [hour, minute] = time.split(':')
  const hours = Number(hour)
  return `${hours % 12 || 12}:${minute} ${hours < 12 ? 'AM' : 'PM'}`
}

const dateStyles = {
  short: { day: 'numeric', month: 'short' },
  medium: { weekday: 'short', day: 'numeric', month: 'short' },
  long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  numeric: { day: '2-digit', month: 'short', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
} satisfies Record<string, Intl.DateTimeFormatOptions>

export function formatDate(date: ISODate, style: keyof typeof dateStyles = 'medium'): string {
  return new Intl.DateTimeFormat(LOCALE, { ...dateStyles[style], timeZone: 'UTC' }).format(
    dateToUtc(date),
  ).replaceAll(' ', '\u00a0')
}

export function formatDateTime(instant: Instant, timezone: string): string {
  return `${formatDate(localDate(instant, timezone), 'numeric')},\u00a0${localTime(instant, timezone)}`
}

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—'
  const safe = Math.max(0, Math.round(minutes))
  return `${Math.floor(safe / 60)}h ${pad(safe % 60)}m`
}

export function formatDistance(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`
}

const relative = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' })

export function formatRelative(instant: Instant, now: Date): string {
  const minutes = minutesBetween(now, instant)
  const magnitude = Math.abs(minutes)
  if (magnitude < 1) return 'just now'
  if (magnitude < 60) return relative.format(minutes, 'minute')
  if (magnitude < 60 * 24) return relative.format(Math.round(minutes / 60), 'hour')
  return relative.format(Math.round(minutes / (60 * 24)), 'day')
}

/** Whole days from `now` until `instant`, never negative. */
export function daysUntil(instant: Instant, now: Date): number {
  return Math.max(0, Math.ceil((asDate(instant).getTime() - now.getTime()) / 86_400_000))
}

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const
/** Display order starting on Monday. */
export const WEEK_ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0]
