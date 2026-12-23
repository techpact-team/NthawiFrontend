import { captureOffline, listBatches, offlineReadiness, savedTimes, syncStatus } from './offline-store.mjs'
const byId = id => document.getElementById(id)
const arrival = byId('arrival'), departure = byId('departure')
const HOUR = 3_600_000
const KEPT = 'Existing saved times are not deleted.'
// Guidance for each reason capture is unavailable. The shell never sees the
// account: these come from non-identifying reason codes the app recorded.
const GUIDANCE = {
  signed_out: 'You are signed out on this device. Reconnect, sign in to your employee account and prepare your shift before using offline attendance.',
  employer: 'Offline attendance is only for employees using their own prepared device. Employer tools, such as dashboards and attendance reviews, need an internet connection. Reconnect to continue.',
  not_prepared: `No current shift has been prepared on this device. Reconnect, sign in and choose “Prepare offline attendance” on your Home page. ${KEPT}`,
  no_shift: `No current shift has been prepared on this device: no planned shift was available when Nthawi last checked. Ask your employer to check your schedule. ${KEPT}`,
  failed: `No current shift has been prepared on this device: the last preparation did not finish. Reconnect and choose “Prepare offline attendance” again. ${KEPT}`,
  disabled: `Offline capture is turned off on this device. Reconnect and choose “Prepare offline attendance” to turn it on. ${KEPT}`,
  unavailable: 'Local storage is unavailable on this device, so offline attendance cannot be used. Note your time and ask your employer to review it when connected.',
}
let busy = false
let guidanceShown = false
function connection() {
  byId('connection').textContent = navigator.onLine
    ? 'A network may be available. Return to Nthawi to verify or synchronize attendance.'
    : 'No internet connection. Save times for employer review.'
}
function error(message) {
  byId('problem').textContent = message || ''
  byId('problem').hidden = !message
  guidanceShown = false
}
function guidance(message) {
  error(message)
  guidanceShown = true
}
function readiness(text, tone) {
  byId('readiness').textContent = text
  byId('readiness').dataset.tone = tone
}
async function render() {
  connection()
  const state = offlineReadiness()
  const p = state.state === 'ready' ? state.permit : null
  byId('prepared').hidden = !p
  byId('return').textContent = state.state === 'employer' ? 'Return to Nthawi' : 'Return to Nthawi and synchronize'
  if (!p) {
    byId('saved').textContent = ''
    readiness('Not ready for offline capture', state.state === 'expired' || state.state === 'failed' ? 'warn' : 'off')
    guidance(state.state === 'expired'
      ? `Your offline preparation for ${state.date} has expired. Reconnect, sign in and prepare your current shift. ${KEPT}`
      : GUIDANCE[state.state] ?? GUIDANCE.not_prepared)
    return
  }
  // A shift prepared in another tab replaces the guidance, never a capture error.
  if (guidanceShown) error('')
  try {
    const batches = await listBatches(p)
    const b = batches.find(row => row.date === p.date)
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: p.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    byId('shift').textContent = `${p.date} · ${fmt.format(p.start)} – ${fmt.format(p.end)} (last prepared schedule)`
    const now = Date.now()
    const early = now < p.start - 2 * HOUR
    const outside = early || now > p.end + 6 * HOUR
    readiness(early ? `Prepared · saving opens at ${fmt.format(p.start - 2 * HOUR)}` : 'Ready: shift prepared on this device', early ? 'off' : 'ready')
    byId('window').hidden = !early
    byId('window').textContent = early ? 'Saving opens two hours before the shift starts.' : ''
    arrival.disabled = busy || outside || Boolean(p.checkInRecorded || b?.checkIn || b?.checkOut || b?.sealed)
    departure.disabled = busy || outside || Boolean(b?.checkOut || b?.sealed) || !(p.checkInRecorded || b?.checkIn)
    const saved = byId('saved')
    saved.replaceChildren()
    if (b) {
      const times = document.createElement('strong')
      times.textContent = savedTimes(b)
      saved.append(times, syncStatus(b))
      if (!b.sealed && !b.checkOut && now < b.end) {
        const hint = document.createElement('small')
        hint.textContent = 'When online, Nthawi sends your time for review after departure or shift end. You can send it earlier from Home.'
        saved.append(hint)
      }
    }
  } catch {
    byId('saved').textContent = ''
    arrival.disabled = departure.disabled = true
    readiness('Not ready for offline capture', 'warn')
    error('Local attendance storage is unavailable. Note your time and ask your employer to review it when connected.')
  }
}
async function capture(action) {
  if (busy) return
  const state = offlineReadiness()
  if (state.state !== 'ready') return void render()
  const p = state.permit
  busy = true
  arrival.disabled = departure.disabled = true
  error('')
  try { await captureOffline(p, action, p.date) }
  catch (e) { error(e instanceof Error ? e.message : 'Unable to save the time.') }
  finally { busy = false; await render() }
  if (!byId('problem').hidden) return
  byId('saved').scrollIntoView({ block: 'nearest' })
}
arrival.addEventListener('click', () => void capture('check_in'))
departure.addEventListener('click', () => void capture('check_out'))
addEventListener('online', () => {
  connection()
  // Keep the local draft if a reconnect signal does not reach the server.
  void fetch('/api/v1/health/ready', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    .then(response => { if (response.ok && !busy) location.replace('/employee/home') })
    .catch(() => {})
})
addEventListener('offline', connection)
addEventListener('storage', () => void render())
addEventListener('pageshow', () => void render())
void render()
