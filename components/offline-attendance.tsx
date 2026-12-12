'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getApi } from '@/lib/api/client'
import { ApiHttpError, describeError } from '@/lib/api/errors'
import { invalidate, LOCAL_SIGN_OUT } from '@/lib/api/hooks'
import { pendingDraftKey, readDraft } from '@/lib/attendance/drafts'
import type { MyWorkContext } from '@/lib/domain/types'
import { formatDate, formatTime } from '@/lib/time'
import {
  acknowledgeBatch, classifyFailure, clearPermit, correctionBody, discardBatch, listBatches, preparePermit, readPermit,
  readyToSync, recordFailure, scopeKey, sealBatch, type OfflineBatch, type OfflinePermit,
} from '@/public/offline-store.mjs'
import { useShell } from './shell'

const shellAssets = ['/offline-attendance.html', '/offline-attendance.css', '/offline-attendance.mjs', '/offline-store.mjs']

function batchState(b: OfflineBatch): string {
  if (b.rejected) return `not accepted (${b.lastFailure?.code ?? 'rejected'}); not retried automatically`
  if (b.lastFailure?.kind === 'auth') return 'waiting for you to sign in again'
  if (b.lastFailure?.kind === 'transient') return `waiting to retry (attempt ${b.attempts ?? 1} failed)`
  if (b.sealed) return 'sending for employer review'
  return 'saved on this device, awaiting submission'
}

/** This panel never treats an offline time as verified attendance. */
export function OfflineAttendance({ work }: { work: MyWorkContext }) {
  const { session, slug } = useShell()
  const userId = session.user.id
  const organisationId = work.organisation.id
  const employeeId = work.employee.id
  const scope = useMemo(() => ({ userId, organisationId, employeeId }), [userId, organisationId, employeeId])
  const [batches, setBatches] = useState<OfflineBatch[]>([])
  const [permit, setPermit] = useState<OfflinePermit | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const latestScope = useRef(scope)
  useEffect(() => { latestScope.current = scope }, [scope])
  const refresh = useCallback(async () => {
    try {
      const rows = await listBatches(scope)
      if (scopeKey(latestScope.current) !== scopeKey(scope)) return
      setBatches(rows)
      const p = readPermit()
      setPermit(p && scopeKey(p) === scopeKey(scope) ? p : null)
    } catch { setError('Offline storage is unavailable. Reconnect and use the normal attendance or correction form.') }
  }, [scope])

  const submit = useCallback(async (manual: boolean) => {
      const rows = await listBatches(scope)
      if (!rows.some(b => readyToSync(b, Date.now(), manual))) return
      // Do not submit a correction while the receipt of an online attendance
      // attempt is unknown, or while an older local draft is unresolved.
      const receipt = `nthawi.receipt:${organisationId}:${employeeId}:${userId}`
      if (localStorage.getItem(receipt) || readDraft(pendingDraftKey(organisationId, employeeId, userId))) {
        setError('Resolve the earlier attendance attempt or correction draft before synchronizing offline times.')
        return
      }
      const api = await getApi()
      const fresh = await api.getSession()
      if (!fresh || fresh.user.id !== userId || !fresh.memberships.some(m =>
        m.organisationId === organisationId && m.organisationSlug === slug && m.employeeId === employeeId)) {
        setError('Sign in to the original employee account to synchronize these times.')
        return
      }
      let sent = 0
      const problems: string[] = []
      for (const row of rows) {
        if (!readyToSync(row, Date.now(), manual)) continue
        if (localStorage.getItem(LOCAL_SIGN_OUT) || scopeKey(latestScope.current) !== scopeKey(scope)) break
        // Atomically seal the stored payload before the first network attempt.
        // A refresh, timeout or competing tab retries exactly the same UUID/body.
        const batch = await sealBatch(scope, row.id)
        if (!batch) continue
        try {
          await api.createCorrection(slug, correctionBody(batch))
        } catch (e) {
          const failure = e instanceof ApiHttpError ? { status: e.status, code: e.code } : { status: null, code: 'NETWORK_ERROR' }
          const kind = classifyFailure(failure)
          await recordFailure(scope, batch.id, failure)
          if (kind === 'auth') {
            problems.push('Sign in again to the same employee account to send your saved times. They remain on this device.')
            break
          }
          if (kind === 'permanent') {
            problems.push(`${formatDate(batch.date, 'numeric')}: ${describeError(e).description} This saved time was not accepted and will not be retried automatically.`)
            continue
          }
          problems.push('The connection failed before Nthawi confirmed your saved times. They remain on this device and will be retried automatically.')
          break
        }
        await acknowledgeBatch(scope, batch.id)
        sent++
      }
      if (sent) {
        setNotice(`${sent} offline ${sent === 1 ? 'request' : 'requests'} submitted for employer review. No verified attendance has been recorded by offline mode.`)
        await invalidate('my-corrections', 'corrections', 'my-work', 'my-attendance', 'dashboard-summary', 'dashboard-analytics')
      }
      if (problems.length) setError(problems.join(' '))
  }, [scope, slug, userId, organisationId, employeeId])

  const sync = useCallback(async (manual = false) => {
    if (inFlight.current || !navigator.onLine || localStorage.getItem(LOCAL_SIGN_OUT)) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      // One tab synchronizes at a time. Server idempotency (the sealed request
      // UUID) remains the final duplicate protection where Web Locks are absent.
      if (navigator.locks) {
        await navigator.locks.request(`nthawi-offline-sync:${scopeKey(scope)}`, { ifAvailable: true },
          async (lock) => { if (lock) await submit(manual) })
      } else await submit(manual)
    } catch {
      setError('Could not synchronize offline times. Saved times remain on this device; reconnect and retry.')
    } finally {
      inFlight.current = false
      setBusy(false)
      await refresh()
    }
  }, [scope, submit, refresh])

  useEffect(() => {
    const reload = () => { void refresh() }
    const reconnect = () => { void sync() }
    const resume = () => { if (document.visibilityState === 'visible') { reload(); reconnect() } }
    // Let the first authenticated render finish before querying local storage.
    const initial = window.setTimeout(() => { reload(); reconnect() }, 0)
    // Bounded backoff: re-check eligible retries once a minute while open.
    const timer = window.setInterval(reconnect, 60_000)
    window.addEventListener('online', reconnect)
    window.addEventListener('focus', reload)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('nthawi:offline-change', reload)
    window.addEventListener('storage', reload)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
      window.removeEventListener('online', reconnect)
      window.removeEventListener('focus', reload)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('nthawi:offline-change', reload)
      window.removeEventListener('storage', reload)
    }
  }, [refresh, sync])

  async function prepare() {
    if (inFlight.current || !navigator.onLine) return
    if (!window.confirm('Prepare offline attendance on this private device? Anyone with access to this unlocked device could enter unverified times. All offline times require employer review.')) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller || !('caches' in window) ||
          !(await Promise.all(shellAssets.map(path => caches.match(path)))).every(Boolean)) {
        setError('Offline files are not ready yet. Reload Nthawi while connected and try again.')
        return
      }
      const api = await getApi()
      const fresh = await api.getSession()
      if (!fresh || fresh.user.id !== userId || !fresh.memberships.some(m => m.organisationId === organisationId && m.employeeId === employeeId)) {
        clearPermit()
        setError('Sign in to the employee account before preparing offline attendance.')
        return
      }
      const context = await api.getMyWorkContext(slug)
      const now = Date.now()
      const shift = context.openSession ?? context.records?.find(r => !r.checkOut &&
        Date.parse(r.scheduledStartAt ?? '') <= now && Date.parse(r.scheduledEndAt ?? '') >= now) ??
        context.records?.find(r => r.date === context.date && !r.checkOut)
      if (context.employee.id !== employeeId || context.organisation.id !== organisationId || context.employee.status !== 'active' ||
          !shift?.scheduledStartAt || !shift.scheduledEndAt || shift.checkOut || !shift.timezone) {
        setError('No current planned shift is available. Ask your employer to check your assignment.')
        return
      }
      if (localStorage.getItem(LOCAL_SIGN_OUT) || scopeKey(latestScope.current) !== scopeKey(scope)) return
      await listBatches(scope) // verify IndexedDB can be opened before offering offline readiness
      const p = preparePermit({ ...scope, date: shift.date, timezone: shift.timezone,
        start: Date.parse(shift.scheduledStartAt), end: Date.parse(shift.scheduledEndAt), checkInRecorded: Boolean(shift.checkIn) })
      setPermit(p)
      setNotice('This shift is prepared for offline capture. Saved times require employer review.')
    } catch (e) {
      setError(e instanceof ApiHttpError ? describeError(e).description : 'Could not prepare offline attendance. Check storage and your connection, then try again.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return <section className="panel offline-queue" aria-label="Offline attendance">
    <h2>Offline attendance</h2>
    {permit ? <p className="caption">Prepared for {formatDate(permit.date, 'numeric')} · {formatTime(new Date(permit.start), permit.timezone)}–{formatTime(new Date(permit.end), permit.timezone)}. Preparation expires after this shift.</p>
      : <p className="caption">Prepare your current shift while online to save unverified times when the connection is lost.</p>}
    <div className="row offline-actions">
      <button type="button" className="btn outline" disabled={busy} onClick={() => void prepare()}>{permit ? 'Refresh offline preparation' : 'Prepare offline attendance'}</button>
      {permit && <>
        {/* A full document navigation uses the public shell, not an authenticated RSC request. */}
        <a className="btn outline" href="/offline-attendance.html">Open offline clock</a>
        <button type="button" className="btn outline" disabled={busy} onClick={() => { clearPermit(); setPermit(null) }}>Disable offline capture</button>
      </>}
    </div>
    {batches.length > 0 && <>
      <p><strong>{batches.length} saved {batches.length === 1 ? 'shift' : 'shifts'} on this device — not verified attendance</strong></p>
      <ul>{batches.map(b => <li key={b.id}>
        {formatDate(b.date, 'numeric')}: {[b.checkIn && `arrival ${b.checkIn.time}`, b.checkOut && `departure ${b.checkOut.time}`].filter(Boolean).join(' · ')}
        {' — '}<span className="offline-batch-state">{batchState(b)}</span>
        {b.rejected && <button type="button" className="btn outline offline-discard" disabled={busy} onClick={async () => {
          if (!window.confirm('Remove this rejected saved time from this device? It has not been accepted by your employer. Use “Request correction” if you still need this shift reviewed.')) return
          await discardBatch(scope, b.id)
          await refresh()
        }}>Remove from this device</button>}
      </li>)}</ul>
      <p className="caption">Completed drafts synchronize after reconnection. An arrival-only draft waits until the end of its shift unless you submit it early.</p>
      {batches.some(b => !b.rejected) && <button type="button" className="btn outline" disabled={busy} onClick={() => {
        if (batches.some(b => !b.rejected && !b.sealed && !b.checkOut && !readyToSync(b)) &&
          !window.confirm('Send an arrival-only correction now? A later departure may require a separate employer review.')) return
        void sync(true)
      }}>{busy ? 'Synchronizing…' : 'Send saved times for review'}</button>}
    </>}
    {notice && <p role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>
}
