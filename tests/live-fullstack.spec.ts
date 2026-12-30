import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { CLIENT_REVISION } from '../lib/api/revision'

const MAILPIT_URL = process.env.NTHAWI_MAILPIT_URL || 'http://localhost:58025'
const API_ORIGIN = process.env.NTHAWI_API_ORIGIN || 'http://localhost:3001'
const FRONTEND_URL = process.env.NTHAWI_LIVE_FRONTEND_URL || 'http://localhost:3000'
const DB_CONTAINER = process.env.NTHAWI_TEST_DB_CONTAINER || 'nthawi-phase35b-test-db-1'
const DB_NAME = process.env.NTHAWI_TEST_DB_NAME || 'nthawi35b'

/** The live harness uses the isolated Docker PostGIS database for legacy fixtures. */
function sql(statement: string) {
  return execFileSync(
    'docker',
    ['exec', DB_CONTAINER, 'psql', '-U', 'postgres', '-d', DB_NAME, '-Atc', statement],
    { encoding: 'utf8' },
  ).trim()
}

async function waitForEmailLink(
  request: APIRequestContext,
  recipient: string,
  pathPrefix: '/activate' | '/reset-password' | '/invitation',
): Promise<string> {
  const deadline = Date.now() + 105_000
  while (Date.now() < deadline) {
    const listRes = await request.get(`${MAILPIT_URL}/api/v1/messages`)
    expect(listRes.ok()).toBe(true)
    const listJson = (await listRes.json()) as {
      messages?: { ID: string; To?: { Address?: string }[] }[]
    }
    const matching = (listJson.messages ?? []).filter((m) =>
      m.To?.some((to) => to.Address?.toLowerCase() === recipient.toLowerCase()),
    )
    for (const msg of matching) {
      const detailRes = await request.get(`${MAILPIT_URL}/api/v1/message/${msg.ID}`)
      if (!detailRes.ok()) continue
      const detail = (await detailRes.json()) as { Text?: string; HTML?: string }
      const body = `${detail.Text ?? ''}\n${detail.HTML ?? ''}`
      const regex = new RegExp(`https?://[^\\s<>"']+${pathPrefix}\\?token=[^\\s<>"']+`)
      const match = body.match(regex)
      if (match) {
        const parsed = new URL(match[0])
        return `${parsed.pathname}${parsed.search}`
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw new Error(`Timed out waiting for ${pathPrefix} email to ${recipient} in Mailpit`)
}

async function noHorizontalOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true)
}

test('live full-stack owner, employee, supervisor, security, and PWA journeys', async ({
  browser,
  request,
}) => {
  test.setTimeout(240_000)
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const ownerEmail = `owner-${suffix}@nthawi.test`
  const employeeEmail = `emp-${suffix}@nthawi.test`
  const supervisorEmail = `sup-${suffix}@nthawi.test`
  const orgName = `Lilongwe Depot ${suffix}`
  const password = 'VeryStrongNthawiPassphrase2026!'
  const newEmpPassword = 'EmployeeNewPassphrase2026!'
  let employeeId = ''

  /* ── 1. Public pages, live plan catalogue, proxy security, and PWA checks ── */
  const ownerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const ownerPage = await ownerContext.newPage()

  await ownerPage.goto('/pricing')
  await expect(ownerPage.getByRole('heading', { name: 'Pricing for your team.' })).toBeVisible()
  // The live catalogue appears as plan cards and, behind "Compare all plans",
  // as the plan comparison. Micro costs MK5,000 in both.
  const microCard = ownerPage.getByRole('article').filter({
    has: ownerPage.getByRole('heading', { name: 'Micro', exact: true }),
  })
  await expect(microCard.getByText('MK5,000', { exact: true })).toBeVisible()
  await ownerPage.getByText('Compare all plans', { exact: true }).click()
  const microOption = ownerPage
    .getByRole('radiogroup', { name: 'Choose an attendance plan' })
    .locator('label')
    .filter({ has: ownerPage.getByText('Micro', { exact: true }) })
  await expect(microOption.getByText('MK5,000', { exact: true })).toBeVisible()

  const manifestRes = await request.get('/manifest.webmanifest')
  expect(manifestRes.status()).toBe(200)
  const manifest = (await manifestRes.json()) as { short_name: string; start_url: string }
  expect(manifest.short_name).toBe('Nthawi')

  const swRes = await request.get('/sw.js')
  expect(swRes.status()).toBe(200)
  const serviceWorker = await swRes.text()
  expect(serviceWorker).toContain("url.pathname.startsWith('/api/v1/')")
  expect(serviceWorker).toContain("const cacheName = 'nthawi-public-v11'")
  await expect.poll(() => ownerPage.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(true)
  const cachedPublicPaths = await ownerPage.evaluate(async () =>
    (await Promise.all((await caches.keys()).map(async (name) =>
      (await (await caches.open(name)).keys()).map((request) => new URL(request.url).pathname),
    ))).flat(),
  )
  expect(cachedPublicPaths).toEqual(expect.arrayContaining([
    '/offline.html', '/nthawi.svg', '/nthawi-192.png', '/nthawi-512.png',
  ]))
  expect(cachedPublicPaths.some((path) => path.startsWith('/api/v1/'))).toBe(false)

  // Proxy restrictions & origin checks against live Next proxy + backend
  const blockedDocs = await request.get('/api/v1/docs')
  expect(blockedDocs.status()).toBe(404)
  expect(blockedDocs.headers()['cache-control']).toBe('no-store')

  const blockedTraversal = await request.get('/api/v1/organisations/%2e%2e/docs')
  expect(blockedTraversal.status()).toBe(404)

  const missingHeaderWrite = await request.post(`${API_ORIGIN}/api/v1/auth/login`, {
    headers: { origin: process.env.NTHAWI_LIVE_FRONTEND_URL || 'http://localhost:3000', 'content-type': 'application/json' },
    data: { email: ownerEmail, password },
  })
  expect(missingHeaderWrite.status()).toBe(403)

  /* ── 2. Owner registration -> Mailpit email -> activation -> sign-in ── */
  await ownerPage.goto('/register')
  await ownerPage.getByLabel(/Organisation name/).fill(orgName)
  await ownerPage.getByLabel('Your full name').fill('Linda Chirwa')
  await ownerPage.getByLabel('Email address').fill(ownerEmail)
  await ownerPage.getByLabel('New password').fill(password)
  await ownerPage.getByRole('button', { name: 'Create organisation' }).click()
  await expect(ownerPage.getByText(/Registration request accepted/)).toBeVisible()
  await expect(ownerPage.getByText(/does not confirm inbox delivery/i)).toBeVisible()

  // Confirm 202 registration did NOT establish a session
  const unauthMe = await ownerContext.request.get('/api/v1/auth/me')
  expect(unauthMe.status()).toBe(401)

  const activatePath = await waitForEmailLink(request, ownerEmail, '/activate')
  await ownerPage.goto(activatePath)
  await expect(ownerPage).toHaveURL(/\/activate$/)
  await ownerPage.getByLabel('New password').fill(password)
  await ownerPage.getByRole('button', { name: 'Continue' }).click()
  await expect(ownerPage.getByText('Your account is ready')).toBeVisible()

  // Consumed activation token cannot be reused
  await ownerPage.goto(activatePath)
  await ownerPage.getByLabel('New password').fill(password)
  await ownerPage.getByRole('button', { name: 'Continue' }).click()
  await expect(ownerPage.getByRole('main').getByRole('alert')).toBeVisible()

  await ownerPage.goto('/sign-in')
  await ownerPage.getByLabel('Email address').fill(ownerEmail)
  await ownerPage.getByLabel('Password').fill(password)
  await ownerPage.getByRole('button', { name: 'Sign in' }).click()
  await expect(ownerPage).toHaveURL(/\/workspace\/[^/]+\/dashboard$/)

  const orgSlug = new URL(ownerPage.url()).pathname.split('/')[2]

  // Verify ws_session cookie is HttpOnly (hidden from document.cookie) and absent from storage
  const storageAudit = await ownerPage.evaluate(() => ({
    cookie: document.cookie,
    local: JSON.stringify(localStorage),
    session: JSON.stringify(sessionStorage),
  }))
  expect(storageAudit.cookie).not.toContain('ws_session')
  expect(storageAudit.local).not.toContain('ws_session')
  expect(storageAudit.session).not.toContain('ws_session')
  const authenticatedMe = await ownerContext.request.get('/api/v1/auth/me')
  expect(authenticatedMe.status()).toBe(200)
  expect(authenticatedMe.headers()['cache-control']).toBe('no-store')

  // Ordinary users cannot reach the dedicated administrative application.
  const ordinaryPlatformAccess = await ownerContext.request.get('/platform/organisations')
  expect(ordinaryPlatformAccess.status()).toBe(404)

  /* ── 3. Resumable onboarding, workplaces (QR + PIN), schedules, employees ── */
  await ownerPage.goto(`/workspace/${orgSlug}/dashboard`)
  await ownerPage.getByRole('link', { name: 'Resume setup →' }).click()
  await expect(ownerPage).toHaveURL(new RegExp(`/workspace/${orgSlug}/onboarding$`))

  // Step: Workplace
  await ownerPage.getByLabel('Workplace name').fill('Main Gate')
  await ownerPage.getByLabel('Street address').fill('Area 3, Lilongwe')
  await ownerPage.getByLabel('Allowed radius (metres)').fill('150')
  await ownerContext.grantPermissions(['geolocation'])
  await ownerContext.setGeolocation({ latitude: -13.98312, longitude: 33.77418, accuracy: 7.75 })
  await ownerPage.getByRole('button', { name: 'Detect precise location' }).click()
  await ownerPage.getByRole('button', { name: 'Confirm workplace location' }).click()
  const created = ownerPage.waitForResponse((res) => res.url().endsWith('/workplaces') && res.request().method() === 'POST')
  await ownerPage.getByRole('button', { name: 'Create workplace and codes' }).click()
  const createdResponse = await created
  const deviceBody = createdResponse.request().postDataJSON()
  expect(deviceBody).toMatchObject({
    latitude: -13.98312,
    longitude: 33.77418,
    radiusMeters: 150,
    locationSource: 'DEVICE_GEOLOCATION',
    locationAccuracyMetres: 7.75,
  })
  expect(deviceBody.locationCapturedAt).toMatch(/Z$/)
  const workplace = await createdResponse.json()
  expect(workplace).toMatchObject({ latitude: -13.98312, longitude: 33.77418,
    locationSource: 'DEVICE_GEOLOCATION', locationAccuracyMetres: 7.75, radiusMeters: 150 })
  expect(Date.parse(workplace.locationCapturedAt)).toBeLessThanOrEqual(Date.parse(workplace.locationConfirmedAt))
  await expect(ownerPage.getByLabel('Schedule name')).toBeVisible()

  // Reload and verify server resumes at Working hours
  await ownerPage.reload()
  await expect(ownerPage.getByLabel('Schedule name')).toBeVisible()

  await ownerPage.getByLabel('Schedule name').fill('All-week Day Shift')
  for (const day of ['Saturday', 'Sunday']) {
    const box = ownerPage.getByLabel(day)
    if (!(await box.isChecked())) await box.check()
  }
  await ownerPage.getByLabel('Start time').fill('00:00')
  await ownerPage.getByLabel('End time').fill('23:59')
  await ownerPage.getByLabel('Grace period (minutes)').fill('60')
  await ownerPage.getByLabel('Unpaid break (minutes)').fill('30')
  await ownerPage.getByRole('button', { name: 'Save changes' }).click()
  await expect(ownerPage.getByLabel('Full name')).toBeVisible()
  await expect(ownerPage.getByLabel('Employee ID')).toHaveCount(0)

  // Reload and verify server resumes at Employees setup
  await ownerPage.reload()
  await expect(ownerPage.getByLabel('Full name')).toBeVisible()

  await ownerPage.getByLabel('Full name').fill('Thandiwe Phiri')
  await ownerPage.getByLabel('Email address').fill(employeeEmail)
  await ownerPage.getByLabel('Position').fill('Sales Assistant')
  await ownerPage.locator('select[name="workplaceId"]').selectOption({ label: 'Main Gate' })
  await ownerPage.locator('select[name="scheduleId"]').selectOption({ label: 'All-week Day Shift' })
  const employeeCreated = ownerPage.waitForResponse(res => res.url().endsWith('/employees') && res.request().method() === 'POST')
  await ownerPage.getByRole('button', { name: 'Create invitation' }).click()
  const createdEmployee = await employeeCreated
  expect(createdEmployee.status()).toBe(201)
  employeeId = (await createdEmployee.json()).id

  // The saved first employee advances backend onboarding to the poster step.
  await expect(ownerPage.getByRole('img', { name: 'Workplace QR code for Main Gate' })).toBeVisible()
  const qrDataUrl = await ownerPage
    .getByRole('img', { name: 'Workplace QR code for Main Gate' })
    .getAttribute('src')
  expect(qrDataUrl).toMatch(/^data:image\/png/)

  await ownerPage.getByRole('button', { name: 'Complete setup' }).click()
  await expect(ownerPage.getByText('Your workforce workspace is ready.')).toBeVisible()

  // Editing weekly defaults through the existing owner form must preserve a different weekday.
  const editedSchedules = `/api/v1/organisations/${orgSlug}/schedules`
  const fridayHours = { dayOfWeek: 5, startTime: '21:30', endTime: '05:15', breakMinutes: 15 }
  const varied = await ownerContext.request.post(editedSchedules, {
    headers: { origin: FRONTEND_URL, 'x-nthawi-request': '1', 'x-nthawi-client': CLIENT_REVISION },
    data: { name: 'Varied hours', days: [1, 5], startTime: '08:00', endTime: '17:00', breakMinutes: 30,
      graceMinutes: 5, dayOverrides: [fridayHours] },
  })
  expect(varied.status()).toBe(201)
  const variedSchedule = await varied.json()
  await ownerPage.goto(`/workspace/${orgSlug}/schedules`)
  const variedRow = ownerPage.getByRole('row', { name: /Varied hours/ })
  await expect(variedRow).toContainText('21:30–05:15 (+1 day)')
  await variedRow.getByRole('button', { name: 'Edit' }).click()
  const editSchedule = ownerPage.getByRole('dialog')
  await editSchedule.getByLabel('Schedule name').fill('Updated varied hours')
  const savedSchedule = ownerPage.waitForResponse(res =>
    res.url().endsWith(`/schedules/${variedSchedule.id}`) && res.request().method() === 'PUT',
  )
  await editSchedule.getByRole('button', { name: 'Save changes' }).click()
  const saved = await savedSchedule
  expect(saved.status()).toBe(200)
  expect((await saved.json()).workingDays).toContainEqual({ ...fridayHours, endsNextDay: true })

  // Create second workplace + supervisor assigned only to Main Gate
  await ownerPage.goto(`/workspace/${orgSlug}/workplaces`)
  await ownerPage.getByRole('button', { name: 'Add workplace' }).click()
  await ownerPage.getByLabel('Workplace name').fill('Kanengo Annex')
  await ownerPage.getByLabel('Street address').fill('Kanengo')
  await ownerPage.getByText('Enter coordinates manually').click()
  await ownerPage.getByLabel('Latitude', { exact: true }).fill('-13.90000')
  await ownerPage.getByLabel('Longitude', { exact: true }).fill('33.79000')
  await ownerPage.getByRole('button', { name: 'Review coordinates' }).click()
  await ownerPage.getByRole('button', { name: 'Confirm workplace location' }).click()
  const manualCreated = ownerPage.waitForResponse(
    (res) => res.url().endsWith('/workplaces') && res.request().method() === 'POST',
  )
  await ownerPage.getByRole('button', { name: 'Create workplace and codes' }).click()
  const manualResponse = await manualCreated
  const manualBody = manualResponse.request().postDataJSON()
  expect(manualBody).toMatchObject({
    latitude: -13.9,
    longitude: 33.79,
    locationSource: 'MANUAL_MAP',
  })
  expect(manualBody).not.toHaveProperty('locationAccuracyMetres')
  expect(manualBody).not.toHaveProperty('locationCapturedAt')
  const manualWorkplace = await manualResponse.json()
  expect(manualWorkplace).toMatchObject({
    latitude: -13.9,
    longitude: 33.79,
    locationSource: 'MANUAL_MAP',
    locationAccuracyMetres: null,
    locationCapturedAt: null,
  })
  await expect(ownerPage.getByRole('link', { name: 'Kanengo Annex' })).toBeVisible()

  // Simulate a pre-Phase-35 row with null provenance, then verify that an
  // ordinary address edit preserves it and a deliberate reconfirmation replaces it.
  sql(`update workplaces set location_source=null, location_accuracy_metres=null,
    location_captured_at=null, location_confirmed_at=null, location_confirmed_by=null
    where id='${manualWorkplace.id}'`)
  await ownerPage.reload()
  await ownerPage.getByRole('link', { name: 'Kanengo Annex' }).click()
  await expect(ownerPage.getByText(/^Location not reconfirmed\./).first()).toBeVisible()
  await ownerPage.getByRole('button', { name: 'Edit workplace' }).click()
  const legacyDialog = ownerPage.getByRole('dialog')
  await expect(legacyDialog.getByText(/^Location not reconfirmed\./).first()).toBeVisible()
  await legacyDialog.getByLabel('Street address').fill('Kanengo, Area 25')
  const legacyUpdate = ownerPage.waitForResponse(
    (res) => res.url().endsWith(`/workplaces/${manualWorkplace.id}`) && res.request().method() === 'PUT',
  )
  await legacyDialog.getByRole('button', { name: 'Save workplace' }).click()
  const legacyResponse = await legacyUpdate
  expect(legacyResponse.ok()).toBe(true)
  const legacyUpdated = await legacyResponse.json()
  expect(legacyUpdated).toMatchObject({
    address: 'Kanengo, Area 25',
    locationSource: null,
    locationAccuracyMetres: null,
    locationCapturedAt: null,
    locationConfirmedAt: null,
  })
  await expect(legacyDialog).not.toBeVisible()

  await ownerPage.getByRole('button', { name: 'Edit workplace' }).click()
  const reconfirmDialog = ownerPage.getByRole('dialog')
  await reconfirmDialog.getByRole('button', { name: 'Reconfirm existing location' }).click()
  await reconfirmDialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  const reconfirm = ownerPage.waitForResponse(
    (res) => res.url().endsWith(`/workplaces/${manualWorkplace.id}`) && res.request().method() === 'PUT',
  )
  await reconfirmDialog.getByRole('button', { name: 'Save workplace' }).click()
  const reconfirmed = await (await reconfirm).json()
  expect(reconfirmed).toMatchObject({
    locationSource: 'MANUAL_MAP',
    locationAccuracyMetres: null,
    locationCapturedAt: null,
  })
  expect(reconfirmed.locationConfirmedAt).toBeTruthy()
  expect(sql(`select location_source from workplaces where id='${manualWorkplace.id}'`)).toBe(
    'MANUAL_MAP',
  )

  // A boundary or coordinate change must be explicitly reconfirmed. A name-only
  // change was already accepted above without touching the legacy provenance.
  await ownerPage.getByRole('button', { name: 'Edit workplace' }).click()
  const boundaryDialog = ownerPage.getByRole('dialog')
  await boundaryDialog.getByLabel('Allowed radius (metres)').fill('75')
  await boundaryDialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(
    boundaryDialog.getByText('Review and confirm the workplace location and boundary before saving.'),
  ).toBeVisible()
  await boundaryDialog.getByText('Enter coordinates manually').click()
  await boundaryDialog.getByLabel('Latitude', { exact: true }).fill('-13.90001')
  await boundaryDialog.getByLabel('Longitude', { exact: true }).fill('33.79001')
  await boundaryDialog.getByRole('button', { name: 'Review coordinates' }).click()
  await boundaryDialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  const boundaryUpdate = ownerPage.waitForResponse(
    (res) => res.url().endsWith(`/workplaces/${manualWorkplace.id}`) && res.request().method() === 'PUT',
  )
  await boundaryDialog.getByRole('button', { name: 'Save workplace' }).click()
  const boundaryUpdated = await (await boundaryUpdate).json()
  expect(boundaryUpdated).toMatchObject({
    latitude: -13.90001,
    longitude: 33.79001,
    radiusMeters: 75,
    locationSource: 'MANUAL_MAP',
  })
  expect(Date.parse(boundaryUpdated.locationConfirmedAt)).toBeGreaterThan(
    Date.parse(reconfirmed.locationConfirmedAt),
  )

  // A failed reconfirmation must leave the server-saved pin visible rather than
  // presenting the staged candidate as if it had replaced it.
  await ownerPage.getByRole('button', { name: 'Edit workplace' }).click()
  const failedDialog = ownerPage.getByRole('dialog')
  await failedDialog.getByLabel('Allowed radius (metres)').fill('85')
  await failedDialog.getByRole('button', { name: 'Review existing pin for a boundary change' }).click()
  await failedDialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  const workplacePut = `**/api/v1/organisations/${orgSlug}/workplaces/${manualWorkplace.id}`
  await ownerPage.route(workplacePut, (route) =>
    route.fulfill({
      status: 500,
      json: { success: false, error: { code: 'internal', message: 'Simulated failure' } },
    }),
  )
  await failedDialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(failedDialog.getByRole('alert')).toBeVisible()
  await expect(failedDialog.getByText(/around -13\.90001, 33\.79001/)).toBeVisible()
  await ownerPage.unroute(workplacePut)
  await failedDialog.getByRole('button', { name: 'Review existing pin for a boundary change' }).click()
  await failedDialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  const retriedBoundary = ownerPage.waitForResponse(
    (res) => res.url().endsWith(`/workplaces/${manualWorkplace.id}`) && res.request().method() === 'PUT',
  )
  await failedDialog.getByRole('button', { name: 'Save workplace' }).click()
  expect(await (await retriedBoundary).json()).toMatchObject({ radiusMeters: 85 })

  // Open Main Gate detail and rotate PIN so we have a fresh verified 5-digit PIN
  await ownerPage.goto(`/workspace/${orgSlug}/workplaces`)
  await ownerPage.getByRole('link', { name: 'Main Gate' }).click()
  await ownerPage.route('**/styles/positron*', (route) => route.fulfill({
    json: { version: 8, sources: {}, layers: [
      { id: 'base', type: 'background', paint: { 'background-color': '#fff' } },
    ] },
  }))
  await ownerPage.getByRole('button', { name: 'View map' }).click()
  await expect(ownerPage.locator('.map canvas')).toBeVisible()
  await ownerPage.getByRole('button', { name: 'Hide map' }).click()
  await ownerPage.getByText('Manage workplace PIN').click()
  // On reload/ordinary GET, PIN must NOT be fabricated
  await expect(ownerPage.getByText('Workplace PIN is hidden after creation')).toBeVisible()
  await ownerPage.getByRole('button', { name: 'Regenerate PIN' }).click()
  await ownerPage.getByRole('dialog').getByRole('button', { name: 'Regenerate PIN' }).click()
  const pinMatch = (await ownerPage.getByText(/Current PIN:/).textContent())?.match(/(\d{5})/)
  expect(pinMatch?.[1]).toMatch(/^\d{5}$/)
  const workplacePin = pinMatch![1]
  await ownerPage.reload()
  await ownerPage.getByText('Manage workplace PIN').click()
  await ownerPage.getByLabel('Account password').fill(password)
  await ownerPage.getByRole('button', { name: 'Show PIN' }).click()
  await expect(ownerPage.getByText(/Current PIN:/)).toContainText(workplacePin)
  await ownerPage.getByRole('button', { name: 'Hide PIN' }).click()
  await expect(ownerPage.getByText(/Current PIN:/)).toHaveCount(0)
  await ownerPage.getByRole('link', { name: 'Back to workplaces' }).click()
  await expect(ownerPage).toHaveURL(/\/workplaces$/)

  // Create Supervisor assigned to Main Gate
  await ownerPage.goto(`/workspace/${orgSlug}/employees`)
  await ownerPage.getByRole('button', { name: 'Add employee' }).click()
  const empDialog = ownerPage.getByRole('dialog')
  await empDialog.getByLabel('Full name').fill('Kondwani Nyirenda')
  await empDialog.getByLabel('Email address').fill(supervisorEmail)
  await empDialog.getByLabel('Position').fill('Floor Supervisor')
  await empDialog.locator('select[name="workplaceId"]').selectOption({ label: 'Main Gate' })
  await empDialog.locator('select[name="scheduleId"]').selectOption({ label: 'All-week Day Shift' })
  await empDialog.locator('select[name="role"]').selectOption('supervisor')
  await empDialog.getByRole('button', { name: 'Create invitation' }).click()
  await expect(empDialog.getByText('Kondwani Nyirenda has been saved.')).toBeVisible()
  await empDialog.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(empDialog).not.toBeVisible()

  /* ── 4. Employee invitation -> GPS/PIN/QR clock-in & out -> offline -> correction ── */
  const empInvitePath = await waitForEmailLink(request, employeeEmail, '/invitation')
  const empContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ['geolocation'],
    geolocation: { latitude: 0, longitude: 0, accuracy: 10 },
  })
  const empPage = await empContext.newPage()

  await empPage.goto(empInvitePath)
  await expect(empPage.getByText(`Thandiwe Phiri, join ${orgName}`)).toBeVisible()
  // Preview is read-only: opening the same link again must still show the form.
  const secondPreview = await empContext.newPage()
  await secondPreview.goto(empInvitePath)
  await expect(secondPreview.getByText(`Thandiwe Phiri, join ${orgName}`)).toBeVisible()
  await secondPreview.close()
  await empPage.getByLabel('New password').fill(password)
  await empPage.getByRole('button', { name: 'Continue' }).click()
  await expect(empPage.getByText('Your account is ready')).toBeVisible()

  await empPage.goto('/sign-in')
  await empPage.getByLabel('Email address').fill(employeeEmail)
  await empPage.getByLabel('Password').fill(password)
  await empPage.getByRole('button', { name: 'Sign in' }).click()
  await expect(empPage).toHaveURL(/\/employee\/home$/)
  await noHorizontalOverflow(empPage)

  // Employee cannot access manager workspace
  await empPage.goto(`/workspace/${orgSlug}/dashboard`)
  await expect(empPage.getByRole('heading', { name: 'Access is restricted' })).toBeVisible()

  const cdp = await empContext.newCDPSession(empPage)
  await cdp.send('WebAuthn.enable')
  const authenticatorOptions = {
    protocol: 'ctap2' as const, transport: 'internal' as const, hasUserVerification: true,
    hasResidentKey: true, isUserVerified: true, automaticPresenceSimulation: true,
  }
  const firstDevice = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: authenticatorOptions })
  await ownerPage.goto(`/workspace/${orgSlug}/settings`)
  const security = ownerPage.locator('.panel').filter({ has: ownerPage.getByRole('heading', { name: 'Attendance security', exact: true }) })
  async function setPolicy(policy: string) {
    await security.getByLabel('Personal verification policy').selectOption(policy)
    const saved = ownerPage.waitForResponse(res => res.url().endsWith('/attendance/security/policy') && res.request().method() === 'PUT')
    await security.getByRole('button', { name: 'Save attendance policy' }).click()
    expect((await saved).status()).toBe(200)
  }
  async function review(decision: string) {
    await ownerPage.reload()
    await security.getByRole('button', { name: decision }).click()
    await ownerPage.getByRole('dialog').getByRole('button', { name: decision }).click()
    await expect(ownerPage.getByRole('dialog')).not.toBeVisible()
  }
  async function issueRegistrationCode(action: string) {
    await ownerPage.reload()
    const employeeRow = ownerPage.locator('.review-table tbody tr').filter({ hasText: 'Thandiwe Phiri' })
    await employeeRow.getByRole('button', { name: action }).click()
    const dialog = ownerPage.getByRole('dialog').last()
    await dialog.getByLabel(/I verified Thandiwe Phiri.s identity in person/).check()
    const response = ownerPage.waitForResponse(res =>
      res.url().endsWith(`/attendance/security/employees/${employeeId}/registration-code`) &&
      res.request().method() === 'POST')
    await dialog.getByRole('button', { name: 'Generate one-time code' }).click()
    const issued = await response
    expect(issued.status()).toBe(201)
    return (await dialog.locator('output').textContent())!.trim()
  }
  async function completeDeviceSetup(registrationCode: string, replacement = false) {
    await empPage.goto('/employee/home')
    if (replacement) await empPage.getByRole('link', { name: 'Device', exact: true }).click()
    else await empPage.getByRole('link', { name: 'Open device setup', exact: true }).click()
    await expect(empPage).toHaveURL(/\/employee\/device-setup$/)
    await expect(empPage.getByLabel('One-time registration code')).toBeVisible()
    if (!replacement) {
      await empPage.getByLabel('One-time registration code').fill('A'.repeat(22))
      const invalid = empPage.waitForResponse(res =>
        res.url().endsWith('/attendance/security/registration/options') && res.request().method() === 'POST',
      )
      await empPage.getByRole('button', { name: 'Verify attendance device' }).click()
      const response = await invalid
      expect(response.status()).toBe(403)
      expect((await response.json()).error.code).toBe('INVALID_REGISTRATION_CODE')
      await expect(empPage.getByRole('alert').filter({ hasText: /may have expired.*fresh code/ })).toBeVisible()
    }
    await empPage.getByLabel('One-time registration code').fill(registrationCode)
    const options = empPage.waitForResponse(res =>
      res.url().endsWith('/attendance/security/registration/options') && res.request().method() === 'POST',
    )
    const registered = empPage.waitForResponse(res =>
      res.url().endsWith('/attendance/security/registration') && res.request().method() === 'POST',
    )
    await empPage.getByRole('button', { name: 'Verify attendance device' }).click()
    expect((await options).status()).toBe(201)
    const verification = await registered
    expect(verification.status()).toBe(201)
    const credential = await verification.json()
    expect(credential).toMatchObject({ status: 'pending', attendanceDeviceId: expect.stringMatching(/^NTW-/) })
    await expect(empPage.getByRole('main')).not.toContainText(credential.attendanceDeviceId)
    await expect(empPage.getByRole('main')).not.toContainText(credential.id)
    if (replacement) {
      await expect(empPage.getByText(/A replacement device is waiting for employer approval/)).toBeVisible()
      await expect(empPage.getByRole('heading', { name: 'Device registered', exact: true })).toBeVisible()
      const state = await empContext.request.get(`/api/v1/organisations/${orgSlug}/attendance/security/status`)
      expect(state.ok()).toBe(true)
      expect(await state.json()).toMatchObject({
        detail: 'pending_approval',
        canClockInWithDevice: true,
      })
      expect(sql(`select count(*) from personal_credentials where employee_id='${employeeId}' and status='approved'`)).toBe('1')
    } else {
      await expect(empPage.getByRole('heading', { name: 'Registration pending', exact: true })).toBeVisible()
    }
    // Device references remain available to the employer, never in the employee PWA.
    await ownerPage.reload()
    const reviewRow = ownerPage.locator('.review-table tbody tr').filter({ hasText: credential.attendanceDeviceId })
    await expect(reviewRow).toHaveCount(1)
    await expect(reviewRow.getByText(credential.attendanceDeviceId, { exact: true })).toBeVisible()
    await expect(reviewRow.getByRole('button', { name: 'Approve registration' })).toBeVisible()
  }
  // Phase 41 checks shift eligibility before GPS validation. Exercise the
  // rejection/receipt cases against an eligible, not-yet-completed shift,
  // then enable required WebAuthn for the real clock-in/out journey.
  await setPolicy('optional')
  // Exercise the current receipt contract directly: fresh single fix, exact
  // accuracy and device capture time, business rejections inside HTTP 201,
  // receipt lookup by request id, and idempotent retry of an identical payload.
  const attendanceHeaders = {
    origin: FRONTEND_URL,
    'x-nthawi-request': '1',
    'x-nthawi-client': CLIENT_REVISION,
  }
  const freshLocation = (
    overrides: Partial<{
      latitude: number
      longitude: number
      accuracyMetres: number
      capturedAt: string
    }> = {},
  ) => ({
    latitude: -13.98312,
    longitude: 33.77418,
    accuracyMetres: 8,
    capturedAt: new Date().toISOString(),
    ...overrides,
  })
  const attempt = (location = freshLocation(), clientRequestId = randomUUID()) => ({
    clientRequestId,
    action: 'CHECK_IN',
    credential: { method: 'PIN', workplaceId: workplace.id, pin: workplacePin },
    location,
  })
  async function submitAttempt(body: ReturnType<typeof attempt>) {
    const res = await empContext.request.post(
      `/api/v1/organisations/${orgSlug}/attendance/attempts`,
      { headers: attendanceHeaders, data: body },
    )
    expect(res.status()).toBe(201)
    return (await res.json()) as {
      success: boolean
      attemptId: string
      verificationStatus: string
      error?: { code: string; detail?: string; canRetry: boolean; canRequestCorrection: boolean }
    }
  }

  const overLimit = await submitAttempt(attempt(freshLocation({ accuracyMetres: 60 })))
  expect(overLimit).toMatchObject({
    success: false,
    verificationStatus: 'REVIEW_REQUIRED',
    error: { code: 'low_accuracy', detail: 'uncertainty_over_limit', canRetry: true },
  })
  const overlap = await submitAttempt(
    attempt(freshLocation({ latitude: -13.98202, accuracyMetres: 50 })),
  )
  expect(overlap).toMatchObject({
    success: false,
    verificationStatus: 'REVIEW_REQUIRED',
    error: { code: 'low_accuracy', detail: 'boundary_overlap', canRetry: true },
  })
  const outside = await submitAttempt(
    attempt(freshLocation({ latitude: 0, longitude: 0, accuracyMetres: 10 })),
  )
  expect(outside).toMatchObject({
    success: false,
    verificationStatus: 'REJECTED',
    error: { code: 'outside_boundary' },
  })

  const staleId = randomUUID()
  const staleBody = attempt(
    freshLocation({ capturedAt: new Date(Date.now() - 180_000).toISOString() }),
    staleId,
  )
  const stale = await submitAttempt(staleBody)
  expect(stale).toMatchObject({
    success: false,
    verificationStatus: 'REVIEW_REQUIRED',
    error: { code: 'stale_location', canRetry: true },
  })
  const retried = await submitAttempt(staleBody)
  expect(retried.attemptId).toBe(stale.attemptId)
  const recovered = await empContext.request.get(
    `/api/v1/organisations/${orgSlug}/attendance/attempts/by-request/${staleId}`,
    { headers: attendanceHeaders },
  )
  expect(recovered.status()).toBe(200)
  expect(await recovered.json()).toEqual(stale)
  expect(
    sql(`select count(*) from attendance_attempts where client_request_id='${staleId}'`),
  ).toBe('1')

  // A legacy placeholder is not usable for attendance; the receipt is a review
  // outcome with canRetry=false, and the UI must direct the employee to an admin.
  sql(`update workplaces set latitude=0, longitude=0, location_source=null,
    location_accuracy_metres=null, location_captured_at=null,
    location_confirmed_at=null, location_confirmed_by=null
    where id='${workplace.id}'`)
  try {
    const invalidConfiguration = await submitAttempt(attempt(freshLocation()))
    expect(invalidConfiguration).toMatchObject({
      success: false,
      verificationStatus: 'REVIEW_REQUIRED',
      error: {
        code: 'invalid_workplace_configuration',
        canRetry: false,
        canRequestCorrection: true,
      },
    })
  } finally {
    // Restore the row so the remaining supervisor/report journey sees a valid site.
    const quoted = (value: string | null | undefined) => (value == null ? 'null' : `'${value}'`)
    sql(`update workplaces set latitude=${workplace.latitude}, longitude=${workplace.longitude},
      radius_metres=${workplace.radiusMeters}, max_accuracy_metres=${workplace.maxAccuracyMetres ?? 50},
      location_source=${quoted(workplace.locationSource)},
      location_accuracy_metres=${workplace.locationAccuracyMetres ?? 'null'},
      location_captured_at=${quoted(workplace.locationCapturedAt)},
      location_confirmed_at=${quoted(workplace.locationConfirmedAt)},
      location_confirmed_by=${quoted(workplace.locationConfirmedBy)}
      where id='${workplace.id}'`)
  }

  // This scenario exercises the employer-issued code path and replacement.
  await security.getByLabel('First device registration').selectOption('supervised')
  await setPolicy('required_non_backup')
  const myContext = await empContext.request.get(`/api/v1/organisations/${orgSlug}/attendance/me/today`)
  expect(myContext.ok()).toBe(true)
  expect(await myContext.json()).toMatchObject({
    employee: { attendanceReady: false, attendanceRegistrationState: 'not_registered' },
    scheduleDay: { isRestDay: false },
  })
  await empPage.goto('/employee/home')
  await expect(empPage.getByRole('region', { name: 'Your shift' })).toContainText('12:00 AM – 11:59 PM')
  await empPage.getByRole('link', { name: 'Open device setup', exact: true }).click()
  await expect(empPage.getByText(/Ask your employer to verify your identity/)).toBeVisible()
  await expect(empPage.getByLabel('One-time registration code')).toHaveCount(0)
  await empPage.goto('/employee/clock')
  await expect(empPage.getByRole('link', { name: 'Open device setup' })).toBeVisible()
  await expect(empPage.getByRole('button', { name: 'Open camera' })).toHaveCount(0)
  const firstRegistrationCode = await issueRegistrationCode('Register attendance device')
  await completeDeviceSetup(firstRegistrationCode)
  await empPage.goto('/employee/home')
  await expect(empPage.getByText('Registration pending. Awaiting employer approval.')).toBeVisible()
  await expect(empPage.getByRole('link', { name: 'Open device setup' })).toHaveCount(0)
  await empPage.goto('/employee/clock')
  await expect(empPage.locator('.readiness')).toContainText('Your registration is awaiting employer approval.')
  await expect(empPage.getByRole('button', { name: 'Enter PIN' })).toHaveCount(0)
  const assertionOptionsPath = `/api/v1/organisations/${orgSlug}/attendance/security/assertion/options`
  const requestOptions = () => empContext.request.post(assertionOptionsPath, {
    headers: { origin: FRONTEND_URL, 'x-nthawi-request': '1', 'x-nthawi-client': CLIENT_REVISION },
    data: {
      action: 'CHECK_IN', clientRequestId: randomUUID(),
      credential: { method: 'PIN', workplaceId: workplace.id, pin: workplacePin },
      location: { latitude: -13.98312, longitude: 33.77418, accuracyMetres: 8, capturedAt: new Date().toISOString() },
    },
  })
  const pendingOptions = await requestOptions()
  expect(pendingOptions.ok()).toBe(false)
  expect((await pendingOptions.json()).error.code).toBe('CREDENTIAL_PENDING')
  await review('Approve registration')
  await empPage.goto('/employee/home')
  await expect(empPage.getByText('Device registered.')).toBeVisible()
  await expect(empPage.getByRole('main')).not.toContainText(/Attendance ID|Device ID|NTW-/)
  await expect(empPage.getByRole('link', { name: 'Open device setup' })).toHaveCount(0)
  await empContext.setGeolocation({ latitude: 0, longitude: 0, accuracy: 10 })
  await empPage.getByRole('link', { name: 'Clock in' }).click()
  await expect(empPage.getByText('Device registered.')).toBeVisible()
  await expect(empPage.getByText('Location verified.')).toBeVisible()
  const verifiedActions: string[] = []
  empPage.on('request', req => {
    if (req.url().endsWith('/attendance/attempts') && req.method() === 'POST') {
      const body = req.postDataJSON()
      if (body.assertion?.signature) verifiedActions.push(body.action)
    }
  })
  // The same approved device signs the rejected PIN and both recorded shift events.
  await empPage.getByRole('button', { name: 'Enter PIN' }).click()
  await empPage.getByLabel('Workplace PIN').fill(workplacePin)
  const outsidePinResponse = empPage.waitForResponse(res => res.url().endsWith('/attendance/attempts') && res.request().method() === 'POST')
  await empPage.getByRole('button', { name: 'Check in with PIN' }).click()
  const rejected = await outsidePinResponse
  expect(rejected.status()).toBe(201)
  expect(await rejected.json()).toMatchObject({ success: false, error: { code: 'outside_boundary' } })
  await expect(empPage.getByRole('main').getByRole('alert')).toContainText('outside the permitted workplace boundary')

  // Move inside the geofence before reloading /employee/clock so mount-time acquisition captures the site coordinates.
  await empContext.setGeolocation({ latitude: -13.98312, longitude: 33.77418, accuracy: 8 })
  await empContext.addInitScript(
    ({ image }) => {
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        value: async () => {
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = 480
          const frame = new Image()
          frame.src = image
          await frame.decode()
          const stream = canvas.captureStream(5)
          const paint = () => canvas.getContext('2d')!.drawImage(frame, 0, 0, 480, 480)
          paint()
          const timer = setInterval(() => {
            if (stream.active) paint()
            else clearInterval(timer)
          }, 150)
          return stream
        },
      })
    },
    { image: qrDataUrl! },
  )
  await empPage.reload()
  await expect(empPage.getByText('Location verified.')).toBeVisible()
  const qrCheckInResponse = empPage.waitForResponse(
    res => res.url().endsWith('/attendance/attempts') && res.request().method() === 'POST',
  )
  await empPage.getByRole('button', { name: 'Open camera' }).click()
  const qrAttempt = await qrCheckInResponse
  expect(qrAttempt.status()).toBe(201)
  const qrReceipt = await qrAttempt.json()
  const requestId = qrAttempt.request().postDataJSON().clientRequestId
  expect(sql(`select count(*) from attendance_attempts where employee_id='${employeeId}'
    and client_request_id='${requestId}' and check_in_started_at is not null
    and check_in_started_at <= server_received_at`)).toBe('1')
  expect(qrReceipt).toMatchObject({
    success: true,
    data: {
      action: 'CHECK_IN',
      method: 'QR',
      verificationStatus: 'ACCEPTED',
      workplace: { name: 'Main Gate' },
      record: { workplaceId: workplace.id },
    },
  })
  expect(qrReceipt.data.attemptId).toMatch(/^[a-f0-9-]{36}$/)
  expect(qrReceipt.data.distanceMetres).toBeLessThan(150)
  await expect(empPage.getByRole('heading', { name: 'Check-in recorded' })).toBeVisible()
  expect(sql(`select verification_result from attendance_attempts where id='${qrReceipt.data.attemptId}'`)).toBe('ACCEPTED')

  // Clock out with PIN inside boundary
  await empPage.getByRole('link', { name: 'Back to home' }).click()
  await empContext.setGeolocation({ latitude: -13.98312, longitude: 33.77418, accuracy: 8 })
  await empPage.getByRole('link', { name: 'Clock out', exact: true }).click()
  await expect(empPage.getByText('Location verified.')).toBeVisible()
  await empPage.getByRole('button', { name: 'Enter PIN' }).click()
  await empPage.getByLabel('Workplace PIN').fill(workplacePin)
  // Lose only the browser's checkout response after the real API commits the signed attempt.
  let checkoutRequestId = ''
  await empPage.route('**/attendance/attempts', async route => {
    checkoutRequestId = route.request().postDataJSON().clientRequestId
    const receipt = await route.fetch()
    expect(receipt.status()).toBe(201)
    expect((await receipt.json()).success).toBe(true)
    await route.abort('failed')
  }, { times: 1 })
  await empPage.getByRole('button', { name: 'Check out with PIN' }).click()
  await expect(empPage.getByRole('heading', { name: 'Check-out recorded' })).toBeVisible()
  await expect(empPage.getByText('Gross elapsed hours:')).toBeVisible()
  expect(verifiedActions).toEqual(['CHECK_IN', 'CHECK_IN', 'CHECK_OUT'])
  expect(checkoutRequestId).toMatch(/^[a-f0-9-]{36}$/)
  expect(sql(`select count(*) from attendance_attempts where client_request_id='${checkoutRequestId}'`)).toBe('1')
  await empPage.getByRole('link', { name: 'Back to home' }).click()
  await expect(empPage.getByRole('link', { name: 'View completed shift' })).toBeVisible()
  await cdp.send('WebAuthn.removeVirtualAuthenticator', firstDevice)
  const replacementDevice = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: authenticatorOptions })
  await empPage.goto('/employee/device-setup')
  const replacementRequest = empPage.waitForResponse(res =>
    res.url().endsWith('/attendance/security/replacement-requests') && res.request().method() === 'POST')
  await empPage.getByRole('button', { name: 'Request a replacement' }).click()
  expect((await replacementRequest).status()).toBe(204)
  const replacementCode = await issueRegistrationCode('Authorise replacement device')
  await completeDeviceSetup(replacementCode, true)
  await review('Approve registration')
  await empPage.goto('/employee/clock')
  await expect(empPage.getByText('Device registered.')).toBeVisible()
  expect(sql(`select count(*) from personal_credentials where employee_id='${employeeId}' and status='revoked'`)).toBe('1')
  await review('Revoke credential')
  await empPage.reload()
  expect(sql(`select count(*) from personal_credentials where employee_id='${employeeId}' and status='revoked'`)).toBe('2')
  const revokedOptions = await requestOptions()
  expect(revokedOptions.ok()).toBe(false)
  expect((await revokedOptions.json()).error.code).toBe('CREDENTIAL_REVOKED')
  await cdp.send('WebAuthn.removeVirtualAuthenticator', replacementDevice)
  // Continue the remaining correction/report journey under optional device policy.
  await setPolicy('optional')

  // A completed shift must not be checked in again, even after the
  // organisation returns to its optional device policy.
  const duplicate = await submitAttempt(attempt())
  expect(duplicate).toMatchObject({ success: false, error: { code: 'duplicate_check_in' } })

  // Submit a correction request from history
  await empPage.getByRole('link', { name: 'History and corrections →' }).click()
  await noHorizontalOverflow(empPage)
  await empPage.getByRole('button', { name: 'Request correction' }).click()
  const blantyreNowParts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Africa/Blantyre',
  })
    .format(new Date())
    .split(':')
  const nowMinutes = Number(blantyreNowParts[0]) * 60 + Number(blantyreNowParts[1])
  const fmtMinutes = (total: number) =>
    `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  const proposedIn = fmtMinutes(Math.max(0, nowMinutes - 15))
  const proposedOut = fmtMinutes(nowMinutes)
  await empPage.getByLabel('Correction type').selectOption('incorrect_record')
  await empPage.getByLabel('Proposed check-in (optional)').fill(proposedIn)
  await empPage.getByLabel('Proposed check-out (optional)').fill(proposedOut)
  await empPage.getByLabel('Reason').fill('Stayed late locking the shop entrance.')
  await empPage.getByRole('button', { name: 'Submit for review' }).click()
  const empReqCard = empPage
    .locator('.request')
    .filter({ hasText: 'Stayed late locking the shop entrance.' })
  await empReqCard.locator('summary').click()
  await expect(empPage.getByText('Stayed late locking the shop entrance.')).toBeVisible()

  // Offline draft check: ensure NO PIN, QR, or coordinates in localStorage
  await empContext.setOffline(true)
  await empPage.evaluate(() => {
    localStorage.setItem(
      'nthawi.pending:test-offline',
      JSON.stringify({ at: new Date().toISOString(), date: '2026-12-01', time: '08:00', action: 'check_in' }),
    )
  })
  const draftCheck = await empPage.evaluate(() => localStorage.getItem('nthawi.pending:test-offline') ?? '')
  expect(draftCheck).not.toContain(workplacePin)
  expect(draftCheck).not.toContain('-13.98')
  await empPage.evaluate(() => localStorage.removeItem('nthawi.pending:test-offline'))
  await empContext.setOffline(false)

  /* ── 5. Supervisor invitation -> workplace scoping -> correction review ── */
  const supInvitePath = await waitForEmailLink(request, supervisorEmail, '/invitation')
  const supContext = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const supPage = await supContext.newPage()

  await supPage.goto(supInvitePath)
  await supPage.getByLabel('New password').fill(password)
  await supPage.getByRole('button', { name: 'Continue' }).click()
  await expect(supPage.getByText('Your account is ready')).toBeVisible()

  await supPage.goto('/sign-in')
  await supPage.getByLabel('Email address').fill(supervisorEmail)
  await supPage.getByLabel('Password').fill(password)
  await supPage.getByRole('button', { name: 'Sign in' }).click()
  await expect(supPage.getByRole('heading', { name: 'Supervisor overview' })).toBeVisible()
  // Neither the dashboard filters nor its search reach a workplace outside the
  // supervisor's scope; the assigned workplace stays reachable through both.
  const supFilters = supPage.getByRole('group', { name: 'Dashboard filters' })
  await supFilters.getByRole('button', { name: /^Filters/ }).click()
  const supPanel = supPage.getByRole('dialog', { name: 'Filters' })
  const supWorkplace = supPanel.getByRole('combobox', { name: 'Workplace', exact: true })
  await expect(supWorkplace).toContainText('Main Gate')
  await expect(supWorkplace).not.toContainText('Kanengo Annex')
  await supPanel.getByRole('button', { name: 'Close filters' }).click()
  const supSearch = supFilters.getByRole('combobox', { name: 'Search employees or workplaces' })
  const supMatches = supPage.getByRole('listbox', { name: 'Matching employees and workplaces' })
  await supSearch.fill('Main Gate')
  await expect(supMatches.getByRole('option', { name: /Main Gate/ })).toHaveCount(1)
  await supSearch.fill('Kanengo')
  await expect(supMatches.getByRole('option', { name: /Kanengo Annex/ })).toHaveCount(0)
  await supSearch.fill('')

  // Supervisor blocked from owner-only sections
  await supPage.goto(`/workspace/${orgSlug}/settings`)
  await expect(supPage.getByRole('heading', { name: 'Access is restricted' })).toBeVisible()

  // Supervisor approves employee correction request
  await supPage.goto(`/workspace/${orgSlug}/attendance/corrections`)
  const reqCard = supPage.locator('.request').filter({ hasText: 'Stayed late locking' })
  await reqCard.locator('summary').click()
  await expect(reqCard.locator('ol')).toContainText('Thandiwe Phiri')
  await expect(reqCard.locator('ol')).not.toContainText(/[a-f0-9]{8}-[a-f0-9-]{27}/i)
  await reqCard.getByRole('button', { name: 'Review request' }).click()
  await supPage.getByRole('combobox', { name: 'Decision', exact: true }).selectOption('approved')
  await supPage.getByRole('button', { name: 'Record decision' }).click()
  await expect(reqCard.locator('summary')).toContainText('Approved')

  /* ── 6. Owner reports, direct CSV export, stored export 503, audit, notifications, payments ── */
  await ownerPage.goto(`/workspace/${orgSlug}/reports`)
  const csvDownload = ownerPage.waitForEvent('download')
  await ownerPage.getByRole('button', { name: 'Direct CSV download ↓' }).click()
  expect((await csvDownload).suggestedFilename()).toBe('attendance.csv')

  await ownerPage.getByRole('button', { name: 'Create stored export' }).click()
  await expect(ownerPage.getByRole('main').getByRole('alert')).toBeVisible()

  await ownerPage.goto(`/workspace/${orgSlug}/notifications`)
  await expect(ownerPage.getByRole('heading', { name: 'Notifications' })).toBeVisible()

  await ownerPage.goto(`/workspace/${orgSlug}/settings`)
  await expect(ownerPage.getByRole('heading', { name: 'Settings' })).toBeVisible()
  const audit = ownerPage.locator('.panel').filter({ has: ownerPage.getByRole('heading', { name: 'Audit log', exact: true }) })
  const auditPages: string[][] = []
  const nextPage = audit.getByRole('button', { name: 'Next' })
  do {
    auditPages.push(await audit.locator('tbody td:nth-child(2)').allTextContents())
    if (!(await nextPage.isEnabled())) break
    await nextPage.click()
  } while (auditPages.length < 10)
  expect(auditPages.length).toBeGreaterThan(1)
  expect(auditPages.flat()).toEqual(expect.arrayContaining([
    'workplace.updated', 'workplace.created', 'credential.approved', 'credential.revoked_on_replacement',
  ]))

  await ownerPage.goto(`/workspace/${orgSlug}/subscription`)
  await ownerPage.getByRole('button', { name: 'Submit payment reference' }).click()
  await ownerPage.getByLabel('Transaction reference').fill(`REF-${suffix}`)
  await ownerPage.getByRole('button', { name: 'Submit for confirmation' }).click()
  await expect(ownerPage.getByRole('row').filter({ hasText: `REF-${suffix}` })).toContainText(
    'Awaiting confirmation',
  )

  /* ── 7. Password reset, profile edit, logout, and account deactivation ── */
  await empPage.goto('/forgot-password')
  await empPage.getByLabel('Email address').fill(employeeEmail)
  await empPage.getByRole('button', { name: 'Send recovery link' }).click()
  const resetPath = await waitForEmailLink(request, employeeEmail, '/reset-password')
  await empPage.goto(resetPath)
  await expect(empPage).toHaveURL(/\/reset-password$/)
  await empPage.getByLabel('New password').fill(newEmpPassword)
  await empPage.getByRole('button', { name: 'Continue' }).click()
  await expect(empPage.getByText('Your account is ready')).toBeVisible()

  await empPage.goto('/sign-in')
  await empPage.getByLabel('Email address').fill(employeeEmail)
  await empPage.getByLabel('Password').fill(newEmpPassword)
  await empPage.getByRole('button', { name: 'Sign in' }).click()
  await expect(empPage).toHaveURL(/\/employee\/home$/)

  // The employee Profile tab contains only Sign out.
  await empPage.goto('/employee/profile')
  const profile = empPage.locator('main#content')
  await expect(profile.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await expect(profile.getByRole('button')).toHaveCount(1)
  await expect(profile.getByText(/owner|supervisor|platform|switch dashboard/i)).toHaveCount(0)

  await profile.getByRole('button', { name: 'Sign out' }).click()
  await expect(empPage).toHaveURL(/\/sign-in$/)

  // The server session is revoked by sign-out.
  const postSignoutMe = await empContext.request.get('/api/v1/auth/me')
  expect(postSignoutMe.status()).toBe(401)

  // Renew on a real foreground interaction. Signing out offline must not
  // leave this renewed session usable after the browser comes back online.
  await empPage.getByLabel('Email address').fill(employeeEmail)
  await empPage.getByLabel('Password').fill(newEmpPassword)
  await empPage.getByRole('button', { name: 'Sign in' }).click()
  await expect(empPage).toHaveURL(/\/employee\/home$/)
  await empPage.goto('/employee/profile')
  await expect(profile.getByRole('button', { name: 'Sign out' })).toBeVisible()
  const renewed = empPage.waitForResponse(r => r.url().endsWith('/auth/renew'))
  await empPage.keyboard.press('Tab')
  expect((await renewed).status()).toBe(204)
  const activeSessions = () => Number(sql(`select count(*) from sessions s join users u on s.user_id=u.id
    where u.email='${employeeEmail}' and s.revoked_at is null and s.expires_at>now()`))
  expect(activeSessions()).toBe(1)
  await empContext.setOffline(true)
  await profile.getByRole('button', { name: 'Sign out' }).click()
  await expect(empPage.getByText(/Signed out on this device/)).toBeVisible()
  expect(activeSessions()).toBe(1)
  const revoked = empPage.waitForResponse(r => r.url().endsWith('/auth/logout'))
  await empContext.setOffline(false)
  expect((await revoked).status()).toBe(204)
  await expect(empPage).toHaveURL(/\/sign-in$/)
  expect(activeSessions()).toBe(0)
  expect((await empContext.request.get('/api/v1/auth/me')).status()).toBe(401)

  // Deleting the unused site must leave the active site available.
  await ownerPage.goto(`/workspace/${orgSlug}/workplaces`)
  const annex = ownerPage.getByRole('row').filter({ hasText: 'Kanengo Annex' })
  await annex.getByRole('button', { name: 'Delete workplace' }).click()
  await ownerPage.getByRole('dialog').getByRole('button', { name: 'Delete workplace' }).click()
  await expect(annex).toHaveCount(0)
  await ownerPage.reload()
  await expect(ownerPage.getByRole('link', { name: 'Main Gate' })).toBeVisible()
  await expect(annex).toHaveCount(0)

  await ownerContext.close()
  await empContext.close()
  await supContext.close()
})

test('an invited employee registers without a code and the owner reviews the emailed request', async ({ browser, request }) => {
  test.setTimeout(240_000)
  const { newOwner, onboard, acceptInvitation, signIn } = await import('./live-helpers')
  const suffix = randomUUID().slice(0, 12)
  const email = `device-${suffix}@nthawi.test`
  const owner = await newOwner(browser, request, suffix)
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } })
  try {
    await onboard(owner.page, owner.context, { name: 'Grace Phiri', email })
    await owner.page.goto(`/workspace/${owner.slug}/settings`)
    await expect(owner.page.getByLabel('First device registration')).toHaveValue('automatic')
    await owner.page.getByLabel('Personal verification policy').selectOption('required')
    const saved = owner.page.waitForResponse(r => r.url().endsWith('/attendance/security/policy') && r.request().method() === 'PUT')
    await owner.page.getByRole('button', { name: 'Save attendance policy' }).click()
    expect((await saved).status()).toBe(200)

    const page = await phone.newPage()
    const cdp = await phone.newCDPSession(page)
    await cdp.send('WebAuthn.enable')
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: {
      protocol: 'ctap2', transport: 'internal', hasUserVerification: true, hasResidentKey: true,
      isUserVerified: true, automaticPresenceSimulation: true,
    } })
    await acceptInvitation(page, request, email)
    await signIn(page, email, /\/employee\/home$/)
    await page.getByRole('link', { name: 'Register this device', exact: true }).click()
    await expect(page.getByLabel('One-time registration code')).toHaveCount(0)
    await page.getByRole('button', { name: 'Register this device', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Registration pending', exact: true })).toBeVisible()
    const target = `/workspace/${owner.slug}/settings#device-requests`
    await expect.poll(async () => {
      const inbox = await (await request.get(`${MAILPIT_URL}/api/v1/messages`)).json()
      const mail = inbox.messages.find((m: { Subject: string; To: { Address: string }[] }) =>
        m.Subject === 'Nthawi device approval request' && m.To.some(t => t.Address === `owner44-${suffix}@nthawi.test`))
      if (!mail) return ''
      return (await (await request.get(`${MAILPIT_URL}/api/v1/message/${mail.ID}`)).json()).Text
    }, { timeout: 60_000 }).toContain(FRONTEND_URL + target)
    await owner.page.goto('/workspaces')
    await owner.page.goto(target)
    const row = owner.page.locator('.review-table tbody tr').filter({ hasText: 'Grace Phiri' })
    await row.getByRole('button', { name: 'Approve registration' }).click()
    const reviewed = owner.page.waitForResponse(r => r.url().endsWith('/review') && r.request().method() === 'POST')
    await owner.page.getByRole('dialog').getByRole('button', { name: 'Approve registration' }).click()
    expect((await reviewed).status()).toBe(201)
    await page.goto('/employee/home')
    await expect(page.getByText('Device registered.')).toBeVisible()
    await noHorizontalOverflow(page)
  } finally {
    await phone.close()
    await owner.context.close()
  }
})
