/* Shared between the public offline shell and the authenticated employee app.
 * Nothing in this store is an authentication credential or verified attendance.
 */
const DB = 'nthawi-offline-v1'
const STORE = 'review-batches'
const PERMIT = 'nthawi.offline-permit.v1'
// The scope whose employee agreed to keep offline preparation current on this device.
const CONSENT = 'nthawi.offline-consent.v1'
// Why the last preparation produced no permit. A reason code and a time only.
const STATUS = 'nthawi.offline-status.v1'
const STATUS_REASONS = ['employer', 'no_shift', 'failed', 'disabled']
const SIGNED_OUT = 'nthawi.signed-out'
const HOUR = 3_600_000
const dayPattern = /^\d{4}-\d{2}-\d{2}$/
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function scopeKey(scope) {
  return JSON.stringify([scope.userId, scope.organisationId, scope.employeeId])
}

function validScope(scope) {
  return Boolean(scope && [scope.userId, scope.organisationId, scope.employeeId].every(v =>
    typeof v === 'string' && v.length > 0 && v.length <= 128))
}

function validPermit(p, now) {
  if (!p || !validScope(p) || !dayPattern.test(p.date) ||
      !Number.isFinite(p.preparedAt) || !Number.isFinite(p.expiresAt) ||
      !Number.isFinite(p.start) || !Number.isFinite(p.end) ||
      p.end <= p.start || p.end - p.start > 26 * HOUR ||
      p.preparedAt > now + 60_000 || p.expiresAt < now ||
      p.expiresAt > Math.min(p.preparedAt + 36 * HOUR, p.end + 6 * HOUR) ||
      typeof p.checkInRecorded !== 'boolean' || typeof p.timezone !== 'string') return false
  try { new Intl.DateTimeFormat('en-GB', { timeZone: p.timezone }).format(now) } catch { return false }
  return true
}

export function preparePermit(input, storage = localStorage, now = Date.now()) {
  // Whitelist every field. In particular, never retain the work context,
  // employee name/email, workplace coordinates, credentials or a session.
  const p = {
    userId: input.userId, organisationId: input.organisationId, employeeId: input.employeeId,
    date: input.date, timezone: input.timezone, start: input.start, end: input.end,
    checkInRecorded: input.checkInRecorded,
    preparedAt: now, expiresAt: Math.min(now + 36 * HOUR, input.end + 6 * HOUR),
  }
  if (storage.getItem(SIGNED_OUT) || !validPermit(p, now)) throw Error('This shift cannot be prepared for offline attendance.')
  storage.setItem(PERMIT, JSON.stringify(p))
  return p
}

export function readPermit(storage = localStorage, now = Date.now()) {
  try {
    if (storage.getItem(SIGNED_OUT)) return null
    const p = JSON.parse(storage.getItem(PERMIT) || 'null')
    return validPermit(p, now) ? p : null
  } catch { return null }
}

/** Removes the permit, the consent to keep it current, and any recorded reason. */
export function clearPermit(storage = localStorage) {
  try {
    storage.removeItem(PERMIT)
    storage.removeItem(CONSENT)
    storage.removeItem(STATUS)
  } catch { /* storage disabled */ }
}

export function grantOfflineConsent(scope, storage = localStorage) {
  if (!validScope(scope)) return
  try { storage.setItem(CONSENT, scopeKey(scope)) } catch { /* storage disabled */ }
}

export function hasOfflineConsent(scope, storage = localStorage) {
  try { return validScope(scope) && !storage.getItem(SIGNED_OUT) && storage.getItem(CONSENT) === scopeKey(scope) }
  catch { return false }
}

export function noteOfflineStatus(reason, storage = localStorage, now = Date.now()) {
  if (!STATUS_REASONS.includes(reason)) throw Error('Unknown offline status.')
  try { storage.setItem(STATUS, JSON.stringify({ reason, at: now })) } catch { /* storage disabled */ }
}

export function clearOfflineStatus(storage = localStorage) {
  try { storage.removeItem(STATUS) } catch { /* storage disabled */ }
}

function readStatus(storage) {
  try {
    const s = JSON.parse(storage.getItem(STATUS) || 'null')
    return s && STATUS_REASONS.includes(s.reason) && Number.isFinite(s.at) ? s : null
  } catch { return null }
}

/**
 * Why offline capture is or is not available on this device, for guidance
 * only. It never grants capture: captureOffline still requires a valid permit.
 * @returns {{ state: 'ready', permit: object } | { state: 'expired', date: string } |
 *   { state: 'signed_out' | 'employer' | 'no_shift' | 'failed' | 'disabled' | 'not_prepared' | 'unavailable' }}
 */
export function offlineReadiness(storage = localStorage, now = Date.now()) {
  try {
    if (storage.getItem(SIGNED_OUT)) return { state: 'signed_out' }
    const permit = readPermit(storage, now)
    if (permit) return { state: 'ready', permit }
    const status = readStatus(storage)
    if (status?.reason === 'employer') return { state: 'employer' }
    let raw = null
    try { raw = JSON.parse(storage.getItem(PERMIT) || 'null') } catch { raw = null }
    if (raw && validScope(raw) && dayPattern.test(raw.date) && Number.isFinite(raw.expiresAt) && raw.expiresAt < now)
      return { state: 'expired', date: raw.date }
    return { state: status?.reason ?? 'not_prepared' }
  } catch { return { state: 'unavailable' } }
}

function clock(instant, timezone) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(instant)
  return `${parts.find(p => p.type === 'hour').value}:${parts.find(p => p.type === 'minute').value}`
}

/** Pure state transition, used in the real IndexedDB transaction and unit tests. */
export function appendCapture(p, prior, action, now, id) {
  if (!validPermit(p, now) || now < p.start - 2 * HOUR || now > p.end + 6 * HOUR)
    throw Error('No prepared shift is available at this time. Reconnect and request a correction.')
  if (action !== 'check_in' && action !== 'check_out') throw Error('Invalid attendance action.')
  if (!uuidPattern.test(id)) throw Error('A secure request identifier is required.')
  if (prior && (prior.scope !== scopeKey(p) || prior.date !== p.date)) throw Error('The offline shift has changed.')
  if (prior?.sealed) throw Error('An earlier request for this shift is awaiting synchronization. Reconnect to review it.')
  const batch = prior ? { ...prior } : {
    id, scope: scopeKey(p), userId: p.userId, date: p.date, end: p.end,
    checkInRecorded: p.checkInRecorded, createdAt: now, sealed: false,
  }
  if (action === 'check_in' && (p.checkInRecorded || batch.checkInRecorded || batch.checkIn || batch.checkOut))
    throw Error('An arrival is already recorded for this prepared shift.')
  if (action === 'check_out' && batch.checkOut) throw Error('A departure is already saved for this shift.')
  if (action === 'check_out' && !batch.checkIn && !batch.checkInRecorded && !p.checkInRecorded)
    throw Error('Record an arrival first, or reconnect to confirm your earlier check-in.')
  if (batch.checkIn && now < Date.parse(batch.checkIn.at)) throw Error('The device clock changed. Reconnect to request a correction.')
  // Online verification may have happened since the shift was first prepared.
  // Keep the local arrival if present; otherwise remember only the Boolean.
  batch.checkInRecorded = batch.checkInRecorded || p.checkInRecorded
  const event = { at: new Date(now).toISOString(), time: clock(now, p.timezone) }
  if (action === 'check_in') batch.checkIn = event
  else batch.checkOut = event
  return batch
}

export function readyToSync(batch, now = Date.now(), manual = false) {
  // A permanently rejected request is never retried automatically or manually;
  // the employee must resolve it through the correction workflow.
  if (batch.rejected) return false
  // Automatic retries respect bounded backoff. A manual request may retry early.
  if (!manual && Number.isFinite(batch.nextAttemptAt) && now < batch.nextAttemptAt) return false
  // A mid-shift arrival alone remains editable until departure or shift end.
  // Once sealed, every retry uses exactly the same body and request UUID.
  return Boolean(manual ? (batch.sealed || batch.checkOut || batch.checkIn) :
    (batch.sealed || batch.checkOut || (batch.checkIn && now >= batch.end)))
}

// The public clock and the signed-in queue must describe the same saved times,
// including after a restart or a failed sync. Never use the time of reconnection.
export function savedTimes(batch) {
  return [
    batch.checkIn && `Arrival at ${batch.checkIn.time}`,
    batch.checkOut && `Departure at ${batch.checkOut.time}`,
  ].filter(Boolean).join(' · ')
}

export function syncStatus(batch) {
  if (batch.rejected) return `Time not accepted (${batch.lastFailure?.code ?? 'rejected'}). It won’t retry automatically.`
  if (batch.lastFailure?.kind === 'auth') return 'Saved on this device · Sign in again to sync'
  if (batch.lastFailure?.kind === 'transient') return `Saved on this device · waiting to retry (attempt ${batch.attempts ?? 1} failed)`
  if (batch.sealed) return 'Saved on this device · Awaiting sync confirmation'
  return 'Saved on this device · Waiting to sync'
}

const PERMANENT_CODES = new Set(['INVALID_INPUT', 'FORBIDDEN', 'NOT_FOUND', 'NO_SHIFT_FOR_CORRECTION',
  'CORRECTION_ALREADY_PENDING', 'CORRECTION_REQUEST_CONFLICT', 'INACTIVE_EMPLOYEE', 'TOO_LARGE', 'CONFLICT'])
const AUTH_CODES = new Set(['UNAUTHENTICATED', 'SESSION_EXPIRED', 'RECENT_LOGIN_REQUIRED'])

/**
 * Classify a failed submission. Anything not positively identified as a
 * permanent business rejection stays retryable, so a draft is never dropped
 * because of an ambiguous or unknown failure.
 * @param {{ status?: number | null, code?: string }} failure
 * @returns {'auth' | 'permanent' | 'transient'}
 */
export function classifyFailure(failure) {
  const code = failure?.code ?? ''
  const status = failure?.status ?? null
  if (status === 401 || AUTH_CODES.has(code)) return 'auth'
  if (PERMANENT_CODES.has(code)) return 'permanent'
  if (status !== null && status >= 400 && status < 500 && status !== 408 && status !== 429 && code !== 'CONCURRENT_UPDATE') return 'permanent'
  return 'transient'
}

const RETRY_BASE = 30_000
const RETRY_MAX = 30 * 60_000

/** Pure transition recording one failed attempt. Never removes captured times. */
export function withFailure(batch, failure, now = Date.now()) {
  const kind = classifyFailure(failure)
  const attempts = (Number.isFinite(batch.attempts) ? batch.attempts : 0) + (kind === 'auth' ? 0 : 1)
  return {
    ...batch,
    attempts,
    rejected: kind === 'permanent',
    nextAttemptAt: kind === 'transient' ? now + Math.min(RETRY_MAX, RETRY_BASE * 2 ** Math.min(attempts - 1, 10)) : undefined,
    lastFailure: { kind, code: String(failure?.code ?? 'UNKNOWN').slice(0, 64), at: now },
  }
}

export function correctionBody(batch) {
  const events = [batch.checkIn && `arrival ${batch.checkIn.at}`, batch.checkOut && `departure ${batch.checkOut.at}`].filter(Boolean)
  return {
    date: batch.date, type: 'connection_failed',
    reason: `Offline attendance captured at ${events.join('; ')} (unverified device time). Please review.`,
    ...(batch.checkIn ? { proposedCheckIn: batch.checkIn.time } : {}),
    ...(batch.checkOut ? { proposedCheckOut: batch.checkOut.time } : {}),
    clientRequestId: batch.id,
  }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onerror = () => reject(request.error || Error('Offline storage unavailable.'))
    request.onblocked = () => reject(Error('Offline storage is busy. Close other Nthawi tabs and retry.'))
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

async function transaction(mode, operation) {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      let result, error
      const fail = err => { error = err; try { tx.abort() } catch { reject(err) } }
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(error || tx.error || Error('Offline storage operation aborted.'))
      tx.onerror = () => { /* the transaction abort handler reports the error */ }
      try { operation(tx.objectStore(STORE), value => { result = value }, fail) }
      catch (err) { fail(err) }
    })
  } finally { db.close() }
}

function changed() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('nthawi:offline-change'))
}

export async function listBatches(scope) {
  return transaction('readonly', (store, done) => {
    const r = store.getAll()
    r.onsuccess = () => done(r.result.filter(b => b.scope === scopeKey(scope)).sort((a, b) => a.createdAt - b.createdAt))
  })
}

export async function captureOffline(scope, action, date) {
  // A caller-supplied scope can narrow the permit, never substitute another one.
  const p = readPermit()
  if (!p || scopeKey(p) !== scopeKey(scope) || p.date !== date) throw Error('Prepare this shift while connected before using offline attendance.')
  const result = await transaction('readwrite', (store, done, fail) => {
    const r = store.getAll()
    r.onsuccess = () => {
      try {
        const current = readPermit()
        if (!current || scopeKey(current) !== scopeKey(scope) || current.date !== date) throw Error('Offline preparation changed. Reconnect to prepare this shift.')
        const prior = r.result.find(b => b.scope === scopeKey(current) && b.date === current.date)
        if (!prior && r.result.filter(b => b.userId === current.userId).length >= 30) throw Error('Offline storage has 30 unsent shifts. Reconnect to review them first.')
        const next = appendCapture(current, prior, action, Date.now(), crypto.randomUUID())
        store.put(next)
        done(next)
      } catch (error) { fail(error) }
    }
  })
  changed()
  return result
}

export async function sealBatch(scope, id) {
  const result = await transaction('readwrite', (store, done) => {
    const r = store.get(id)
    r.onsuccess = () => {
      const b = r.result
      if (!b || b.scope !== scopeKey(scope)) return done(null)
      b.sealed = true
      store.put(b)
      done(b)
    }
  })
  return result
}

export async function recordFailure(scope, id, failure, now = Date.now()) {
  const result = await transaction('readwrite', (store, done) => {
    const r = store.get(id)
    r.onsuccess = () => {
      if (!r.result || r.result.scope !== scopeKey(scope)) return done(null)
      const next = withFailure(r.result, failure, now)
      store.put(next)
      done(next)
    }
  })
  changed()
  return result
}

/** Explicit, employee-confirmed removal of one local draft (never automatic). */
export async function discardBatch(scope, id) {
  await transaction('readwrite', (store, done) => {
    const r = store.get(id)
    r.onsuccess = () => {
      if (r.result?.scope === scopeKey(scope)) store.delete(id)
      done(undefined)
    }
  })
  changed()
}

export async function acknowledgeBatch(scope, id) {
  await transaction('readwrite', (store, done) => {
    const r = store.get(id)
    r.onsuccess = () => {
      if (r.result?.scope === scopeKey(scope)) {
        // The synchronized shift must not be captured again. Clearing the
        // consent as well stops automatic preparation from re-arming it; the
        // employee prepares the next shift explicitly.
        const p = readPermit()
        if (p && scopeKey(p) === scopeKey(scope) && p.date === r.result.date) clearPermit()
        store.delete(id)
      }
      done(undefined)
    }
  })
  changed()
}

export function hasOfflineDrafts(userId) {
  return transaction('readonly', (store, done) => {
    const r = store.getAll()
    r.onsuccess = () => done(r.result.some(b => b.userId === userId))
  })
}

export async function purgeOfflineDrafts(userId) {
  clearPermit()
  await transaction('readwrite', (store, done) => {
    const r = store.getAll()
    r.onsuccess = () => {
      for (const b of r.result) if (b.userId === userId) store.delete(b.id)
      done(undefined)
    }
  })
  changed()
}
