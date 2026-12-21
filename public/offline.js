// Offline fallback behaviour, kept out of offline.html so the page runs under a
// Content-Security-Policy without inline scripts or handlers.
function statusMessage() {
  document.getElementById('problem').textContent = navigator.onLine ? 'This page could not load' : 'You’re offline'
  document.getElementById('explanation').textContent = new URLSearchParams(location.search).has('local-sign-out')
    ? 'Signed out on this device. Server sign-out will finish when Nthawi reconnects.'
    : navigator.onLine ? 'Try again to load the page. No attendance has been confirmed here.' : 'Reconnect to check your shift history or send a pending correction.'
}
statusMessage()
// A network change can arrive before this script loads, or before the
// server is reachable. Retry from the public shell until the app can load
// and use its normal, cross-tab logout lock.
let retryDelay = 1000
let retryTimer
let checking = false
async function resumeSignOut() {
  if (checking || !localStorage.getItem('nthawi.signed-out')) return
  clearTimeout(retryTimer)
  checking = true
  try {
    if (navigator.onLine) {
      const response = await fetch('/sign-in', {
        method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(8000),
      })
      if (response.ok && localStorage.getItem('nthawi.signed-out')) {
        location.replace('/sign-in?local-sign-out=1')
        return
      }
    }
  } catch {
    // The browser can be online before it has a usable connection.
  } finally {
    checking = false
  }
  retryTimer = setTimeout(resumeSignOut, retryDelay)
  retryDelay = Math.min(retryDelay * 2, 60000)
}
addEventListener('online', () => {
  statusMessage()
  void resumeSignOut()
})
addEventListener('pageshow', resumeSignOut)
void resumeSignOut()
addEventListener('offline', statusMessage)
document.getElementById('retry').addEventListener('click', () => location.reload())
document.getElementById('back').addEventListener('click', () => {
  if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) history.back()
  else location.replace('/')
})
