'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  ChartColumn,
  ChevronDown,
  ClipboardList,
  Clock3,
  CreditCard,
  FileClock,
  Headphones,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
  Settings,
  ShieldCheck,
  Smartphone,
  UserRound,
  Users,
} from 'lucide-react'
import { Brand } from './brand'
import { pendingKeysForSignOut } from '@/lib/attendance/drafts'
import { hasOfflineDrafts, purgeOfflineDrafts } from '@/public/offline-store.mjs'
import { LOCAL_SIGN_OUT, useApiAction, useNotifications } from '@/lib/api/hooks'
import { useAuthSession } from '@/lib/api/session'
import { DATA_SOURCE } from '@/lib/api/client'
import {
  employeeNav,
  home,
  ownerOnly,
  platformNav,
  workspaceNav,
  type NavEntry,
  type AppArea,
} from '@/lib/navigation'
import { Copilot } from './copilot'
import { QuickActions } from './quick-actions'
import type { Membership, Session } from '@/lib/domain/types'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { isUnauthenticatedError } from '@/lib/api/errors'
import { Loading, Recovery } from './recovery'

type Context = {
  session: Session
  member?: Membership
  slug: string
  base: string
  owner: boolean
  search: string
}
const ShellContext = createContext<Context | null>(null)

/** Keeps the context value stable across shell UI updates (drawer, alerts). */
function ShellProvider({ children, session, member, slug, base, owner, search }: Context & { children: ReactNode }) {
  const stable = useMemo(() => ({ session, member, slug, base, owner, search }),
    [session, member, slug, base, owner, search])
  return <ShellContext.Provider value={stable}>{children}</ShellContext.Provider>
}

export function useShell() {
  const value = useContext(ShellContext)
  if (!value) throw new Error('Missing application shell')
  return value
}
const icons = {
  dashboard: LayoutDashboard,
  employees: Users,
  workplaces: MapPin,
  schedules: CalendarDays,
  'attendance/live': Activity,
  'attendance/records': ClipboardList,
  'attendance/timesheets': Clock3,
  'attendance/corrections': FileClock,
  reports: ChartColumn,
  notifications: Bell,
  settings: Settings,
  subscription: CreditCard,
  help: HelpCircle,
  organisations: Building2,
  subscriptions: CreditCard,
  administrators: ShieldCheck,
  support: Headphones,
  home: Home,
  'device-setup': Smartphone,
  history: BookOpen,
  schedule: CalendarDays,
  profile: UserRound,
}

export function SignOut() {
  const { run, pending } = useApiAction()
  const auth = useAuthSession()
  const session = auth.session
  if (!session) return null
  return (
    <button
      className="btn outline"
      disabled={pending}
      onClick={async () => {
        const drafts = pendingKeysForSignOut(session)
        const offlineDrafts = await hasOfflineDrafts(session.user.id).catch(() => true)
        if (
          (drafts.length || offlineDrafts) &&
          !window.confirm(
            'There is unsent attendance on this device. Sign out and clear your pending time?',
          )
        )
          return
        const response = navigator.onLine
          ? await run((api) => api.signOut(), { onError: () => {} })
          : null
        const confirmed = response?.ok === true || Boolean(response && isUnauthenticatedError(response.error))
        if (!confirmed) localStorage.setItem(LOCAL_SIGN_OUT, crypto.randomUUID())
        for (const key of drafts) localStorage.removeItem(key)
        await purgeOfflineDrafts(session.user.id).catch(() => {
          window.alert('Could not clear all offline storage. Clear Nthawi site data before sharing this device.')
        })
        localStorage.removeItem(`nthawi.selectedOrg:${session.user.id}`)
        await auth.clearAuthenticated()
        window.location.replace(confirmed ? '/sign-in' : '/sign-in?local-sign-out=1')
      }}
    >
      <LogOut size={16} />
      Sign out
    </button>
  )
}

export function Shell({
  area,
  slug = '',
  children,
}: {
  area: AppArea
  slug?: string
  children: ReactNode
}) {
  const auth = useAuthSession(),
    router = useRouter(),
    path = usePathname(),
    params = useSearchParams()
  const [collapsed, setCollapsed] = useState(false),
    [drawer, setDrawer] = useState(false)

  const workspaceAccessSlug =
    area === 'workspace' &&
    auth.status === 'authenticated' &&
    auth.session?.memberships.some((m) => m.organisationSlug === slug && m.role !== 'employee')
      ? slug
      : null
  const notificationsQuery = useNotifications(workspaceAccessSlug)
  const unreadNotifications = (notificationsQuery.data ?? []).filter((n) => !n.readAt).length

  if (auth.status === 'loading') {
    return (
      <main className="gate">
        <Loading message="Verifying your session…" />
      </main>
    )
  }

  if (auth.status === 'unavailable') {
    return (
      <main className="gate">
        <Recovery error={auth.error} retry={() => void auth.refresh()} />
      </main>
    )
  }

  const session = auth.session
  if (!session) {
    return (
      <main className="gate">
        <Brand />
        <h1>Sign in to continue</h1>
        <Link href="/sign-in" className="btn primary">
          Go to sign in
        </Link>
      </main>
    )
  }

  const initials = session.user.fullName.split(' ').map((n) => n[0]).slice(0, 2).join('')
  const employeeMemberships = session.memberships.filter((m) => m.employeeId)
  const member =
    area === 'employee'
      ? (employeeMemberships.find((m) => m.organisationSlug === auth.selectedOrgSlug) ??
        employeeMemberships[0])
      : session.memberships.find((m) => m.organisationSlug === slug)
  const effectiveSlug = area === 'employee' ? (member?.organisationSlug ?? '') : slug
  const owner = member?.role === 'owner'
  const base =
    area === 'workspace' ? `/workspace/${encodeURIComponent(effectiveSlug)}` : `/${area}`
  const sub = path.slice(base.length + 1)
  const parent = area === 'workspace' && /^(workplaces|employees|schedules)\//.test(sub)
    ? sub.split('/')[0]
    : area === 'employee' ? 'home' : 'dashboard'
  const backTo = area === 'workspace' && sub === 'attendance/corrections' && params.has('request')
    ? 'notifications' : parent
  const search = params.get('q')?.trim() || ''

  if (
    (area === 'workspace' &&
      (!member || member.role === 'employee' || (!owner && ownerOnly.has(sub.split('/')[0])))) ||
    (area === 'platform' && !session.platformAdmin) ||
    (area === 'employee' && !member?.employeeId)
  ) {
    return (
      <main className="gate">
        <Brand />
        <h1>Access is restricted</h1>
        <p>Your account does not have access to this page.</p>
        <Link className="btn primary" href={home(session, auth.selectedOrgSlug)}>
          My workspace
        </Link>
      </main>
    )
  }

  const entries =
    area === 'employee'
      ? employeeNav
      : area === 'platform'
        ? platformNav
        : workspaceNav.filter(([, url]) => owner || !ownerOnly.has(url))
  const title =
    entries.find(([, url]) => sub === url || sub.startsWith(url + '/'))?.[2] ||
    (sub === 'clock' ? 'Time clock' : sub === 'onboarding' ? 'Workspace setup' : 'Corrections')
  const name = member?.organisationName || 'Platform operations'

  function menuLink([, url, label]: NavEntry) {
    const Icon = icons[url]
    return (
      <Link
        key={url}
        aria-label={label}
        title={label}
        href={`${base}/${url}`}
        onClick={() => setDrawer(false)}
        aria-current={title === label ? 'page' : undefined}
      >
        <Icon size={17} />
        <span>{label}</span>
      </Link>
    )
  }

  const groups = new Map<string, NavEntry[]>()
  for (const entry of entries) {
    const group = groups.get(entry[0]) || []
    group.push(entry)
    groups.set(entry[0], group)
  }

  const workspaceMemberships = session.memberships.filter((m) => m.role !== 'employee')
  const orgSwitch = (
    <label className="switcher">
      Workspace
      <select
        aria-label="Switch organisation"
        value={effectiveSlug}
        onChange={async (e) => {
          const nextSlug = e.target.value
          setDrawer(false)
          await auth.selectOrganisation(nextSlug)
          router.push(`/workspace/${encodeURIComponent(nextSlug)}/dashboard`)
        }}
      >
        {workspaceMemberships.map((m) => (
          <option key={m.organisationId} value={m.organisationSlug}>
            {m.organisationName}
          </option>
        ))}
      </select>
    </label>
  )

  const sidebar = (
    <>
      <Brand />
      {area === 'workspace' ? orgSwitch : <strong className="eyebrow">Platform operations</strong>}
      <nav className="side-links" aria-label="Sections">
        {Array.from(groups, ([group, items]) => {
          if (items.length === 1) return menuLink(items[0])
          const Icon = icons[items[0][1]]
          const current = items.some(([, url]) => sub === url || sub.startsWith(url + '/'))
          return (
            <details key={`${group}:${current}`} open={current} className="nav-fold">
              <summary aria-label={group} title={group}>
                <Icon size={17} />
                <span>{group}</span>
                <ChevronDown className="disclosure" size={14} />
              </summary>
              <div className="nav-children">{items.map(menuLink)}</div>
            </details>
          )
        })}
      </nav>
    </>
  )

  return (
    <ShellProvider session={session} member={member} slug={effectiveSlug} base={base} owner={owner} search={search}>
      <div
        className={area === 'employee' ? 'employee-shell' : `shell ${collapsed ? 'collapsed' : ''}`}
      >
        {area !== 'employee' && <aside data-print-hide>{sidebar}</aside>}
        <div className="shell-main">
          <header className="topbar" data-print-hide>
            {area === 'employee' ? (
              <Brand />
            ) : (
              <>
                <button
                  className="desktop-toggle"
                  aria-label="Toggle sidebar"
                  onClick={() => setCollapsed(!collapsed)}
                >
                  <PanelLeftClose size={19} />
                </button>
                <Dialog open={drawer} onOpenChange={setDrawer}>
                  <DialogTrigger className="mobile-toggle" aria-label="Open navigation">
                    <Menu />
                  </DialogTrigger>
                  <DialogContent className="drawer">
                    <DialogTitle>Navigation</DialogTitle>
                    {sidebar}
                  </DialogContent>
                </Dialog>
                <span className="crumb">
                  {area === 'platform' ? 'Platform' : 'Workspace'} / <strong>{title}</strong>
                </span>
              </>
            )}
            {!(area === 'employee' && sub === 'profile') && <div className="row top-actions">
              {area === 'workspace' && (
                <Link
                  href={`${base}/notifications`}
                  className="quick-trigger"
                  aria-label={unreadNotifications > 0 ? `${unreadNotifications} unread notifications` : 'Notifications'}
                  title="Notifications"
                >
                  <Bell size={16} />
                  {unreadNotifications > 0 && <span>{unreadNotifications}</span>}
                </Link>
              )}
              <QuickActions
                key={`${base}:${sub}`}
                area={area}
                base={base}
                entries={entries}
                section={sub}
                owner={owner}
              />
              <details className="profile-menu">
                {/* The accessible name starts with the visible initials (WCAG 2.5.3). */}
                <summary aria-label={`${initials} account menu`}>{initials}</summary>
                <div>
                  <strong>{session.user.fullName}</strong>
                  <small>{session.user.email}</small>
                  {area === 'employee' && employeeMemberships.length > 1 && (
                    <label className="field">
                      Organisation
                      <select
                        aria-label="Switch employee organisation"
                        value={effectiveSlug}
                        onChange={(e) => void auth.selectOrganisation(e.target.value)}
                      >
                        {employeeMemberships.map((m) => (
                          <option key={m.organisationId} value={m.organisationSlug}>
                            {m.organisationName}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {area !== 'employee' && employeeMemberships.length > 0 && (
                    <Link className="text-link" href="/employee/home">
                      Employee clock →
                    </Link>
                  )}
                  {area !== 'employee' && DATA_SOURCE === 'api' && !session.platformAdmin && (
                    <Link className="text-link" href="/workspaces">
                      All organisations →
                    </Link>
                  )}
                  <SignOut />
                </div>
              </details>
            </div>}
          </header>
          <main id="content" className="workspace-content" key={`${session.user.id}:${effectiveSlug}:${base}:${sub}`}>
            {sub !== backTo && !(area === 'employee' && sub === 'clock') && (
              <Link href={`${base}/${backTo}`} className="text-link return-link" data-print-hide>
                <ArrowLeft size={16} aria-hidden /> Back to {backTo}
              </Link>
            )}
            {!(area === 'employee' && sub === 'profile') && <p className="workspace-label">
              <BadgeCheck size={14} />
              {name}
              {DATA_SOURCE === 'sample' && <Link href="/preview">Development preview</Link>}
            </p>}
            {sub !== 'profile' && params.get('q') && (
              <div className="active-search" role="group" aria-label="Applied search">
                Search: <strong>{params.get('q')}</strong>
                <button
                  className="text-link"
                  onClick={() => {
                    const next = new URLSearchParams(params.toString())
                    next.delete('q')
                    router.replace(next.size ? `${path}?${next}` : path, { scroll: false })
                  }}
                >
                  Clear search
                </button>
              </div>
            )}
            {children}
          </main>
        </div>
        {area !== 'platform' && DATA_SOURCE === 'api' && !session.platformAdmin && <Copilot key={session.user.id + ':' + effectiveSlug} organisation={effectiveSlug || undefined} organisationName={member?.organisationName} owner={owner} />}
        {area === 'employee' && (
          <nav className="bottom-nav" aria-label="Employee navigation">
            {entries.map(menuLink)}
          </nav>
        )}
      </div>
    </ShellProvider>
  )
}
