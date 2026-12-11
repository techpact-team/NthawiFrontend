import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import vm from 'node:vm'
import { preparePermit, readPermit, clearPermit, scopeKey, appendCapture, readyToSync, correctionBody } from '../../public/offline-store.mjs'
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
test('worker caches public shell only and routes offline employee navigation to it',async()=>{
  const handlers = {}; let assets
  const caches = { open: async()=>({ addAll: async paths=>{assets=paths} }), match:async path=>String(path) }
  vm.runInNewContext(readFileSync(new URL('../../public/sw.js',import.meta.url),'utf8'), {self:{location:{origin:'https://nthawi.test'},addEventListener:(event,handler)=>{handlers[event]=handler}},caches,URL,Response,fetch:async()=>{throw Error('offline')}})
  let installation; handlers.install({waitUntil:p=>{installation=p}}); await installation
  for(const path of assets) assert.ok(existsSync(new URL('../../public'+path,import.meta.url)),path)
  assert.ok(assets.every(path=>!path.startsWith('/api/')&&!path.startsWith('/employee/')))
  function dispatch(path,method='GET',mode='navigate'){let p; handlers.fetch({request:{method,mode,url:`https://nthawi.test${path}`},respondWith:value=>{p=value}}); return p}
  assert.equal(await dispatch('/employee/home'),'/offline-attendance.html'); assert.equal(await dispatch('/employee/clock'),'/offline-attendance.html')
  assert.equal(await dispatch('/sign-in'),'/offline.html'); assert.equal(dispatch('/api/v1/auth/me'),undefined); assert.equal(dispatch('/api/v1/organisations','POST'),undefined)
})
