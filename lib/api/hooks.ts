'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { toast } from 'sonner'
import useSWR, { mutate, type SWRConfiguration } from 'swr'

import { getApi } from './client'
import type { AttendanceFilterRange, DateRange, NthawiApi } from './contract'
import { clearIssuedPins } from './ephemeral-pins'
import { ApiHttpError, describeError, isTransientNetworkError, isUnauthenticatedError } from './errors'

type Key = readonly [resource: string, ...scope: unknown[]] | null
export const QueryIdentity = createContext<string | null>(null)
export const SESSION_CHANGE = 'nthawi.session-change'
export const LOCAL_SIGN_OUT = 'nthawi.signed-out'

const TENANT_RESOURCES = new Set([
  'organisation',
  'onboarding',
  'audit-logs',
  'employees',
  'employee',
  'employee-invitation',
  'workplaces',
  'workplace',
  'schedules',
  'attendance',
  'attendance-live',
  'attendance-records',
  'timesheets',
  'attempts',
  'dashboard-summary',
  'dashboard-analytics',
  'reports',
  'corrections',
  'notifications',
  'subscription',
  'payments',
  'my-work',
  'my-attendance',
  'my-corrections',
  'my-credentials',
  'device-status',
  'credential-directory',
  'security-indicators',
])

export function useApiQuery<T>(
  key: Key,
  load: (api: NthawiApi) => Promise<T>,
  config?: SWRConfiguration<T>,
) {
  const identity = useContext(QueryIdentity)
  const scopedKey = key && identity && key[0] !== 'session' ? [...key, identity] : key
  return useSWR<T>(scopedKey, async () => load(await getApi()), {
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
    onError(error) {
      if (key?.[0] !== 'session' && isUnauthenticatedError(error)) {
        void mutate(['session'])
      } else if (identity && isTransientNetworkError(error)) {
        toast('Could not refresh records', { id: 'refresh-failed', description: describeError(error).description })
      }
    },
    errorRetryCount: 1,
    onErrorRetry(error, _key, _config, revalidate, { retryCount }) {
      if (retryCount >= 1) return
      if (!(error instanceof ApiHttpError) || error.status !== 500) return
      setTimeout(() => {
        void revalidate({ retryCount })
      }, 350)
    },
    ...config,
  })
}

/** Refetch every cached query for the named resources. */
export function invalidate(...resources: string[]) {
  return mutate((key) => Array.isArray(key) && resources.includes(key[0]))
}

/** Drop every cached response. Called on sign-out so no tenant data lingers in memory. */
export function clearCache() {
  clearIssuedPins()
  return mutate(() => true, undefined, { revalidate: false })
}

/** Drop tenant-scoped queries when switching organisations. */
export function clearTenantCache() {
  clearIssuedPins()
  return mutate(
    (key) => Array.isArray(key) && typeof key[0] === 'string' && TENANT_RESOURCES.has(key[0]),
    undefined,
    { revalidate: false },
  )
}

interface ActionOptions {
  success?: string
  invalidate?: string[]
  /** Handle the failure yourself (e.g. inline form error) instead of a toast. */
  onError?: (error: unknown) => void
}

/** Runs a write through the API with consistent pending, success and failure handling. */
export function useApiAction() {
  const [pending, setPending] = useState(false)

  const run = useCallback(
    async <T>(
      action: (api: NthawiApi) => Promise<T>,
      options: ActionOptions = {},
    ): Promise<{ ok: true; data: T } | { ok: false; error: unknown }> => {
      setPending(true)
      try {
        const data = await action(await getApi())
        if (options.invalidate?.length) await invalidate(...options.invalidate)
        if (options.success) toast.success(options.success)
        return { ok: true, data }
      } catch (error) {
        if (options.onError) options.onError(error)
        else {
          const { title, description } = describeError(error)
          toast.error(title, { description })
        }
        return { ok: false, error }
      } finally {
        setPending(false)
      }
    },
    [],
  )

  return { run, pending }
}

/* ── Session ──────────────────────────────────────────────────────────── */

export const useSession = () => useApiQuery(['session'], (api) =>
  localStorage.getItem(LOCAL_SIGN_OUT) ? Promise.resolve(null) : api.getSession())
export const useOrganisations = (enabled = true) =>
  useApiQuery(enabled ? ['organisations'] : null, (api) => api.listOrganisations())
export const usePlans = (enabled = true) => useApiQuery(enabled ? ['plans'] : null, (api) => api.listPlans())

/* ── Organisation workspace ───────────────────────────────────────────── */

const scoped = (resource: string, slug: string | null, ...rest: unknown[]): Key =>
  slug ? [resource, slug, ...rest] : null

export const useOrganisation = (slug: string | null) =>
  useApiQuery(scoped('organisation', slug), (api) => api.getOrganisation(slug!))

export const useOnboarding = (slug: string | null) =>
  useApiQuery(scoped('onboarding', slug), (api) => api.getOnboarding(slug!))

export const useAuditLogs = (slug: string | null, enabled = true) =>
  useApiQuery(enabled ? scoped('audit-logs', slug) : null, (api) => api.listAuditLogs(slug!))

export const useEmployees = (slug: string | null) =>
  useApiQuery(scoped('employees', slug), (api) => api.listEmployees(slug!))

export const useWorkplaces = (slug: string | null) =>
  useApiQuery(scoped('workplaces', slug), (api) => api.listWorkplaces(slug!))

export const useSchedules = (slug: string | null) =>
  useApiQuery(scoped('schedules', slug), (api) => api.listSchedules(slug!))

export const useAttendance = (
  slug: string | null,
  range: AttendanceFilterRange | null,
  live = false,
) =>
  useApiQuery(
    range ? scoped('attendance', slug, range.from, range.to, range.workplaceId ?? '', range.employeeId ?? '') : null,
    (api) => api.listAttendance(slug!, range!),
    live ? { refreshInterval: 60_000, revalidateOnFocus: true } : undefined,
  )

export const useLiveAttendance = (
  slug: string | null,
  range: AttendanceFilterRange | null,
) =>
  useApiQuery(
    range
      ? scoped(
          'attendance-live',
          slug,
          range.from,
          range.to,
          range.workplaceId ?? '',
          range.employeeId ?? '',
        )
      : null,
    (api) => api.listLiveAttendance(slug!, range!),
    { refreshInterval: 60_000, revalidateOnFocus: true },
  )

export const useAttendanceRecords = (
  slug: string | null,
  range: AttendanceFilterRange | null,
) =>
  useApiQuery(
    range
      ? scoped(
          'attendance-records',
          slug,
          range.from,
          range.to,
          range.workplaceId ?? '',
          range.employeeId ?? '',
        )
      : null,
    (api) => api.listAttendanceRecords(slug!, range!),
  )

export const useTimesheets = (
  slug: string | null,
  range: AttendanceFilterRange | null,
) =>
  useApiQuery(
    range
      ? scoped(
          'timesheets',
          slug,
          range.from,
          range.to,
          range.workplaceId ?? '',
          range.employeeId ?? '',
        )
      : null,
    (api) => api.listTimesheets(slug!, range!),
  )

export const useAttendanceAttempts = (
  slug: string | null,
  range: AttendanceFilterRange | null,
) =>
  useApiQuery(
    range
      ? scoped('attempts', slug, range.from, range.to, range.workplaceId ?? '', range.employeeId ?? '')
      : null,
    (api) => api.listAttendanceAttempts(slug!, range!),
  )

export const useEmployeeInvitationStatus = (slug: string | null, employeeId: string | null, enabled = true) =>
  useApiQuery(
    enabled && slug && employeeId ? scoped('employee-invitation', slug, employeeId) : null,
    (api) => api.getEmployeeInvitationStatus(slug!, employeeId!),
  )

export const useDashboardSummary = (
  slug: string | null,
  range: AttendanceFilterRange | null,
  live = false,
) =>
  useApiQuery(
    range
      ? scoped(
          'dashboard-summary',
          slug,
          range.from,
          range.to,
          range.workplaceId ?? '',
          range.employeeId ?? '',
        )
      : null,
    (api) => api.getDashboardSummary(slug!, range!),
    live ? { refreshInterval: 60_000, revalidateOnFocus: true } : undefined,
  )

export const useDashboardAnalytics = (
  slug: string | null,
  range: AttendanceFilterRange | null,
  live = false,
) =>
  useApiQuery(
    range
      ? scoped(
          'dashboard-analytics',
          slug,
          range.from,
          range.to,
          range.workplaceId ?? '',
          range.employeeId ?? '',
        )
      : null,
    (api) => api.getDashboardAnalytics(slug!, range!),
    live ? { refreshInterval: 60_000, revalidateOnFocus: true } : undefined,
  )

export const useReportTrends = (
  slug: string | null,
  kind: 'attendance' | 'punctuality' | 'working-hours',
  range: AttendanceFilterRange | null,
) =>
  useApiQuery(
    range
      ? scoped(
          'reports',
          slug,
          kind,
          range.from,
          range.to,
          range.workplaceId ?? '',
          range.employeeId ?? '',
        )
      : null,
    (api) => api.getReportTrends(slug!, kind, range!),
  )

export const useCorrections = (slug: string | null) =>
  useApiQuery(scoped('corrections', slug), (api) => api.listCorrections(slug!))

export const useNotifications = (slug: string | null) =>
  useApiQuery(scoped('notifications', slug), (api) => api.listNotifications(slug!), { refreshInterval: 45_000 })

export const useSubscription = (slug: string | null) =>
  useApiQuery(scoped('subscription', slug), (api) => api.getSubscription(slug!))

export const usePayments = (slug: string | null) =>
  useApiQuery(scoped('payments', slug), (api) => api.listPayments(slug!))

/* ── Employee self-service ────────────────────────────────────────────── */

export const useMyWorkContext = (slug: string | null, refreshInterval = 0) =>
  useApiQuery(scoped('my-work', slug), (api) => api.getMyWorkContext(slug!), { refreshInterval })

export const useMyAttendance = (slug: string | null, range: DateRange | null) =>
  useApiQuery(
    range ? scoped('my-attendance', slug, range.from, range.to) : null,
    (api) => api.listMyAttendance(slug!, range!),
  )

export const useMyCorrections = (slug: string | null) =>
  useApiQuery(scoped('my-corrections', slug), (api) => api.listMyCorrections(slug!))

/* ── Platform administration ──────────────────────────────────────────── */

export const useTenants = () => useApiQuery(['tenants'], (api) => api.listTenants())
export const useAllPayments = () => useApiQuery(['all-payments'], (api) => api.listAllPayments())
export const useSupportTickets = (enabled = true) =>
  useApiQuery(enabled ? ['tickets'] : null, (api) => api.listSupportTickets())
export const useSupportAccess = (enabled = true) =>
  useApiQuery(enabled ? ['support-access'] : null, (api) => api.listSupportAccess())
export const usePlatformHealth = () =>
  useApiQuery(['platform-health'], (api) => api.getPlatformHealth())
export const usePlatformAdmins = (enabled = true) =>
  useApiQuery(enabled ? ['platform-admins'] : null, (api) => api.listPlatformAdmins())
export const usePlatformAdminInvitations = (enabled = true) =>
  useApiQuery(enabled ? ['platform-admin-invitations'] : null, (api) => api.listPlatformAdminInvitations())
export const usePlatformAuditLogs = (enabled = true) =>
  useApiQuery(enabled ? ['platform-audit-logs'] : null, (api) => api.listPlatformAuditLogs())
export const usePlatformMailStatus = (enabled = true) =>
  useApiQuery(enabled ? ['platform-mail-status'] : null, (api) => api.getPlatformMailStatus())

/* ── Clock ────────────────────────────────────────────────────────────── */

/**
 * The current time, refreshed every minute. `null` until mounted so server
 * and client markup always agree.
 */
export function useNow(intervalMs = 60_000): Date | null {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    const initial = window.setTimeout(() => setNow(new Date()), 0)
    const timer = window.setInterval(() => setNow(new Date()), intervalMs)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
    }
  }, [intervalMs])
  return now
}
