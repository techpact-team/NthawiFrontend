'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { mutate } from 'swr'
import { DATA_SOURCE } from './client'
import { watchActivity, watchPendingSignOut } from './session-lifecycle'

import { isTransientNetworkError, isUnauthenticatedError } from '@/lib/api/errors'
import { clearCache, clearTenantCache, LOCAL_SIGN_OUT, QueryIdentity, SESSION_CHANGE, useSession } from '@/lib/api/hooks'
import type { Session } from '@/lib/domain/types'
import {
  clearOfflineStatus,
  clearPermit,
  noteOfflineStatus,
  offlineReadiness,
  readPermit,
} from '@/public/offline-store.mjs'
import { clearCreationRequests } from '@/lib/api/employee-request'

export type SessionStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'unavailable'

interface SessionContextValue {
  status: SessionStatus
  session: Session | null
  error: unknown
  selectedOrgSlug: string | null
  refresh: () => Promise<Session | null | undefined>
  setAuthenticated: (session: Session) => Promise<void>
  clearAuthenticated: () => Promise<void>
  selectOrganisation: (slug: string | null) => Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

function preferenceKey(userId: string) {
  return `nthawi.selectedOrg:${userId}`
}

function readOrgPreference(userId: string): string | null {
  try {
    return localStorage.getItem(preferenceKey(userId))
  } catch {
    return null
  }
}

function writeOrgPreference(userId: string, slug: string | null) {
  try {
    if (slug) localStorage.setItem(preferenceKey(userId), slug)
    else localStorage.removeItem(preferenceKey(userId))
  } catch {
    /* Storage may be unavailable; in-memory state still works. */
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const query = useSession()
  useEffect(() => {
    const accountChanged = (e: StorageEvent) => {
      if (e.key === SESSION_CHANGE || e.key === LOCAL_SIGN_OUT) location.reload()
    }
    window.addEventListener('storage', accountChanged)
    return () => window.removeEventListener('storage', accountChanged)
  }, [])
  const [orgChoice, setOrgChoice] = useState<{ userId: string; slug: string | null } | null>(null)

  let status: SessionStatus
  if (query.error && !(query.data && isTransientNetworkError(query.error))) {
    status = isUnauthenticatedError(query.error) ? 'unauthenticated' : 'unavailable'
  } else if (query.data === undefined) {
    status = 'loading'
  } else if (query.data === null) {
    status = 'unauthenticated'
  } else {
    status = 'authenticated'
  }

  const session = status === 'authenticated' ? query.data! : null
  useEffect(watchPendingSignOut, [])
  const ordinaryUser = session && !session.platformAdmin ? session.user.id : null
  useEffect(() => {
    if (!ordinaryUser || DATA_SOURCE !== 'api') return
    return watchActivity(() => { void mutate(['session']) })
  }, [ordinaryUser])
  useEffect(() => {
    const permit = readPermit()
    if (permit && (status === 'unauthenticated' || (session && (session.user.id !== permit.userId ||
      !session.memberships.some(m => m.organisationId === permit.organisationId && m.employeeId === permit.employeeId))))) clearPermit()
    // The public offline shell cannot see the account. Record only that this
    // device's account has no employee profile, so the shell explains that
    // offline capture is for employees instead of reporting a missing shift.
    if (!session) return
    if (!session.memberships.some(m => m.employeeId)) noteOfflineStatus('employer')
    else if (offlineReadiness().state === 'employer') clearOfflineStatus()
  }, [status, session])

  const selectedOrgSlug = useMemo(() => {
    if (!session) return null
    const chosen = orgChoice?.userId === session.user.id ? orgChoice.slug : null
    const candidate = chosen ?? readOrgPreference(session.user.id)
    if (candidate && session.memberships.some((m) => m.organisationSlug === candidate)) {
      return candidate
    }
    return session.memberships[0]?.organisationSlug ?? null
  }, [session, orgChoice])

  const setAuthenticated = useCallback(async (nextSession: Session) => {
    clearPermit()
    clearCreationRequests()
    localStorage.removeItem(LOCAL_SIGN_OUT)
    localStorage.setItem(SESSION_CHANGE, crypto.randomUUID())
    await clearCache()
    await mutate(['session'], nextSession, { revalidate: false })
  }, [])

  const clearAuthenticated = useCallback(async () => {
    clearPermit()
    clearCreationRequests()
    localStorage.setItem(SESSION_CHANGE, crypto.randomUUID())
    setOrgChoice(null)
    await clearCache()
    await mutate(['session'], null, { revalidate: false })
  }, [])

  const selectOrganisation = useCallback(
    async (slug: string | null) => {
      if (session) {
        if (slug !== selectedOrgSlug) clearPermit()
        writeOrgPreference(session.user.id, slug)
        setOrgChoice({ userId: session.user.id, slug })
      }
      await clearTenantCache()
    },
    [session, selectedOrgSlug],
  )

  const value = useMemo<SessionContextValue>(
    () => ({
      status,
      session,
      error: query.error,
      selectedOrgSlug,
      refresh: query.mutate,
      setAuthenticated,
      clearAuthenticated,
      selectOrganisation,
    }),
    [
      status,
      session,
      query.error,
      query.mutate,
      selectedOrgSlug,
      setAuthenticated,
      clearAuthenticated,
      selectOrganisation,
    ],
  )

  return <SessionContext.Provider value={value}><QueryIdentity.Provider value={session?.user.id ?? null}>{children}</QueryIdentity.Provider></SessionContext.Provider>
}

export function useAuthSession() {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useAuthSession must be used inside SessionProvider')
  return context
}
