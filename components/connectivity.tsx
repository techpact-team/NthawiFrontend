'use client'
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useAuthSession } from '@/lib/api/session'
export function Connectivity() {
  const auth = useAuthSession()
  const path = usePathname()
  const userId = auth.session?.user.id
  const [offline, setOffline] = useState(false)
  const [updateReady, setUpdateReady] = useState(false)
  const [unresolved, setUnresolved] = useState(false)
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const reloadAfterUpdate = useRef(false)
  useEffect(() => {
    const checkReceipt = () => {
      try {
        const receipts = Object.keys(localStorage).filter((key) => key.startsWith('nthawi.receipt:'))
        setUnresolved(auth.status === 'loading' || auth.status === 'unavailable'
          ? receipts.length > 0
          : Boolean(userId && receipts.some((key) => key.endsWith(`:${userId}`) && localStorage.getItem(key))))
      } catch {
        setUnresolved(false)
      }
    }
    checkReceipt()
    window.addEventListener('nthawi:receipt-change', checkReceipt)
    window.addEventListener('storage', checkReceipt)
    return () => {
      window.removeEventListener('nthawi:receipt-change', checkReceipt)
      window.removeEventListener('storage', checkReceipt)
    }
  }, [auth.status, userId])
  useEffect(() => {
    let active = true
    let registration: ServiceWorkerRegistration | undefined
    let observedWorker: ServiceWorker | undefined
    let onWorkerState: (() => void) | undefined
    const serviceWorker = 'serviceWorker' in navigator ? navigator.serviceWorker : null
    const change = () => setOffline(!navigator.onLine)
    change()
    window.addEventListener('online', change)
    window.addEventListener('offline', change)
    const controllerChanged = () => {
      if (reloadAfterUpdate.current) {
        reloadAfterUpdate.current = false
        window.location.reload()
      }
    }
    const markUpdateReady = () => {
      if (active && serviceWorker?.controller && registration?.waiting) setUpdateReady(true)
    }
    const updateWhenOnline = () => {
      if (navigator.onLine && registration) {
        void registration.update().then(markUpdateReady).catch(() => {})
      }
    }
    const updateWhenVisible = () => {
      if (document.visibilityState === 'visible') updateWhenOnline()
    }
    const updateFound = () => {
      if (observedWorker && onWorkerState) {
        observedWorker.removeEventListener('statechange', onWorkerState)
      }
      observedWorker = registration?.installing ?? undefined
      if (!observedWorker) return
      onWorkerState = () => {
        if (observedWorker?.state === 'installed') markUpdateReady()
      }
      observedWorker.addEventListener('statechange', onWorkerState)
      if (observedWorker.state === 'installed') markUpdateReady()
    }
    if (serviceWorker && process.env.NODE_ENV === 'production') {
      serviceWorker.addEventListener('controllerchange', controllerChanged)
      window.addEventListener('online', updateWhenOnline)
      window.addEventListener('nthawi:check-update', updateWhenOnline)
      document.addEventListener('visibilitychange', updateWhenVisible)
      void serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((result) => {
        if (!active) return
        registration = result
        registrationRef.current = result
        result.addEventListener('updatefound', updateFound)
        markUpdateReady()
        void result.update().then(markUpdateReady).catch(() => {})
      }).catch(() => {})
    }
    return () => {
      active = false
      registration?.removeEventListener('updatefound', updateFound)
      if (observedWorker && onWorkerState) {
        observedWorker.removeEventListener('statechange', onWorkerState)
      }
      serviceWorker?.removeEventListener('controllerchange', controllerChanged)
      registrationRef.current = null
      window.removeEventListener('online', change)
      window.removeEventListener('online', updateWhenOnline)
      window.removeEventListener('nthawi:check-update', updateWhenOnline)
      document.removeEventListener('visibilitychange', updateWhenVisible)
      window.removeEventListener('offline', change)
    }
  }, [])
  function refreshApplication() {
    if (unresolved) return
    const waiting = registrationRef.current?.waiting
    if (waiting && waiting.state !== 'activated') {
      reloadAfterUpdate.current = true
      waiting.postMessage({ type: 'SKIP_WAITING' })
    } else {
      window.location.reload()
    }
  }
  return offline ? (
    <div role="status" className="offline">
      You’re offline. New attendance cannot be verified until you reconnect.
      {path?.startsWith('/employee/') && <>
        {' '}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="text-link" href="/offline-attendance.html">Open offline clock</a>
      </>}
    </div>
  ) : updateReady ? (
    <div role="status" className="notice update-notice" aria-live="polite">
      <div>
        <strong>A new version of Nthawi is ready.</strong>
        <p>Refresh to load the latest workplace and attendance rules. Offline correction drafts stay on this device.</p>
      </div>
      <button type="button" className="btn outline" disabled={unresolved} onClick={refreshApplication}>{unresolved ? 'Resolve pending attendance first' : 'Refresh Nthawi'}</button>
    </div>
  ) : null
}
