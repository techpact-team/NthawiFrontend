import { getApi, getApiClient } from './client'
import { isUnauthenticatedError } from './errors'
import { LOCAL_SIGN_OUT } from './hooks'

// Only the marker crosses tabs. The browser supplies the HttpOnly cookie.
// Serialise reconnects with sign-in so an old retry cannot clear a new cookie.
let pending: Promise<void> | undefined
export function finishSignOut(): Promise<void> {
  if (pending) return pending
  const flush = async () => {
    const marker = localStorage.getItem(LOCAL_SIGN_OUT)
    if (!marker) return
    try {
      await (await getApi()).signOut()
    } catch (error) {
      if (!isUnauthenticatedError(error)) throw error
    }
    if (localStorage.getItem(LOCAL_SIGN_OUT) === marker) {
      localStorage.removeItem(LOCAL_SIGN_OUT)
      if (new URLSearchParams(location.search).has('local-sign-out')) {
        window.history.replaceState(null, '', location.pathname)
      }
    }
  }
  pending = (navigator.locks ? navigator.locks.request('nthawi.logout', flush) : flush())
    .finally(() => { pending = undefined })
  return pending
}

export function watchPendingSignOut() {
  let timer: ReturnType<typeof setTimeout>
  let delay = 5_000
  let disposed = false
  function retry() {
    clearTimeout(timer)
    if (!navigator.onLine || !localStorage.getItem(LOCAL_SIGN_OUT)) return
    void finishSignOut().catch(() => {
      if (disposed) return
      clearTimeout(timer)
      timer = setTimeout(retry, delay)
      delay = Math.min(delay * 2, 60_000)
    })
  }
  retry()
  window.addEventListener('online', retry)
  window.addEventListener('pageshow', retry)
  return () => {
    disposed = true
    clearTimeout(timer)
    window.removeEventListener('online', retry)
    window.removeEventListener('pageshow', retry)
  }
}

export function watchActivity(onExpired: () => void) {
  let next = 0
  function active(event: Event) {
    if (!event.isTrusted || document.hidden || !navigator.onLine || Date.now() < next ||
        localStorage.getItem(LOCAL_SIGN_OUT)) return
    next = Date.now() + 30 * 60_000
    void getApiClient().request('/auth/renew', 'post', {}).catch(error => {
      if (isUnauthenticatedError(error)) onExpired()
      else next = Date.now() + 60_000
    })
  }
  window.addEventListener('pointerdown', active)
  window.addEventListener('keydown', active)
  return () => {
    window.removeEventListener('pointerdown', active)
    window.removeEventListener('keydown', active)
  }
}
