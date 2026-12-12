// Offline fallback behaviour, kept out of offline.html so the page runs under a
// Content-Security-Policy without inline scripts or handlers.
function statusMessage() {
  document.getElementById('problem').textContent = navigator.onLine ? 'This page could not load' : 'You’re offline'
  document.getElementById('explanation').textContent = new URLSearchParams(location.search).has('local-sign-out')
    ? 'Signed out on this device. Server sign-out could not be confirmed. Reconnect and sign in again.'
    : navigator.onLine ? 'Try again to load the page. No attendance has been confirmed here.' : 'Reconnect to check your shift history or send a pending correction.'
}
statusMessage()
addEventListener('online', statusMessage)
addEventListener('offline', statusMessage)
document.getElementById('retry').addEventListener('click', () => location.reload())
document.getElementById('back').addEventListener('click', () => {
  if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) history.back()
  else location.replace('/')
})
