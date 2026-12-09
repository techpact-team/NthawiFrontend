import type { Session } from '@/lib/domain/types'

export const workspaceNav = [
  ['Overview', 'dashboard', 'Dashboard'],
  ['Workforce', 'employees', 'Employees'],
  ['Workforce', 'workplaces', 'Workplaces'],
  ['Workforce', 'schedules', 'Work schedules'],
  ['Time & attendance', 'attendance/live', 'Live attendance'],
  ['Time & attendance', 'attendance/records', 'Attendance records'],
  ['Time & attendance', 'attendance/timesheets', 'Timesheets'],
  ['Time & attendance', 'attendance/corrections', 'Correction requests'],
  ['Time & attendance', 'reports', 'Reports'],
  ['Administration', 'notifications', 'Notifications'],
  ['Administration', 'settings', 'Settings'],
  ['Administration', 'subscription', 'Subscription'],
  ['Administration', 'help', 'Help and support'],
] as const

export const ownerOnly = new Set([
  'workplaces',
  'schedules',
  'settings',
  'subscription',
  'onboarding',
])

export const platformNav = [
  ['Overview', 'dashboard', 'Dashboard'],
  ['Accounts', 'organisations', 'Organisations'],
  ['Accounts', 'subscriptions', 'Subscriptions'],
  ['Operations', 'administrators', 'Administrators'],
  ['Operations', 'support', 'Support desk'],
  ['Operations', 'settings', 'Platform settings'],
] as const

export const employeeNav = [
  ['', 'home', 'Home'],
  ['', 'device-setup', 'Device'],
  ['', 'history', 'History'],
  ['', 'schedule', 'Schedule'],
  ['', 'profile', 'Profile'],
] as const

export type NavEntry = (typeof workspaceNav | typeof platformNav | typeof employeeNav)[number]
export type AppArea = 'workspace' | 'employee' | 'platform'

export function searchDestination(area: AppArea, section: string) {
  if (area === 'platform') {
    return { path: section === 'dashboard' ? 'dashboard' : 'organisations', label: 'organisations' }
  }
  if (area === 'workspace') {
    const register = [
      'dashboard',
      'reports',
      'attendance/live',
      'attendance/records',
      'attendance/timesheets',
    ]
    if (register.includes(section)) return { path: section, label: 'attendance' }
    return { path: 'employees', label: 'employees' }
  }
  return null
}

/** Reject external, protocol-relative, or malformed redirect targets. */
export function safeRedirectTarget(raw: string | null | undefined): string | null {
  if (!raw) return null
  const value = raw.trim()
  if (
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.startsWith('/\\') ||
    /[\x00-\x1f\x7f\\]/.test(value)
  ) {
    return null
  }
  try {
    const parsed = new URL(value, 'http://nthawi.local')
    if (parsed.origin !== 'http://nthawi.local') return null
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return null
  }
}

export function home(session: Session, preferredOrgSlug?: string | null) {
  if (session.platformAdmin) return '/platform/dashboard'
  if (!session.memberships.length) return '/workspaces'
  if (preferredOrgSlug) {
    const preferred = session.memberships.find((m) => m.organisationSlug === preferredOrgSlug)
    if (preferred) {
      return preferred.role === 'employee'
        ? '/employee/home'
        : `/workspace/${encodeURIComponent(preferred.organisationSlug)}/dashboard`
    }
  }
  const workspaceMember = session.memberships.find((m) => m.role !== 'employee')
  if (workspaceMember) {
    return `/workspace/${encodeURIComponent(workspaceMember.organisationSlug)}/dashboard`
  }
  return '/employee/home'
}
