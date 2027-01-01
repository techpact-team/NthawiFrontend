import { expect, test, type Page, type Route } from '@playwright/test'
import { captureEvidence } from './release-evidence'
import type { DeviceRegistrationSummary } from '../lib/domain/types'

function json(status: number, body: unknown) {
  return {
    status,
    contentType: 'application/json',
    headers: { 'cache-control': 'no-store' },
    body: JSON.stringify(body),
  }
}

const employeeSession = {
  user: { id: 'usr-1', fullName: 'Thandi Phiri', email: 'thandi@test.mw', phone: null },
  platformAdmin: false,
  memberships: [{ organisationId: 'org-1', organisationSlug: 'chitsime', organisationName: 'Chitsime', role: 'employee', employeeId: 'emp-1', workplaceIds: ['wp-1'] }],
}

const ownerSession = {
  user: { id: 'usr-2', fullName: 'Linda Chirwa', email: 'linda@test.mw', phone: null },
  platformAdmin: false,
  memberships: [{ organisationId: 'org-1', organisationSlug: 'chitsime', organisationName: 'Chitsime', role: 'owner', employeeId: 'emp-2', workplaceIds: ['wp-1'] }],
}

function credential(status: string, id = '10000000-0000-4000-8000-000000000001', employeeId = 'emp-1') {
  return {
    id, employeeId, status, backupEligible: false, backedUp: false,
    createdAt: '2026-12-04T08:00:00.000Z',
    approvedAt: status === 'approved' ? '2026-12-04T08:05:00.000Z' : null,
    approvedBy: status === 'approved' ? 'usr-2' : null,
    lastVerifiedAt: status === 'approved' ? '2026-12-04T09:00:00.000Z' : null,
    revokedAt: status === 'revoked' ? '2026-12-04T09:05:00.000Z' : null,
    revocationReason: status === 'revoked' ? 'lost' : null,
  }
}

const workContext = {
  date: '2026-12-04', records: [], openSession: null,
  organisation: {
    id: 'org-1', slug: 'chitsime', name: 'Chitsime', timezone: 'Africa/Blantyre',
    pinLength: 5, allowPinEntry: true, attendanceSecurity: 'required',
  },
  employee: {
    id: 'emp-1', organisationId: 'org-1', membershipId: 'mem-1', employeeCode: 'E-1',
    fullName: 'Thandi Phiri', email: 'thandi@test.mw', phone: null, position: 'Clerk', role: 'employee',
    employmentStartDate: '2026-11-01', employmentEndDate: null, status: 'active',
    createdAt: '2026-11-01T08:00:00Z', updatedAt: '2026-11-01T08:00:00Z',
    workplaceId: 'wp-1', scheduleId: 'sch-1', supervisedWorkplaceIds: [], replacementRequestedAt: null,
  },
  workplace: {
    id: 'wp-1', name: 'Main Gate', address: 'Area 3, Lilongwe', latitude: -13.98312,
    longitude: 33.77418, allowedRadiusMeters: 100, qrToken: 'q'.repeat(43),
  },
  schedule: {
    id: 'sch-1', name: 'Day Shift', days: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
    startTime: '08:00', endTime: '16:00', graceMinutes: 0, breakMinutes: 0, flexible: false,
  },
}

type RegistrationState = DeviceRegistrationSummary['detail']
type MockCredential = ReturnType<typeof credential> & { attendanceDeviceId?: string }

async function mockEmployeeRoute(
  route: Route,
  path: string,
  credentials: MockCredential[],
  state?: RegistrationState,
  replacementRequestedAt: string | null = null,
  automaticAvailable = false,
) {
  const approved = credentials.find((key) => key.status === 'approved')
  const revoked = credentials.find((key) => key.status === 'revoked')
  const detail: RegistrationState = state ?? (
    credentials.some((key) => key.status === 'pending') ? 'pending_approval'
      : approved ? 'registered_and_approved'
      : revoked ? 'revoked'
      : 'not_registered'
  )
  // Mirror the pinned backend's independent registration progress/readiness
  // contract. An issued code is not an approved device.
  const status: DeviceRegistrationSummary['status'] =
    detail === 'registered_and_approved' ? 'registered'
      : detail === 'pending_registration' || detail === 'pending_approval' ? 'pending'
      : detail === 'revoked' || (detail === 'replacement_required' && !approved && revoked) ? 'revoked'
      : 'required'
  const deviceRegistration: DeviceRegistrationSummary = {
    status,
    automaticAvailable,
    detail,
    policy: 'required',
    deviceRequired: true,
    canClockInWithDevice: Boolean(approved),
    approvedDeviceReference: approved ? approved.attendanceDeviceId ?? approved.id : null,
    revocationReason: status === 'revoked' ? revoked?.revocationReason ?? null : null,
  }
  if (path === '/auth/me') return route.fulfill(json(200, employeeSession))
  if (path === '/organisations/chitsime/attendance/me/today') return route.fulfill(json(200, {
    ...workContext,
    employee: {
      ...workContext.employee,
      attendanceRegistrationState: detail,
      attendanceReady: deviceRegistration.canClockInWithDevice,
      approvedAttendanceDeviceId: deviceRegistration.approvedDeviceReference,
      replacementRequestedAt,
    },
    deviceRegistration,
  }))
  if (path === '/organisations/chitsime/attendance/security/status') return route.fulfill(json(200, deviceRegistration))
  if (path === '/organisations/chitsime/attendance/security/me') return route.fulfill(json(200, credentials))
  if (path === '/organisations/chitsime/attendance/me/history' || path === '/organisations/chitsime/corrections/me') {
    return route.fulfill(json(200, []))
  }
  return route.fulfill(json(200, []))
}

async function mockEmployeeApi(page: Page, credentials: MockCredential[], state?: () => RegistrationState) {
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    return mockEmployeeRoute(route, path, credentials, state?.())
  })
}

test('employee device setup and its status stay inside every target viewport', async ({ page }) => {
  let state: RegistrationState = 'not_registered'
  await mockEmployeeApi(page, [], () => state)
  await page.goto('/employee/device-setup')
  await expect(page.getByRole('heading', { name: 'Set up your attendance device' })).toBeVisible()
  await expect(page.getByText(/Ask your employer to verify your identity/)).toBeVisible()
  await expect(page.getByLabel('One-time registration code')).toHaveCount(0)
  // Simulate the employer authorizing a real registration grant.
  state = 'pending_registration'
  await page.getByRole('button', { name: 'Check registration status' }).click()
  for (const width of [320, 360, 390, 414, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await expect(page.getByLabel('One-time registration code')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px device setup`).toBeLessThanOrEqual(width)
  }
})

test('missing attendance setup is a concise backend-driven status before clock actions', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('credentialId', 'employee-supplied-fake-id'))
  await mockEmployeeApi(page, [])
  await page.goto('/employee/clock')

  const readiness = page.locator('.readiness')
  await expect(readiness).toContainText('Attendance device registration required')
  await expect(readiness).toContainText('Ask your employer to verify your identity and issue a registration code.')
  const setupLink = page.getByRole('link', { name: 'Open device setup' })
  await expect(setupLink).toHaveAttribute('href', '/employee/device-setup')
  await expect(page.getByRole('button', { name: 'Enter PIN' })).toHaveCount(0)
  await expect(page.locator('#attendance-registration')).toHaveCount(0)
  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await expect(readiness).toBeVisible()
    const metrics = await setupLink.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight) || 20
      return { height: rect.height, lineHeight }
    })
    expect(metrics.height, `${width}px touch target height`).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px employee clock`).toBeLessThanOrEqual(width)
  }
})

test('pending registration blocks clocking and hides raw backend device IDs in the employee PWA', async ({ page }) => {
  const pending = credential('pending')
  await mockEmployeeApi(page, [pending])
  await page.goto('/employee/clock')
  await expect(page.locator('.readiness')).toContainText('Registration pending.')
  await expect(page.locator('.readiness')).toContainText('Your registration is awaiting employer approval.')
  await expect(page.getByRole('main')).not.toContainText(pending.id)
  await expect(page.getByRole('button', { name: 'Enter PIN' })).toHaveCount(0)

  await page.goto('/employee/device-setup')
  await expect(page.getByRole('heading', { name: 'Registration pending' })).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText(pending.id)
  await expect(page.getByText('Awaiting employer approval')).toBeVisible()
  await expect(page.getByLabel('One-time registration code')).toHaveCount(0)
})

test('an existing approved device stays ready after local storage is cleared and is not re-registered', async ({ page }) => {
  const approved = credential('approved')
  await mockEmployeeApi(page, [approved])
  await page.goto('/employee/clock')
  await expect(page.locator('.readiness')).toContainText('Device registered.')
  await expect(page.getByRole('main')).not.toContainText(approved.id)
  await expect(page.getByRole('button', { name: 'Enter PIN' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open device setup' })).toHaveCount(0)

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('.readiness')).toContainText('Device registered.')
  await expect(page.getByRole('main')).not.toContainText(approved.id)
  await expect(page.getByRole('button', { name: 'Verify attendance device' })).toHaveCount(0)
})

test('an employee can request a supervised replacement without silently registering a device', async ({ page }) => {
  const requests: string[] = []
  const approved = credential('approved')
  let replacementRequestedAt: string | null = null
  let state: RegistrationState = 'registered_and_approved'
  let registrationWrites = 0
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (path === '/organisations/chitsime/attendance/security/replacement-requests' && route.request().method() === 'POST') {
      requests.push(path)
      replacementRequestedAt = '2026-12-04T10:00:00.000Z'
      state = 'replacement_required'
      return route.fulfill({ status: 204 })
    }
    if (path.endsWith('/registration/options') || path.endsWith('/security/registration')) {
      registrationWrites += 1
    }
    return mockEmployeeRoute(route, path, [approved], state, replacementRequestedAt)
  })
  await page.goto('/employee/device-setup')
  await expect(page.getByRole('heading', { name: 'Device registered' })).toBeVisible()
  await page.getByRole('button', { name: 'Request a replacement' }).click()
  await expect.poll(() => requests.length).toBe(1)
  await expect(page.getByText('Ask your employer for a replacement code.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Device registered' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Verify attendance device' })).toHaveCount(0)
  await expect(page.getByLabel('One-time registration code')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Check registration status' })).toBeVisible()
  // A replacement request grants no new credential. The approved key can
  // still clock; only employer authorization opens the replacement form.
  await page.goto('/employee/clock')
  await expect(page.locator('.readiness')).toContainText('Device registered.')
  await expect(page.getByRole('button', { name: 'Enter PIN' })).toBeVisible()
  await page.goto('/employee/device-setup')
  // Wait for the fetched replacement-requested state before the employer acts,
  // so the status check (not the initial load) is what reveals the code form.
  await expect(page.getByRole('button', { name: 'Check registration status' })).toBeVisible()
  await expect(page.getByLabel('One-time registration code')).toHaveCount(0)
  state = 'pending_registration'
  await page.getByRole('button', { name: 'Check registration status' }).click()
  await expect(page.getByLabel('One-time registration code')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Device registered' })).toBeVisible()
  expect(registrationWrites).toBe(0)
})

for (const automatic of [false, true]) test((automatic ? 'code-free registration' : 'one-time backend code') +
  ' completes WebAuthn setup and only backend data supplies the Device ID', async ({ page }) => {
  const requests: { path: string; body?: Record<string, unknown> }[] = []
  const code = 'A'.repeat(22)
  const pendingCredential = {
    ...credential('pending', '20000000-0000-4000-8000-000000000002'),
    attendanceDeviceId: 'NTW-TEST-PENDING',
  }
  let registered = false
  await page.addInitScript(() => {
    class FakeAttestationResponse {
      clientDataJSON = new Uint8Array([4]).buffer
      attestationObject = new Uint8Array([5, 6]).buffer
    }
    class FakePublicKeyCredential {
      rawId = new Uint8Array([1, 2, 3]).buffer
      response = new FakeAttestationResponse()
    }
    Object.defineProperty(window, 'PublicKeyCredential', { configurable: true, value: FakePublicKeyCredential })
    Object.defineProperty(window, 'AuthenticatorAttestationResponse', { configurable: true, value: FakeAttestationResponse })
    Object.defineProperty(navigator, 'credentials', { configurable: true, value: {
      create: async () => new FakePublicKeyCredential(),
    } })
  })
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')
    if (path === '/organisations/chitsime/attendance/security/registration/' + (automatic ? 'automatic' : 'options')) {
      requests.push({ path, body: req.postData() ? req.postDataJSON() : undefined })
      return route.fulfill(json(201, {
        challenge: 'AQID', timeout: 60000, rp: { name: 'Nthawi', id: 'localhost' },
        user: { name: 'thandi@test.mw', id: 'AQID', displayName: 'Thandi Phiri' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }], attestation: 'none',
        authenticatorSelection: { userVerification: 'required' }, excludeCredentials: [],
      }))
    }
    if (path === '/organisations/chitsime/attendance/security/registration') {
      requests.push({ path, body: req.postDataJSON() })
      registered = true
      return route.fulfill(json(201, pendingCredential))
    }
    return mockEmployeeRoute(
      route, path, registered ? [pendingCredential] : [],
      registered ? 'pending_approval' : automatic ? 'not_registered' : 'pending_registration', null, automatic && !registered,
    )
  })

  await page.goto('/employee/device-setup')
  if (automatic) {
    await expect(page.getByLabel('One-time registration code')).toHaveCount(0)
    await page.getByRole('button', {name:'Register this device'}).click()
  } else {
    await expect(page.getByLabel('One-time registration code')).toBeVisible()
    await page.getByLabel('One-time registration code').fill(code)
    await page.getByRole('button', { name: 'Verify attendance device' }).click()
  }
  await expect.poll(() => requests.length).toBe(2)
  if (automatic) {
    expect(requests[0].path).toMatch(/registration\/automatic$/)
    expect(requests[0].body).toBeUndefined()
  } else expect(requests[0]).toMatchObject({
    path: '/organisations/chitsime/attendance/security/registration/options',
    body: { registrationCode: code },
  })
  expect(requests[1]).toMatchObject({
    path: '/organisations/chitsime/attendance/security/registration',
    body: { id: expect.any(String), clientDataJSON: expect.any(String), attestationObject: expect.any(String) },
  })
  await expect(page.getByRole('heading', { name: 'Registration pending' })).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText(pendingCredential.id)
  await expect(page.getByRole('main')).not.toContainText(pendingCredential.attendanceDeviceId)
  await expect(page.getByLabel('One-time registration code')).toHaveCount(0)
})

test('cancelled authenticator verification does not submit a credential', async ({ page }) => {
  let submissions = 0
  await page.addInitScript(() => {
    class FakePublicKeyCredential { response = {} }
    Object.defineProperty(window, 'PublicKeyCredential', { configurable: true, value: FakePublicKeyCredential })
    Object.defineProperty(navigator, 'credentials', { configurable: true, value: {
      create: async () => { throw new DOMException('User cancelled', 'AbortError') },
    } })
  })
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (path === '/organisations/chitsime/attendance/security/registration/options') return route.fulfill(json(201, {
      challenge: 'AQID', timeout: 60000, rp: { name: 'Nthawi', id: 'localhost' },
      user: { name: 'thandi@test.mw', id: 'AQID', displayName: 'Thandi Phiri' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }], attestation: 'none',
      authenticatorSelection: { userVerification: 'required' }, excludeCredentials: [],
    }))
    if (path === '/organisations/chitsime/attendance/security/registration') submissions += 1
    return mockEmployeeRoute(route, path, [], 'pending_registration')
  })

  await page.goto('/employee/device-setup')
  await expect(page.getByLabel('One-time registration code')).toBeVisible()
  await page.getByLabel('One-time registration code').fill('A'.repeat(22))
  await page.getByRole('button', { name: 'Verify attendance device' }).click()
  await expect(page.locator('.error[role="alert"]')).toContainText('Device verification was cancelled')
  expect(submissions).toBe(0)
})

const employeeRows = [
  { id: 'emp-1', organisationId: 'org-1', membershipId: 'mem-1', employeeCode: 'E-1', fullName: 'Thandi Phiri', email: 'thandi@test.mw', phone: null, position: 'Clerk', role: 'employee', employmentStartDate: '2026-11-01', employmentEndDate: null, status: 'active', createdAt: '2026-11-01T08:00:00Z', updatedAt: '2026-11-01T08:00:00Z', workplaceId: 'wp-1', scheduleId: 'sch-1', supervisedWorkplaceIds: [] },
  { id: 'emp-3', organisationId: 'org-1', membershipId: 'mem-3', employeeCode: 'E-3', fullName: 'Chisomo Banda', email: 'chisomo@test.mw', phone: null, position: 'Clerk', role: 'employee', employmentStartDate: '2026-11-01', employmentEndDate: null, status: 'active', createdAt: '2026-11-01T08:00:00Z', updatedAt: '2026-11-01T08:00:00Z', workplaceId: 'wp-1', scheduleId: 'sch-1', supervisedWorkplaceIds: [] },
  { id: 'emp-4', organisationId: 'org-1', membershipId: 'mem-4', employeeCode: 'E-4', fullName: 'Zikomo Mwale', email: 'zikomo@test.mw', phone: null, position: 'Clerk', role: 'employee', employmentStartDate: '2026-11-01', employmentEndDate: null, status: 'active', createdAt: '2026-11-01T08:00:00Z', updatedAt: '2026-11-01T08:00:00Z', workplaceId: 'wp-1', scheduleId: 'sch-1', supervisedWorkplaceIds: [] },
]

async function mockOwnerApi(page: Page, onReview: (decision: string, body?: Record<string, unknown>) => void = () => {}, onCode?: (body: unknown) => void) {
  let employees = [...employeeRows]
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')
    if (path === '/auth/me') return route.fulfill(json(200, ownerSession))
    if (path === '/organisations/chitsime') return route.fulfill(json(200, {
      id: 'org-1', slug: 'chitsime', name: 'Chitsime', businessType: null,
      contactEmail: 'hello@test.mw', contactPhone: null, timezone: 'Africa/Blantyre',
      currency: 'MWK', country: 'Malawi', industry: 'Retail', logoKey: null, status: 'active',
      onboardingCompletedAt: '2026-11-01T08:00:00Z', onboardingStep: 'done',
      attendanceSecurity: 'required', createdAt: '2026-11-01T08:00:00Z', updatedAt: '2026-11-01T08:00:00Z',
      settings: { pinLength: 5, allowPinEntry: true, minGpsAccuracyMeters: 50, notifyLateArrivals: true, notifyMissedCheckouts: true, notifyCorrectionRequests: true, dailySummaryEmail: false },
    }))
    if (path === '/organisations/chitsime/employees' && req.method() === 'POST') {
      const input = req.postDataJSON()
      const created = { ...employeeRows[0], ...input, id: 'emp-new', membershipId: 'mem-new', employeeCode: input.employeeCode || 'EMP-0009', fullName: input.fullName, email: input.email, status: 'invited' }
      employees = [...employees, created]
      return route.fulfill(json(201, created))
    }
    if (path === '/organisations/chitsime/employees') return route.fulfill(json(200, employees))
    if (path === '/organisations/chitsime/workplaces') return route.fulfill(json(200, [{ id: 'wp-1', name: 'Main Gate', address: 'Area 3', latitude: -13.98, longitude: 33.77, allowedRadiusMeters: 100 }]))
    if (path === '/organisations/chitsime/schedules') return route.fulfill(json(200, [{ id: 'sch-1', name: 'Day Shift', days: ['MON', 'TUE', 'WED', 'THU', 'FRI'], startTime: '08:00', endTime: '16:00', graceMinutes: 0, breakMinutes: 0, flexible: false }]))
    if (path === '/organisations/chitsime/attendance/security/credentials') return route.fulfill(json(200, [
      credential('pending', '10000000-0000-4000-8000-000000000001', 'emp-1'),
      credential('approved', '10000000-0000-4000-8000-000000000002', 'emp-3'),
    ]))
    if (path === '/organisations/chitsime/attendance/security/indicators') return route.fulfill(json(200, []))
    if (path.endsWith('/registration-code') && req.method() === 'POST') {
      onCode?.(req.postDataJSON())
      return route.fulfill(json(201, { registrationCode: 'B'.repeat(22), expiresAt: '2026-12-04T08:05:00.000Z' }))
    }
    if (path.endsWith('/registration-code') && req.method() === 'DELETE') return route.fulfill({ status: 204 })
    if (path.match(/\/attendance\/security\/credentials\/[^/]+\/review$/)) {
      const body = req.postDataJSON()
      onReview(body.decision, body)
      return route.fulfill(json(201, credential(body.decision === 'reject' ? 'rejected' : body.decision === 'revoke' ? 'revoked' : 'approved')))
    }
    return route.fulfill(json(200, []))
  })
}

test('Add Employee saves first with backend-generated employeeCode, then offers attendance registration', async ({ page }) => {
  const codes: unknown[] = []
  await mockOwnerApi(page, () => {}, (body) => codes.push(body))
  await page.goto('/workspace/chitsime/employees')
  await page.getByRole('button', { name: 'Add employee' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Attendance device' })).toHaveCount(0)
  await expect(dialog.getByText(/You can save this employee/)).toHaveCount(0)
  await expect(dialog.getByLabel('Employee ID')).toHaveCount(0)
  await dialog.getByLabel('Full name').fill('New Employee')
  await dialog.getByLabel('Email address').fill('new@test.mw')
  await dialog.getByLabel('Position').fill('Clerk')
  await dialog.getByRole('button', { name: 'Create invitation' }).click()
  await expect(dialog.getByText('New Employee has been saved.')).toBeVisible()
  await expect(dialog.getByText('EMP-0009')).toBeVisible()
  const register = dialog.getByRole('button', { name: 'Register attendance device' })
  await expect(register).toBeVisible()
  await register.click()
  const registration = page.getByRole('dialog').last()
  await registration.getByLabel(/I verified New Employee’s identity in person/).check()
  await registration.getByRole('button', { name: 'Generate one-time code' }).click()
  await expect(registration.getByLabel('One-time registration code')).toHaveText('B'.repeat(22))
  expect(codes).toEqual([{ identityVerified: true }])
  for (const width of [320, 360, 390, 414, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px registration code`).toBeLessThanOrEqual(width)
  }
})

test('employer registration statuses use live data and actions stay accessible at phone widths', async ({ page }) => {
  await mockOwnerApi(page)
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/workspace/chitsime/settings')
  const heading = page.getByRole('heading', { name: 'Registration management' })
  await expect(heading).toBeVisible()
  await expect(heading.locator('+ p')).toHaveText('Issue one-time codes and review employee attendance device registrations.')
  await expect(page.getByText(/Some passkeys synchronise|Every attendance attempt must be verified/)).toHaveCount(0)
  const table = page.locator('.review-table')
  await expect(table.getByText('Pending')).toBeVisible()
  await expect(table.getByText('Approved')).toBeVisible()
  await expect(table.getByText('Unregistered')).toBeVisible()
  for (const name of ['Approve registration', 'Reject registration', 'Revoke credential', 'View registration details', 'Register attendance device']) {
    const button = table.getByRole('button', { name }).first()
    await expect(button, name).toBeVisible()
    await expect(button, name).toHaveAttribute('title', name)
    const box = await button.boundingBox()
    expect(box, name).not.toBeNull()
    expect(box!.width, name).toBeGreaterThanOrEqual(44)
    expect(box!.height, name).toBeGreaterThanOrEqual(44)
  }
  for (const width of [320, 360, 390, 414, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth, `page overflow at ${width}px`).toBeLessThanOrEqual(width)
  }
  await heading.scrollIntoViewIfNeeded()
  await captureEvidence(page, 'settings')
})

test('employer approval requires a confirmed independent review', async ({ page }) => {
  const decisions: string[] = []
  await mockOwnerApi(page, (decision) => decisions.push(decision))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/workspace/chitsime/settings')
  const table = page.locator('.review-table')
  await table.getByRole('button', { name: 'Approve registration' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/Confirm that you verified Thandi Phiri.s identity in person/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Approve registration' }).click()
  await expect(page.getByText('Registration approved')).toBeVisible()
  expect(decisions).toEqual(['approve'])
})

test('employers must confirm rejection and revocation, and revocation sends its reason', async ({ page }) => {
  const reviews: Record<string, unknown>[] = []
  await mockOwnerApi(page, (_decision, body) => { if (body) reviews.push(body) })
  await page.goto('/workspace/chitsime/settings')
  const table = page.locator('.review-table')

  await table.getByRole('button', { name: 'Reject registration' }).click()
  await expect(page.getByRole('dialog').getByText(/Reject this registration for Thandi Phiri/)).toBeVisible()
  await page.keyboard.press('Escape')
  expect(reviews).toEqual([])
  await table.getByRole('button', { name: 'Reject registration' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reject registration' }).click()
  await expect(page.getByText('Registration rejected')).toBeVisible()
  expect(reviews).toEqual([{ decision: 'reject' }])

  await table.getByRole('button', { name: 'Revoke credential' }).click()
  const revokeDialog = page.getByRole('dialog')
  await expect(revokeDialog.getByText(/Revoke the attendance credential for Chisomo Banda/)).toBeVisible()
  await revokeDialog.getByLabel('Reason').selectOption('lost')
  await revokeDialog.getByRole('button', { name: 'Revoke credential' }).click()
  await expect(page.getByText('Credential revoked')).toBeVisible()
  expect(reviews[1]).toEqual({ decision: 'revoke', reason: 'lost' })
})

test('employee device card uses a shield shortcut, a copyable Device ID and a labelled revoke at every width', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await mockOwnerApi(page)
  await page.goto('/workspace/chitsime/employees/emp-3')
  const card = page.locator('section.device-section')
  await expect(card.getByRole('heading', { name: 'Attendance device' })).toBeVisible()
  // The wrapped text link is gone; an icon link with an accessible name replaces it.
  await expect(card.getByText(/Attendance Security settings/)).toHaveCount(0)
  const settings = card.getByRole('link', { name: 'Attendance security settings' })
  await expect(settings).toHaveAttribute('href', '/workspace/chitsime/settings')
  const copy = card.getByRole('button', { name: 'Copy Attendance Device ID' })
  // A consequential action keeps its visible text label.
  const revoke = card.getByRole('button', { name: 'Revoke credential' })
  await expect(revoke).toHaveText('Revoke credential')
  await copy.click()
  await expect(card.getByRole('status').filter({ hasText: 'Copied' })).toHaveCount(1)
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('10000000-0000-4000-8000-000000000002')
  for (const [width, height] of [[320, 640], [360, 740], [375, 667], [390, 844], [414, 896], [768, 1024], [1024, 768], [1440, 900], [1920, 1080], [844, 390]]) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px device card`).toBeLessThanOrEqual(width)
    for (const [name, control] of [['settings', settings], ['copy', copy], ['revoke', revoke]] as const) {
      await control.scrollIntoViewIfNeeded()
      const box = await control.boundingBox()
      expect(box, `${width}px ${name}`).not.toBeNull()
      expect(box!.width, `${width}px ${name} width`).toBeGreaterThanOrEqual(44)
      expect(box!.height, `${width}px ${name} height`).toBeGreaterThanOrEqual(44)
      expect(box!.x + box!.width, `${width}px ${name} right edge`).toBeLessThanOrEqual(width)
    }
    // The long ID wraps inside the card instead of widening it.
    const wraps = await card.evaluate(el => el.querySelector('.device-id-value code')!.getBoundingClientRect().right
      <= el.getBoundingClientRect().right + 0.5)
    expect(wraps, `${width}px Device ID inside the card`).toBe(true)
    await card.scrollIntoViewIfNeeded()
    await captureEvidence(page, `device-card-${width > height ? 'landscape' : 'portrait'}`, card)
  }
})

test('device details show backend IDs and lifecycle timestamps', async ({ page }) => {
  await mockOwnerApi(page)
  await page.goto('/workspace/chitsime/settings')
  await page.locator('.review-table').getByRole('button', { name: 'View registration details' }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Thandi Phiri')).toBeVisible()
  await expect(dialog.getByText('10000000-0000-4000-8000-000000000001')).toBeVisible()
  await expect(dialog.getByText('Awaiting employer approval')).toBeVisible()
  await expect(dialog.getByText('Device registration date')).toBeVisible()
})

test('readiness test releases the camera and makes no attendance writes', async ({page}) => {
  const writes: string[]=[]
  await mockEmployeeApi(page, [])
  page.on('request',req=>{if(req.method()==='POST' && req.url().includes('/attendance/')) writes.push(req.url())})
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'geolocation',{value:{
      getCurrentPosition:(ok:()=>void)=>ok(),
    }})
    Object.defineProperty(navigator,'mediaDevices',{value:{
      getUserMedia:async()=>({getTracks:()=>[{stop:()=>document.body.dataset.cameraStopped='yes'}]}),
    }})
  })
  await page.goto('/employee/device-setup')
  await page.getByRole('button',{name:'Test my device'}).click()
  await expect(page.locator('body')).toHaveAttribute('data-camera-stopped','yes')
  await expect(page.getByText('Camera for QR')).toContainText('Ready')
  expect(writes).toEqual([])
})
