import { captureOffline, listBatches, readPermit } from './offline-store.mjs'
const byId = id => document.getElementById(id)
const arrival = byId('arrival'), departure = byId('departure')
let busy = false
function connection() {
  byId('connection').textContent = navigator.onLine
    ? 'A network may be available. Return to Nthawi to verify or synchronize attendance.'
    : 'No internet connection. Save times for employer review.'
}
function error(message) {
  byId('problem').textContent = message || ''
  byId('problem').hidden = !message
}
async function render() {
  connection()
  const p = readPermit()
  byId('prepared').hidden = !p
  if (!p) {
    error('No current shift has been prepared on this device. Reconnect, sign in and prepare your shift. Existing saved times are not deleted.')
    return
  }
  try {
    const batches = await listBatches(p)
    const b = batches.find(row => row.date === p.date)
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: p.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    byId('shift').textContent = `${p.date} · ${fmt.format(p.start)} – ${fmt.format(p.end)} (last prepared schedule)`
    const outside = Date.now() < p.start - 2 * 3_600_000 || Date.now() > p.end + 6 * 3_600_000
    arrival.disabled = busy || outside || Boolean(p.checkInRecorded || b?.checkIn || b?.checkOut || b?.sealed)
    departure.disabled = busy || outside || Boolean(b?.checkOut || b?.sealed) || !(p.checkInRecorded || b?.checkIn)
    byId('saved').textContent = [b?.checkIn && `Arrival ${b.checkIn.time}`, b?.checkOut && `Departure ${b.checkOut.time}`].filter(Boolean).join(' · ') + (b ? ' — saved locally, awaiting review submission.' : '')
  } catch {
    arrival.disabled = departure.disabled = true
    error('Local attendance storage is unavailable. Note your time and ask your employer to review it when connected.')
  }
}
async function capture(action) {
  if (busy) return
  const p = readPermit()
  if (!p) return void render()
  busy = true
  arrival.disabled = departure.disabled = true
  error('')
  try { await captureOffline(p, action, p.date) }
  catch (e) { error(e instanceof Error ? e.message : 'Unable to save the time.') }
  finally { busy = false; await render() }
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
