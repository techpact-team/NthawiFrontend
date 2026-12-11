import { expect, test } from '@playwright/test'
import { emailLink, newOwner, PASSWORD, signIn, sql } from './live-helpers'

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
  await owner.getByRole('link', { name: 'Resume setup →' }).click()
  await owner.getByLabel('Workplace name').fill('Market Stall')
  await owner.getByLabel('Street address').fill('Limbe Market')
  await owner.getByLabel('Allowed radius (metres)').fill('150')
  await ownerContext.grantPermissions(['geolocation'])
  await ownerContext.setGeolocation({ latitude: -15.81, longitude: 35.06, accuracy: 8 })
  await owner.getByRole('button', { name: 'Detect precise location' }).click()
  await owner.getByRole('button', { name: 'Confirm workplace location' }).click()
  await owner.getByRole('button', { name: 'Create workplace and codes' }).click()
  await owner.getByLabel('Schedule name').fill('All-day shift')
  for (const day of ['Saturday', 'Sunday']) {
    const box = owner.getByLabel(day)
    if (!(await box.isChecked())) await box.check()
  }
  await owner.getByLabel('Start time').fill('00:00')
  await owner.getByLabel('End time').fill('23:59')
  await owner.getByRole('button', { name: 'Save changes' }).click()
  const employeeEmail = `offline44-${suffix}@nthawi.test`
  await owner.getByLabel('Full name').fill('Alinafe Chisale')
  await owner.getByLabel('Email address').fill(employeeEmail)
  await owner.getByLabel('Position').fill('Stall attendant')
  await owner.locator('select[name="workplaceId"]').selectOption({ label: 'Market Stall' })
  await owner.locator('select[name="scheduleId"]').selectOption({ label: 'All-day shift' })
  const created = owner.waitForResponse(r => r.url().endsWith('/employees') && r.request().method() === 'POST')
  await owner.getByRole('button', { name: 'Create invitation' }).click()
  expect((await created).status()).toBe(201)
  const employeeId = sql(`select id from employees where email='${employeeEmail}'`)
  await ownerContext.close()

  // Employee accepts the invitation and signs in on a phone-sized PWA.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  let page = await context.newPage()
  page.on('dialog', d => void d.accept())
  await page.goto(await emailLink(request, employeeEmail, '/invitation'))
  await page.getByLabel('New password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText('Your account is ready')).toBeVisible()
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
