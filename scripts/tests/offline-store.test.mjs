import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import vm from 'node:vm'
import { preparePermit, readPermit, clearPermit, scopeKey, appendCapture, readyToSync, savedTimes, syncStatus, correctionBody, classifyFailure, withFailure, offlineReadiness, noteOfflineStatus, clearOfflineStatus, grantOfflineConsent, hasOfflineConsent } from '../../public/offline-store.mjs'
const now = Date.parse('2026-12-10T05:00:00Z')
const id = '4c6b3347-d721-4c55-adcf-190cbf3d2b18'
function setup() {
  const data = new Map()
  const storage = { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) }
  const p = preparePermit({ userId: 'u', organisationId: 'o', employeeId: 'e', date: '2026-12-10', timezone: 'Africa/Blantyre', start: now, end: now + 10 * 3600_000, checkInRecorded: false, pin: '12345', email: 'private@test.invalid' }, storage, now)
  return { p, storage }
}
test('permit is minimal, expires and respects local sign-out', () => {
  const {p,storage} = setup()
  assert.equal('pin' in p, false); assert.equal('email' in p,false)
  assert.deepEqual(readPermit(storage,now),p)
  assert.equal(readPermit(storage,p.expiresAt+1),null)
  storage.setItem('nthawi.signed-out','1'); assert.equal(readPermit(storage,now),null)
  storage.removeItem('nthawi.signed-out'); clearPermit(storage); assert.equal(readPermit(storage,now),null)
})
test('arrival and departure become a single durable review request', () => {
  const {p} = setup()
  const a = appendCapture(p,undefined,'check_in',now,id)
  assert.equal(a.checkIn.time,'07:00'); assert.equal(readyToSync(a,now),false)
  assert.equal(readyToSync(a,p.end),true)
  const both = appendCapture(p,a,'check_out',p.end,crypto.randomUUID())
  assert.equal(readyToSync(both,p.end),true); assert.equal(both.id,id)
  const body = correctionBody(both)
  assert.equal(body.type,'connection_failed'); assert.equal(body.proposedCheckIn,'07:00'); assert.equal(body.proposedCheckOut,'17:00'); assert.equal(body.clientRequestId,id)
  assert.match(body.reason,/unverified/)
  assert.deepEqual(correctionBody({...both,sealed:true}),body)
})
test('saved times use the shift clock and waiting status distinguishes failures', () => {
  const { p } = setup()
  const draft = appendCapture(p, undefined, 'check_in', Date.parse('2026-12-10T06:59:00Z'), id)
  assert.equal(savedTimes(draft), 'Arrival at 08:59')
  assert.equal(syncStatus(draft), 'Saved on this device · Waiting to sync')
  const sealed = { ...draft, sealed: true }
  assert.match(syncStatus(sealed), /Awaiting sync confirmation/)
  for (const [status, message] of [[503, /waiting to retry/], [401, /Sign in again/], [409, /not accepted/]]) {
    const failed = withFailure(sealed, { status })
    assert.equal(savedTimes(failed), 'Arrival at 08:59')
    assert.match(syncStatus(failed), message)
    assert.doesNotMatch(syncStatus(failed), /Waiting to sync/)
  }
  const departure = appendCapture({ ...p, checkInRecorded: true }, undefined, 'check_out', p.end, id)
  assert.equal(savedTimes(departure), 'Departure at 17:00')
})
test('rejects duplicate actions, invalid sequence, sealed mutations and other account scope', () => {
  const {p} = setup(); const a = appendCapture(p,undefined,'check_in',now,id)
  assert.throws(()=>appendCapture(p,a,'check_in',now,id),/already/)
  assert.throws(()=>appendCapture(p,undefined,'check_out',now,id),/arrival/)
  assert.throws(()=>appendCapture(p,{...a,sealed:true},'check_out',now,id),/synchronization/)
  assert.throws(()=>appendCapture(p,{...a,scope:scopeKey({...p,userId:'other'})},'check_out',now,id),/changed/)
  assert.throws(()=>appendCapture(p,a,'check_out',now-1,id),/clock changed/)
})
test('online arrival permits offline departure; expired preparation rejects capture',()=>{
  const {p} = setup(); const b = appendCapture({...p,checkInRecorded:true},undefined,'check_out',p.end,id)
  assert.equal(correctionBody(b).proposedCheckIn,undefined)
  assert.equal(correctionBody(b).proposedCheckOut,'17:00')
  assert.throws(()=>appendCapture(p,undefined,'check_in',p.expiresAt+1,id),/No prepared shift/)
})
test('failures are classified so only proven rejections stop retries', () => {
  assert.equal(classifyFailure({ status: null, code: 'NETWORK_ERROR' }), 'transient')
  assert.equal(classifyFailure({ status: 503, code: 'UNAVAILABLE' }), 'transient')
  assert.equal(classifyFailure({ status: 429, code: 'RATE_LIMITED' }), 'transient')
  assert.equal(classifyFailure({ status: 408, code: 'REQUEST_TIMEOUT' }), 'transient')
  assert.equal(classifyFailure({ status: 409, code: 'CONCURRENT_UPDATE' }), 'transient')
  assert.equal(classifyFailure({ status: 401, code: 'SESSION_EXPIRED' }), 'auth')
  assert.equal(classifyFailure({ status: 409, code: 'CORRECTION_ALREADY_PENDING' }), 'permanent')
  assert.equal(classifyFailure({ status: 404, code: 'NO_SHIFT_FOR_CORRECTION' }), 'permanent')
  assert.equal(classifyFailure({ status: 400, code: 'INVALID_INPUT' }), 'permanent')
  assert.equal(classifyFailure({}), 'transient')
})
test('retry state keeps captured times, backs off, and never retries a rejection', () => {
  const { p } = setup()
  const sealed = { ...appendCapture(p, undefined, 'check_in', now, id), sealed: true }
  const t1 = withFailure(sealed, { status: null, code: 'NETWORK_ERROR' }, now)
  assert.equal(t1.checkIn.time, '07:00'); assert.equal(t1.attempts, 1); assert.equal(t1.rejected, false)
  assert.equal(readyToSync(t1, now + 1000), false, 'automatic retry waits for backoff')
  assert.equal(readyToSync(t1, now + 1000, true), true, 'manual retry may run early')
  assert.equal(readyToSync(t1, t1.nextAttemptAt), true)
  const t2 = withFailure(t1, { status: null, code: 'TIMEOUT' }, now)
  assert.ok(t2.nextAttemptAt - now > t1.nextAttemptAt - now, 'backoff grows')
  let many = t2; for (let i = 0; i < 20; i++) many = withFailure(many, { status: 503 }, now)
  assert.ok(many.nextAttemptAt - now <= 30 * 60_000, 'backoff is bounded')
  const auth = withFailure(t1, { status: 401, code: 'UNAUTHENTICATED' }, now)
  assert.equal(auth.attempts, 1, 'auth pause does not consume a retry'); assert.equal(auth.lastFailure.kind, 'auth')
  const rejected = withFailure(t1, { status: 409, code: 'CORRECTION_ALREADY_PENDING' }, now)
  assert.equal(rejected.rejected, true); assert.equal(rejected.checkIn.time, '07:00')
  assert.equal(readyToSync(rejected, now + 86_400_000), false); assert.equal(readyToSync(rejected, now, true), false)
  assert.deepEqual(correctionBody(rejected), correctionBody(sealed), 'failure metadata never alters the sealed body')
})
test('worker caches public shell only and routes offline employee navigation to it',async()=>{
  const handlers = {}; let assets
  const caches = { open: async()=>({ addAll: async requests=>{assets=requests.map(r=>{ assert.equal(r.cache,'reload'); return r.url })} }), match:async path=>String(path) }
  class Request { constructor(url, init) { this.url = url; this.cache = init?.cache } }
  vm.runInNewContext(readFileSync(new URL('../../public/sw.js',import.meta.url),'utf8'), {self:{location:{origin:'https://nthawi.test'},addEventListener:(event,handler)=>{handlers[event]=handler}},caches,URL,Request,Response,fetch:async()=>{throw Error('offline')}})
  let installation; handlers.install({waitUntil:p=>{installation=p}}); await installation
  for(const path of assets) assert.ok(existsSync(new URL('../../public'+path,import.meta.url)),path)
  assert.ok(assets.every(path=>!path.startsWith('/api/')&&!path.startsWith('/employee/')))
  function dispatch(path,method='GET',mode='navigate'){let p; handlers.fetch({request:{method,mode,url:`https://nthawi.test${path}`},respondWith:value=>{p=value}}); return p}
  assert.equal(await dispatch('/employee/home'),'/offline-attendance.html'); assert.equal(await dispatch('/employee/clock'),'/offline-attendance.html')
  assert.equal(await dispatch('/sign-in'),'/offline.html'); assert.equal(dispatch('/api/v1/auth/me'),undefined); assert.equal(dispatch('/api/v1/organisations','POST'),undefined)
})
test('readiness explains why capture is unavailable without granting it', () => {
  const { p, storage } = setup()
  assert.deepEqual(offlineReadiness(storage, now), { state: 'ready', permit: p })
  // Expired preparation is reported with its date only; capture stays refused.
  assert.deepEqual(offlineReadiness(storage, p.expiresAt + 1), { state: 'expired', date: '2026-12-10' })
  assert.equal(readPermit(storage, p.expiresAt + 1), null)
  // Sign-out wins over every other reason.
  storage.setItem('nthawi.signed-out', '1')
  assert.deepEqual(offlineReadiness(storage, now), { state: 'signed_out' })
  storage.removeItem('nthawi.signed-out')
  clearPermit(storage)
  assert.deepEqual(offlineReadiness(storage, now), { state: 'not_prepared' })
  for (const reason of ['no_shift', 'failed', 'disabled']) {
    noteOfflineStatus(reason, storage, now)
    assert.deepEqual(offlineReadiness(storage, now), { state: reason })
  }
  // An employer account is explained even if an old expired permit remains.
  storage.setItem('nthawi.offline-permit.v1', JSON.stringify(p))
  noteOfflineStatus('employer', storage, now)
  assert.deepEqual(offlineReadiness(storage, p.expiresAt + 1), { state: 'employer' })
  clearOfflineStatus(storage)
  assert.deepEqual(offlineReadiness(storage, p.expiresAt + 1), { state: 'expired', date: '2026-12-10' })
  assert.throws(() => noteOfflineStatus('verified', storage, now), /Unknown offline status/)
  // Only a reason code and a time are stored: no identifiers, names or shift data.
  noteOfflineStatus('failed', storage, now)
  assert.deepEqual(JSON.parse(storage.getItem('nthawi.offline-status.v1')), { reason: 'failed', at: now })
  // A corrupt status or storage failure never produces a ready state.
  storage.setItem('nthawi.offline-status.v1', '{oops')
  clearPermit(storage)
  storage.setItem('nthawi.offline-status.v1', '{oops')
  assert.deepEqual(offlineReadiness(storage, now), { state: 'not_prepared' })
  const broken = { getItem: () => { throw Error('denied') }, setItem() {}, removeItem() {} }
  assert.deepEqual(offlineReadiness(broken, now), { state: 'unavailable' })
})
test('consent to keep preparation current is per scope and cleared with the permit', () => {
  const { p, storage } = setup()
  const scope = { userId: 'u', organisationId: 'o', employeeId: 'e' }
  assert.equal(hasOfflineConsent(scope, storage), false)
  grantOfflineConsent(scope, storage)
  assert.equal(hasOfflineConsent(scope, storage), true)
  // Another account, organisation or employee on the same device never inherits it.
  assert.equal(hasOfflineConsent({ ...scope, userId: 'other' }, storage), false)
  assert.equal(hasOfflineConsent({ ...scope, organisationId: 'other' }, storage), false)
  assert.equal(hasOfflineConsent({ ...scope, employeeId: 'other' }, storage), false)
  storage.setItem('nthawi.signed-out', '1')
  assert.equal(hasOfflineConsent(scope, storage), false)
  storage.removeItem('nthawi.signed-out')
  // Every path that clears the permit (sign-in, sign-out, switch, mismatch,
  // disable, completed synchronization) also clears consent and reasons.
  noteOfflineStatus('failed', storage, now)
  clearPermit(storage)
  assert.equal(hasOfflineConsent(scope, storage), false)
  assert.equal(storage.getItem('nthawi.offline-status.v1'), null)
  assert.equal(readPermit(storage, now), null)
  assert.ok(p)
})
