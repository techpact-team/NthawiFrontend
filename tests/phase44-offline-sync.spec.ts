import { expect, test } from '@playwright/test'
import { acceptInvitation, addEmployee, newOwner, onboard, signIn, sql } from './live-helpers'

/*
 * Journey 6/7 against the real backend: prepare online, capture offline in the
 * public shell, survive a restart, reconnect, lose the first response after the
 * server committed, then recover without creating a duplicate. Offline times
 * become one pending employer-review correction, never verified attendance.
 */
test('offline times survive restart and synchronize once as a pending review request', async ({ browser, request }) => {
  test.setTimeout(300_000)
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const { context: ownerContext, page: owner, slug } = await newOwner(browser, request, suffix)

  // Onboarding: workplace, an all-day schedule, and the first employee assigned to both.
  const employeeEmail = `offline44-${suffix}@nthawi.test`
  await onboard(owner, ownerContext, { name: 'Alinafe Chisale', email: employeeEmail })
  const employeeId = sql(`select id from employees where email='${employeeEmail}'`)
  await ownerContext.close()

  // Employee accepts the invitation and signs in on a phone-sized PWA.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  let page = await context.newPage()
  page.on('dialog', d => void d.accept())
  await acceptInvitation(page, request, employeeEmail)
  await signIn(page, employeeEmail, /\/employee\/home$/)
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), { timeout: 30_000 }).toBe(true)

  // Prepare the current shift while online. Nothing private enters the cache.
  const panel = page.getByRole('region', { name: 'Offline attendance' })
  await panel.getByRole('button', { name: 'Prepare offline attendance' }).click()
  await expect(panel.getByText('This shift is prepared for offline capture.')).toBeVisible()
  const cached = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async n =>
    (await (await caches.open(n)).keys()).map(r => new URL(r.url).pathname)))).flat())
  expect(cached.some(p => p.startsWith('/api/') || p.startsWith('/employee/') || p.startsWith('/workspace/'))).toBe(false)
  const permit = await page.evaluate(() => localStorage.getItem('nthawi.offline-permit.v1') ?? '')
  expect(permit).not.toContain(employeeEmail)
  expect(permit).not.toMatch(/pin|token|password/i)

  // Offline: the employee home opens the public shell; save arrival and departure.
  await context.setOffline(true)
  await page.goto('/employee/home')
  await expect(page.getByRole('heading', { name: 'Offline attendance' })).toBeVisible()
  await expect(page.getByText('This is not a verified clock-in or clock-out.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Save arrival' }).click()
  await expect(page.locator('#saved')).toContainText('Arrival')
  await page.reload()
  await page.getByRole('button', { name: 'Save departure' }).click()
  await expect(page.locator('#saved')).toContainText('Departure')

  // Application restart while still offline: both unverified events persist.
  await page.close()
  page = await context.newPage()
  page.on('dialog', d => void d.accept())
  await page.goto('/employee/clock')
  await expect(page.locator('#saved')).toContainText('Arrival')
  await expect(page.locator('#saved')).toContainText('Departure')
  expect(Number(sql(`select count(*) from attendance_corrections where employee_id='${employeeId}'`))).toBe(0)

  // Reconnect, but lose the response after the server commits the correction.
  let dropped = false
  const bodies: { clientRequestId: string; correctionType?: string; type?: string; proposedCheckIn?: string; proposedCheckOut?: string }[] = []
  await page.route(`**/api/v1/organisations/${slug}/corrections`, async route => {
    if (route.request().method() !== 'POST') return route.continue()
    bodies.push(route.request().postDataJSON())
    if (dropped) return route.continue()
    dropped = true
    const committed = await route.fetch()
    expect(committed.ok()).toBe(true)
    await route.abort('failed')
  })
  // The shell confirms the API is reachable, then returns to the app by itself,
  // and the app starts synchronization without any user action.
  await context.setOffline(false)
  await expect(page).toHaveURL(/\/employee\/home$/)
  const home = page.getByRole('region', { name: 'Offline attendance' })
  await expect(home.getByRole('alert')).toContainText('connection failed before Nthawi confirmed')
  await expect(home).toContainText('waiting to retry')
  expect(Number(sql(`select count(*) from attendance_corrections where employee_id='${employeeId}'`))).toBe(1)

  // Manual retry reuses the sealed body and request ID; the server returns the same request.
  await home.getByRole('button', { name: 'Send saved times for review' }).click()
  await expect(home.getByRole('status')).toContainText('submitted for employer review')
  await expect(home).not.toContainText('saved shift')
  expect(bodies).toHaveLength(2)
  expect(bodies[1]).toEqual(bodies[0])
  expect(bodies[0].proposedCheckIn).toMatch(/^\d{2}:\d{2}$/)
  expect(bodies[0].proposedCheckOut).toMatch(/^\d{2}:\d{2}$/)
  expect(sql(`select count(*)||':'||min(status)||':'||min(correction_type) from attendance_corrections where employee_id='${employeeId}'`))
    .toMatch(/^1:pending:connection_failed$/i)
  expect(sql(`select client_request_id from attendance_corrections where employee_id='${employeeId}'`)).toBe(bodies[0].clientRequestId)
  // Offline mode never creates verified attendance.
  expect(Number(sql(`select count(*) from attendance_sessions where employee_id='${employeeId}'`))).toBe(0)

  // A further launch has nothing left to send and creates nothing new.
  await page.reload()
  await expect(page.getByRole('region', { name: 'Offline attendance' })).toBeVisible()
  await page.waitForTimeout(1500)
  expect(bodies).toHaveLength(2)
  expect(Number(sql(`select count(*) from attendance_corrections where employee_id='${employeeId}'`))).toBe(1)

  // Permanent rejection: a second offline capture for the same shift conflicts
  // with the pending review. It is shown as not accepted, kept until the employee
  // removes it, and never retried automatically.
  await page.unroute(`**/api/v1/organisations/${slug}/corrections`)
  const offline = page.getByRole('region', { name: 'Offline attendance' })
  await offline.getByRole('button', { name: 'Prepare offline attendance' }).click()
  await expect(offline.getByText('This shift is prepared for offline capture.')).toBeVisible()
  await context.setOffline(true)
  await page.goto('/employee/home')
  await page.getByRole('button', { name: 'Save arrival' }).click()
  await page.getByRole('button', { name: 'Save departure' }).click()
  await expect(page.locator('#saved')).toContainText('Departure')
  const rejected = page.waitForResponse(r => r.url().endsWith(`/organisations/${slug}/corrections`) && r.request().method() === 'POST')
  await context.setOffline(false)
  expect((await rejected).status()).toBe(409)
  await expect(offline.getByRole('alert')).toContainText('will not be retried automatically')
  await expect(offline).toContainText('not accepted (CORRECTION_ALREADY_PENDING)')
  await expect(offline.getByRole('button', { name: 'Send saved times for review' })).toHaveCount(0)
  let posts = 0
  page.on('request', r => { if (r.method() === 'POST' && r.url().endsWith('/corrections')) posts++ })
  await page.reload()
  await expect(offline).toContainText('not accepted (CORRECTION_ALREADY_PENDING)')
  await page.waitForTimeout(1500)
  expect(posts).toBe(0)
  await offline.getByRole('button', { name: 'Remove from this device' }).click()
  await expect(offline).not.toContainText('saved shift')
  expect(Number(sql(`select count(*) from attendance_corrections where employee_id='${employeeId}'`))).toBe(1)
  await context.close()
})

/*
 * FE-08.8 / Journey 11: two employees share one device. Employee A's session
 * ends without a sign-out while unsent offline times exist. Employee B must
 * neither see nor submit them; they are submitted only when A signs in again.
 */
test('offline times never cross accounts on a shared device', async ({ browser, request }) => {
  test.setTimeout(300_000)
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const { context: ownerContext, page: owner, slug } = await newOwner(browser, request, suffix)
  const a = { name: 'Alinafe Banda', email: `iso-a-${suffix}@nthawi.test` }
  const b = { name: 'Bertha Mvula', email: `iso-b-${suffix}@nthawi.test` }
  await onboard(owner, ownerContext, a)
  await addEmployee(owner, slug, b)
  await ownerContext.close()
  const aId = sql(`select id from employees where email='${a.email}'`)
  const bId = sql(`select id from employees where email='${b.email}'`)
  const corrections = (id: string) => Number(sql(`select count(*) from attendance_corrections where employee_id='${id}'`))

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  page.on('dialog', d => void d.accept())
  const posts: string[] = []
  page.on('request', r => { if (r.method() === 'POST' && r.url().endsWith(`/organisations/${slug}/corrections`)) posts.push(r.postData() ?? '') })
  await acceptInvitation(page, request, b.email)
  await acceptInvitation(page, request, a.email)

  // A prepares and saves a complete offline shift.
  await signIn(page, a.email, /\/employee\/home$/)
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), { timeout: 30_000 }).toBe(true)
  const panel = page.getByRole('region', { name: 'Offline attendance' })
  await panel.getByRole('button', { name: 'Prepare offline attendance' }).click()
  await expect(panel.getByText('This shift is prepared for offline capture.')).toBeVisible()
  await context.setOffline(true)
  await page.goto('/employee/home')
  await page.getByRole('button', { name: 'Save arrival' }).click()
  await page.getByRole('button', { name: 'Save departure' }).click()
  await expect(page.locator('#saved')).toContainText('Departure')

  // A's server session ends while offline (expiry or revocation, no sign-out).
  await context.clearCookies()
  await context.setOffline(false)
  // The app shows only a sign-in prompt: no private data and no offline drafts.
  await expect(page).toHaveURL(/\/employee\/home$/)
  await expect(page.getByRole('heading', { name: 'Sign in to continue' })).toBeVisible()
  await expect(panel).toHaveCount(0)
  await page.getByRole('link', { name: 'Go to sign in' }).click()

  // B signs in on the same device: no access to A's times, nothing submitted.
  await signIn(page, b.email, /\/employee\/home$/)
  await expect(panel).toBeVisible()
  await expect(panel).not.toContainText('saved shift')
  await expect(panel.getByRole('link', { name: 'Open offline clock' })).toHaveCount(0)
  await page.waitForTimeout(2000)
  expect(posts).toHaveLength(0)
  expect(corrections(aId) + corrections(bId)).toBe(0)
  await page.goto('/offline-attendance.html')
  await expect(page.getByRole('alert')).toContainText('No current shift has been prepared on this device')

  // A signs in again: A's saved times are submitted under A only.
  await context.clearCookies()
  await signIn(page, a.email, /\/employee\/home$/)
  await expect(panel.getByRole('status')).toContainText('submitted for employer review')
  expect(posts).toHaveLength(1)
  expect(corrections(aId)).toBe(1)
  expect(corrections(bId)).toBe(0)
  await context.close()
})