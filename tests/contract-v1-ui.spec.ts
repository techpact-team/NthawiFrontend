import { expect, test } from '@playwright/test'
import QRCode from 'qrcode'

function json(status: number, body: unknown) {
  return {
    status,
    contentType: 'application/json',
    headers: { 'cache-control': 'no-store' },
    body: JSON.stringify(body),
  }
}

test('waiting service worker offers a refresh and leaves offline correction drafts intact', async ({ page }) => {
  await page.addInitScript(() => {
    const controllerChangeListeners: (() => void)[] = []
    const waiting = {
      state: 'installed',
      postMessage: (message: unknown) => {
        sessionStorage.setItem('nthawi-update-message', JSON.stringify(message))
        controllerChangeListeners.forEach((listener) => listener())
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    }
    const registration = {
      waiting,
      installing: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      update: async () => undefined,
    }
    const mockServiceWorker = {
      controller: {},
      addEventListener: (type: string, listener: () => void) => {
        if (type === 'controllerchange') controllerChangeListeners.push(listener)
      },
      removeEventListener: () => {},
      register: async () => {
        sessionStorage.setItem('nthawi-mock-sw-register', 'called')
        return registration
      },
    }
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: mockServiceWorker,
    })
    try {
      localStorage.setItem('nthawi.pending:test-update', JSON.stringify({
        at: '2026-12-03T06:00:00.000Z', date: '2026-12-03', time: '08:00', action: 'check_in',
      }))
      localStorage.setItem('nthawi.receipt:org-1:emp-1:usr-1', 'request-1')
    } catch {
      // addInitScript may first execute on about:blank, before storage has an origin.
    }
  })
  await page.route('**/api/v1/auth/me', (route) => route.fulfill(json(200, {
    user: { id: 'usr-1', fullName: 'Test Employee', email: 'employee@test.mw', phone: null },
    platformAdmin: false,
    memberships: [],
  })))
  await page.goto('/sign-in')
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('nthawi-mock-sw-register'))).toBe('called')
  await expect(page.getByRole('status').getByText('A new version of Nthawi is ready.')).toBeVisible()
  const refresh = page.getByRole('button', { name: 'Resolve pending attendance first' })
  await expect(refresh).toBeDisabled()
  await page.evaluate(() => {
    localStorage.removeItem('nthawi.receipt:org-1:emp-1:usr-1')
    window.dispatchEvent(new Event('nthawi:receipt-change'))
  })
  const refreshReady = page.getByRole('button', { name: 'Refresh Nthawi' })
  await expect(refreshReady).toBeEnabled()
  const reload = page.waitForEvent('load')
  await refreshReady.click()
  await reload
  expect(await page.evaluate(() => sessionStorage.getItem('nthawi-update-message')))
    .toBe(JSON.stringify({ type: 'SKIP_WAITING' }))
  expect(await page.evaluate(() => localStorage.getItem('nthawi.pending:test-update'))).toContain('check_in')
})

test('production service worker caches only public assets and API responses remain no-store', async ({
  page,
  request,
}) => {
  await page.goto('/sign-in')
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(true)
  const cached = await page.evaluate(async () => {
    const names = await caches.keys()
    const paths = (await Promise.all(names.map(async (name) =>
      (await (await caches.open(name)).keys()).map((entry) => new URL(entry.url).pathname),
    ))).flat()
    return { names, paths }
  })
  expect(cached.names).toContain('nthawi-public-v11')
  expect(cached.paths).toEqual(expect.arrayContaining([
    '/offline.html', '/offline.js', '/nthawi.svg', '/nthawi-192.png', '/nthawi-512.png',
    '/offline-attendance.html', '/offline-attendance.css', '/offline-attendance.mjs', '/offline-store.mjs',
  ]))
  expect(cached.paths.some((path) => path.startsWith('/api/v1/'))).toBe(false)

  const apiResponse = await request.get('/api/v1/docs')
  expect(apiResponse.status()).toBe(404)
  expect(apiResponse.headers()['cache-control']).toContain('no-store')
  const pageResponse = await request.get('/sign-in')
  expect(pageResponse.headers()['permissions-policy']).toContain('camera=(self)')
  expect(pageResponse.headers()['permissions-policy']).toContain('geolocation=(self)')
})

test('employee offline sign-out retries on reconnect and clears the pending marker', async ({ page, context }) => {
  let logoutCalls = 0
  let droppedProbe = false
  await page.route('**/sign-in', route => {
    if (!droppedProbe && route.request().method() === 'HEAD') {
      droppedProbe = true
      return route.abort('failed')
    }
    return route.continue()
  })
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (path === '/auth/me') return route.fulfill(json(200, {
      user: { id: 'usr-1', fullName: 'Thandi Phiri', email: 'thandi@test.mw', phone: null },
      platformAdmin: false,
      memberships: [{ organisationId: 'org-1', organisationSlug: 'chitsime', organisationName: 'Chitsime',
        role: 'employee', employeeId: 'emp-1', workplaceIds: ['wp-1'] }],
    }))
    if (path === '/auth/logout') {
      logoutCalls += 1
      return route.fulfill({ status: 204 })
    }
    return route.fulfill(json(200, []))
  })
  await page.goto('/employee/profile')
  const content = page.locator('main#content')
  await expect(content.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await expect(content.getByRole('button')).toHaveCount(1)
  await expect(content.getByText(/owner|supervisor|platform|switch dashboard/i)).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(true)

  await context.setOffline(true)
  await content.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByText(/Signed out on this device\. Server sign-out will finish/)).toBeVisible()
  expect(logoutCalls).toBe(0)
  await context.setOffline(false)
  await expect.poll(() => logoutCalls).toBe(1)
  expect(droppedProbe).toBe(true)
  await expect(page).toHaveURL(/\/sign-in$/)
  expect(await page.evaluate(() => localStorage.getItem('nthawi.signed-out'))).toBeNull()
})

test('session provider distinguishes confirmed 401 from 503 service unavailable', async ({
  page,
}) => {
  let failWith503 = true
  await page.route('**/api/v1/auth/me', async (route) => {
    if (failWith503) {
      await route.fulfill(
        json(503, {
          success: false,
          error: { code: 'UNAVAILABLE', message: 'The service is temporarily unavailable.' },
          message: 'The service is temporarily unavailable.',
        }),
      )
    } else {
      await route.fulfill(
        json(401, {
          success: false,
          error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' },
          message: 'Sign in to continue.',
        }),
      )
    }
  })

  await page.goto('/employee/home')
  await expect(page.getByRole('heading', { name: 'The service is temporarily unavailable' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await expect(page.getByText('Sign in to continue')).not.toBeVisible()

  failWith503 = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in to continue' })).toBeVisible()
})

test('ordinary sign-in keeps administrator MFA private and main-origin admin routes stay closed', async ({ page, request }) => {
  await page.goto('/sign-in')
  await expect(page.getByLabel('Email address')).toBeVisible()
  await expect(page.getByLabel(/Authenticator code/)).toHaveCount(0)
  expect((await request.get('/admin/sign-in')).status()).toBe(404)
  expect((await request.get('/platform/dashboard')).status()).toBe(404)
})

test('unsupported employee phone can request a credential exception through the backend contract', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'PublicKeyCredential', { configurable: true, value: undefined })
  })
  let correctionBody: Record<string, unknown> | null = null
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')
    if (path === '/auth/me') return route.fulfill(json(200, {
      user: { id: 'usr-1', fullName: 'Thandi Phiri', email: 'thandi@test.mw', phone: null },
      platformAdmin: false,
      memberships: [{ organisationId: 'org-1', organisationSlug: 'chitsime', organisationName: 'Chitsime',
        role: 'employee', employeeId: 'emp-1', workplaceIds: ['wp-1'] }],
    }))
    if (path === '/organisations/chitsime/attendance/me/today') return route.fulfill(json(200, {
      organisation: { id: 'org-1', slug: 'chitsime', name: 'Chitsime', timezone: 'Africa/Blantyre',
        pinLength: 5, allowPinEntry: true, attendanceSecurity: 'required' },
      employee: { id: 'emp-1', organisationId: 'org-1', membershipId: 'mem-1', employeeCode: 'E-1',
        fullName: 'Thandi Phiri', email: 'thandi@test.mw', phone: null, position: 'Clerk', role: 'employee',
        employmentStartDate: '2026-11-01', employmentEndDate: null, status: 'active', createdAt: '2026-11-01T08:00:00Z',
        updatedAt: '2026-11-01T08:00:00Z', workplaceId: 'wp-1', scheduleId: 'sch-1', supervisedWorkplaceIds: [] },
      workplace: { id: 'wp-1', organisationId: 'org-1', name: 'Area 3 Shop', address: 'Area 3', latitude: -13.98,
        longitude: 33.77, radiusMeters: 100, maxAccuracyMetres: 50, timezone: 'Africa/Blantyre', policyVersion: 1,
        status: 'active', createdAt: '2026-11-01T08:00:00Z', updatedAt: '2026-11-01T08:00:00Z', geofenceEnabled: true,
        credentials: null },
      schedule: { id: 'sch-1', organisationId: 'org-1', name: 'Day', days: [0, 1, 2, 3, 4, 5, 6],
        startTime: '08:00', endTime: '17:00', graceMinutes: 10, breakMinutes: 60, flexible: false, version: 1,
        status: 'ACTIVE', createdAt: '2026-11-01T08:00:00Z' },
    }))
    if (path === '/organisations/chitsime/attendance/me/history' || path === '/organisations/chitsime/corrections/me') {
      return route.fulfill(json(200, []))
    }
    if (path === '/organisations/chitsime/attendance/security/me') return route.fulfill(json(200, []))
    if (path === '/organisations/chitsime/corrections' && req.method() === 'POST') {
      correctionBody = req.postDataJSON() as Record<string, unknown>
      return route.fulfill(json(201, {
        id: 'cor-1', organisationId: 'org-1', employeeId: 'emp-1', workplaceId: 'wp-1', plannedShiftId: 'shift-1',
        attendanceSessionId: null, priorVersion: 0, originalCheckInAt: null, originalCheckOutAt: null,
        requestedBy: 'usr-1', type: 'credential_exception', proposedCheckInAt: '2026-12-04T05:12:00Z',
        proposedCheckOutAt: null, reason: correctionBody.reason, status: 'pending', reviewedBy: null,
        reviewComment: null, reviewedAt: null, createdAt: '2026-12-04T05:13:00Z', date: correctionBody.date,
        submittedAt: '2026-12-04T05:13:00Z', proposedCheckIn: '08:12', history: [],
      }))
    }
    return route.fulfill(json(200, []))
  })

  await page.goto('/employee/device-setup')
  await expect(page.getByText('This browser cannot verify an attendance device.')).toBeVisible()
  await page.getByRole('link', { name: 'Request an attendance exception →' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Request attendance exception' })).toBeVisible()
  await dialog.getByLabel('Attempted check-in time, if applicable').fill('08:12')
  await dialog.getByLabel('Reason').fill('My device cannot complete the required personal verification.')
  await dialog.getByRole('button', { name: 'Submit for review' }).click()
  await expect.poll(() => correctionBody).not.toBeNull()
  expect(correctionBody).toMatchObject({ type: 'credential_exception', proposedCheckIn: '08:12' })
})

test.skip('obsolete main-origin platform sign-in flow; dedicated admin app is covered separately', async ({
  page,
}) => {
  let loginPayload: Record<string, unknown> | null = null
  let authenticated = false
  let paymentStatus: 'awaiting_confirmation' | 'confirmed' = 'awaiting_confirmation'

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')

    if (path === '/auth/me') {
      if (!authenticated) {
        return route.fulfill(
          json(401, {
            success: false,
            error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' },
            message: 'Sign in to continue.',
          }),
        )
      }
      return route.fulfill(
        json(200, {
          user: { id: 'adm-1', fullName: 'Platform Ops', email: 'ops@nthawi.test', phone: null },
          platformAdmin: true,
          memberships: [],
        }),
      )
    }

    if (path === '/auth/login' && req.method() === 'POST') {
      loginPayload = req.postDataJSON() as Record<string, unknown>
      expect(req.headers()['x-nthawi-request']).toBe('1')
      authenticated = true
      return route.fulfill(
        json(200, {
          user: { id: 'adm-1', fullName: 'Platform Ops', email: 'ops@nthawi.test', phone: null },
          platformAdmin: true,
          memberships: [],
        }),
      )
    }

    if (path === '/plans') {
      return route.fulfill(
        json(200, [
          { id: 'starter', name: 'Starter', minEmployees: 4, maxEmployees: 10, monthlyPrice: 12500 },
        ]),
      )
    }

    if (path === '/platform/organisations') {
      return route.fulfill(
        json(200, [
          {
            id: 'org-1',
            name: 'Chitsime Hardware',
            slug: 'chitsime-hardware',
            contactEmail: 'owner@chitsime.test',
            registeredAt: '2026-11-01T08:00:00Z',
            trialEndsAt: '2026-12-01T23:59:59Z',
            planId: 'starter',
            status: 'trial',
            employeeCount: 6,
          },
        ]),
      )
    }

    if (path === '/platform/payments') {
      return route.fulfill(
        json(200, [
          {
            id: 'pay-1',
            organisationId: 'org-1',
            organisationName: 'Chitsime Hardware',
            planId: 'starter',
            amount: 12500,
            method: 'bank_transfer',
            reference: 'NBM-LIVE-1001',
            status: paymentStatus,
            submittedAt: '2026-11-28T09:00:00Z',
            reviewedAt: paymentStatus === 'confirmed' ? '2026-12-01T10:00:00Z' : null,
          },
        ]),
      )
    }

    if (path === '/platform/payments/pay-1/review' && req.method() === 'POST') {
      expect(req.postDataJSON()).toEqual({ decision: 'confirmed' })
      paymentStatus = 'confirmed'
      return route.fulfill(
        json(201, {
          id: 'pay-1',
          organisationId: 'org-1',
          organisationName: 'Chitsime Hardware',
          planId: 'starter',
          amount: 12500,
          method: 'bank_transfer',
          reference: 'NBM-LIVE-1001',
          status: 'confirmed',
          submittedAt: '2026-11-28T09:00:00Z',
          reviewedAt: '2026-12-01T10:00:00Z',
        }),
      )
    }

    if (path === '/platform/health') {
      return route.fulfill(
        json(200, {
          checkedAt: '2026-12-01T10:00:00Z',
          services: [
            { id: 'api', name: 'Application API', state: 'operational' },
            { id: 'db', name: 'Attendance database', state: 'operational' },
          ],
        }),
      )
    }

    return route.fulfill(
      json(404, {
        success: false,
        error: { code: 'NOT_FOUND', message: 'Not found' },
        message: 'Not found',
      }),
    )
  })

  await page.goto('/sign-in')
  await page.getByLabel('Email address').fill('ops@nthawi.test')
  await page.getByLabel('Password').fill('very-secure-passphrase')
  await page.getByLabel(/Authenticator code/).fill('654321')
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page).toHaveURL(/\/platform\/dashboard$/)
  expect(loginPayload).toEqual({
    email: 'ops@nthawi.test',
    password: 'very-secure-passphrase',
    otp: '654321',
  })
  await expect(page.getByText('MK12,500')).not.toBeVisible()
  await expect(page.getByText('Application API')).toBeVisible()
  await expect(page.getByText('Open tickets')).not.toBeVisible()

  await page.goto('/platform/subscriptions')
  await expect(page.getByText('MK12,500')).toBeVisible()
  await page.getByRole('button', { name: 'Confirm payment' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm payment' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'NBM-LIVE-1001' })).toContainText(
    'Confirmed',
  )

  await page.goto('/platform/support')
  await expect(
    page.getByText('Support tickets and time-limited support access grants are not available'),
  ).toBeVisible()
})

test('QR receipt recovery preserves a delayed GPS timestamp, REVIEW_REQUIRED UI, and stored export flow', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation'])

  const qrToken = 'T'.repeat(43)
  const qrImage = await QRCode.toDataURL(qrToken)
  let seenRequestId = ''
  let attemptsCalls = 0
  // The camera scans this deterministic QR image; no physical camera or GPS
  // accuracy measurement is involved in this browser test.
  await page.addInitScript(({ qrImage }) => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 480
        const frame = new Image()
        frame.src = qrImage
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
    let timers: number[] = []
    Object.defineProperty(navigator, 'geolocation', { value: {
      watchPosition(success: PositionCallback) {
        const started = performance.now()
        function emit(accuracy: number, age: number) {
          const timestamp = Date.now() - age
          const coords = { latitude: -13.98, longitude: 33.77, accuracy }
          if (accuracy < 20) {
            document.body.dataset.readingTime = new Date(timestamp).toISOString()
            document.body.dataset.acquisitionMs = String(Math.round(performance.now() - started))
          }
          success({ timestamp, coords } as GeolocationPosition)
        }
        timers = [window.setTimeout(() => emit(212, 1_000), 5), window.setTimeout(() => emit(7.75, 4_500), 5_000)]
        return 1
      },
      clearWatch() { timers.forEach(clearTimeout) },
    } })
  }, { qrImage })

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')

    if (path === '/auth/me') {
      return route.fulfill(
        json(200, {
          user: { id: 'usr-1', fullName: 'Thandi Phiri', email: 'thandi@test.mw', phone: null },
          platformAdmin: false,
          memberships: [
            {
              organisationId: 'org-1',
              organisationSlug: 'chitsime',
              organisationName: 'Chitsime',
              role: 'owner',
              employeeId: 'emp-1',
              workplaceIds: ['wp-1'],
            },
          ],
        }),
      )
    }

    if (path === '/organisations/chitsime/attendance/me/today') {
      return route.fulfill(
        json(200, {
          organisation: {
            id: 'org-1',
            slug: 'chitsime',
            name: 'Chitsime',
            timezone: 'Africa/Blantyre',
            pinLength: 5,
            allowPinEntry: true,
            attendanceSecurity: 'optional',
          },
          employee: {
            id: 'emp-1',
            organisationId: 'org-1',
            membershipId: 'mem-1',
            employeeCode: 'E-1',
            fullName: 'Thandi Phiri',
            email: 'thandi@test.mw',
            phone: null,
            position: 'Clerk',
            role: 'employee',
            employmentStartDate: '2026-11-01',
            employmentEndDate: null,
            status: 'active',
            createdAt: '2026-11-01T08:00:00Z',
            updatedAt: '2026-11-01T08:00:00Z',
            workplaceId: 'wp-1',
            scheduleId: 'sch-1',
            supervisedWorkplaceIds: [],
          },
          workplace: {
            id: 'wp-1',
            organisationId: 'org-1',
            name: 'Area 3 Shop',
            address: 'Area 3',
            latitude: -13.98,
            longitude: 33.77,
            radiusMeters: 100,
            maxAccuracyMetres: 50,
            timezone: 'Africa/Blantyre',
            policyVersion: 1,
            status: 'active',
            createdAt: '2026-11-01T08:00:00Z',
            updatedAt: '2026-11-01T08:00:00Z',
            geofenceEnabled: true,
            credentials: null,
          },
          schedule: {
            id: 'sch-1',
            organisationId: 'org-1',
            name: 'Day',
            days: [0, 1, 2, 3, 4, 5, 6],
            startTime: '08:00',
            endTime: '17:00',
            graceMinutes: 10,
            breakMinutes: 60,
            flexible: false,
            version: 1,
            status: 'ACTIVE',
            createdAt: '2026-11-01T08:00:00Z',
          },
        }),
      )
    }

    if (path === '/organisations/chitsime/attendance/me/history') {
      return route.fulfill(json(200, []))
    }

    if (path === '/organisations/chitsime/corrections/me') {
      return route.fulfill(json(200, []))
    }

    if (path === '/organisations/chitsime/attendance/attempts' && req.method() === 'POST') {
      attemptsCalls += 1
      const body = req.postDataJSON()
      seenRequestId = body.clientRequestId
      expect(body.credential).toEqual({ method: 'QR', token: qrToken })
      expect(body.location).toEqual({ latitude: -13.98, longitude: 33.77, accuracyMetres: 7.75,
        capturedAt: await page.locator('body').getAttribute('data-reading-time') })
      const acquisitionMs = Number(await page.locator('body').getAttribute('data-acquisition-ms'))
      expect(acquisitionMs).toBeGreaterThanOrEqual(4_900)
      return route.abort('failed')
    }

    if (path.startsWith('/organisations/chitsime/attendance/attempts/by-request/')) {
      const requestedId = path.split('/').pop()
      expect(requestedId).toBe(seenRequestId)
      return route.fulfill(
        json(200, {
          success: false,
          attemptId: 'att-99',
          verificationStatus: 'REVIEW_REQUIRED',
          error: {
            code: 'stale_location',
            canRetry: true,
            canRequestCorrection: true,
          },
        }),
      )
    }

    if (path === '/organisations/chitsime/dashboard/summary') {
      return route.fulfill(
        json(200, {
          expected: 0,
          checkedIn: 0,
          onTime: 0,
          late: 0,
          absent: 0,
          overdue: 0,
          notYet: 0,
          working: 0,
          incomplete: 0,
          checkedOut: 0,
          grossDurationSeconds: 0,
          attendancePercent: null,
          punctualityPercent: null,
        }),
      )
    }

    if (path.startsWith('/organisations/chitsime/reports/')) {
      return route.fulfill(json(200, []))
    }

    if (path === '/organisations/chitsime/employees') {
      return route.fulfill(json(200, []))
    }

    if (path === '/organisations/chitsime/workplaces') {
      return route.fulfill(json(200, []))
    }

    if (path === '/organisations/chitsime/notifications') {
      return route.fulfill(json(200, []))
    }

    if (path === '/organisations/chitsime/organisation' || path === '/organisations/chitsime') {
      return route.fulfill(
        json(200, {
          id: 'org-1',
          name: 'Chitsime',
          slug: 'chitsime',
          businessType: null,
          contactEmail: 'owner@test.mw',
          contactPhone: null,
          timezone: 'Africa/Blantyre',
          currency: 'MWK',
          logoKey: null,
          status: 'ACTIVE',
          onboardingCompletedAt: '2026-11-01T08:00:00Z',
          createdAt: '2026-11-01T08:00:00Z',
          updatedAt: '2026-11-01T08:00:00Z',
          country: 'Malawi',
          onboardingStep: 'done',
          settings: {
            pinLength: 5,
            allowPinEntry: true,
            minGpsAccuracyMeters: 50,
            notifyLateArrivals: true,
            notifyMissedCheckouts: true,
            notifyCorrectionRequests: true,
            dailySummaryEmail: false,
          },
          industry: null,
        }),
      )
    }

    if (path === '/organisations/chitsime/exports' && req.method() === 'POST') {
      return route.fulfill(json(201, { id: 'exp-123' }))
    }

    if (path === '/organisations/chitsime/exports/exp-123') {
      return route.fulfill(json(200, { url: 'https://storage.example.test/exp-123.csv' }))
    }

    return route.fulfill(json(200, []))
  })

  await page.goto('/employee/clock')
  await page.getByRole('button', { name: 'Open camera' }).click()

  await expect(page.getByRole('main').getByRole('alert')).toContainText('Review required')
  expect(attemptsCalls).toBe(1)
  await expect(page.getByRole('link', { name: 'Request a correction →' })).toBeVisible()

  await page.goto('/workspace/chitsime/reports')
  // Check the loaded report rather than the transient session-loading gate.
  await expect(page.getByRole('button', { name: 'Create stored export' })).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText('Unavailable')
  await page.getByRole('button', { name: 'Create stored export' }).click()
  await expect(page.getByText('exp-123')).toBeVisible()
  await page.getByRole('button', { name: 'Get 60s download link' }).click()
  await expect(
    page.getByRole('link', { name: /Download stored CSV \(expires in 60 seconds\)/ }),
  ).toHaveAttribute('href', 'https://storage.example.test/exp-123.csv')
})

test('failed workplace confirmation preserves saved coordinates and triggers update check', async ({ page }) => {
  let rejectUpdate = true
  let radiusMeters = 80
  let locationConfirmedAt = '2026-12-01T08:00:00Z'

  await page.addInitScript(() => {
    const registration = {
      waiting: null as null | { state: string; postMessage: () => void },
      installing: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      update: async () => {
        const count = Number(sessionStorage.getItem('nthawi-sw-update-calls') || '0') + 1
        sessionStorage.setItem('nthawi-sw-update-calls', String(count))
        return undefined
      },
    }
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        addEventListener: () => {},
        removeEventListener: () => {},
        register: async () => registration,
      },
    })
  })

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')

    if (path === '/auth/me') {
      return route.fulfill(
        json(200, {
          user: { id: 'usr-1', fullName: 'Linda Chirwa', email: 'linda@test.mw', phone: null },
          platformAdmin: false,
          memberships: [
            {
              organisationId: 'org-1',
              organisationSlug: 'chitsime',
              organisationName: 'Chitsime',
              role: 'owner',
              employeeId: null,
              workplaceIds: ['wp-1'],
            },
          ],
        }),
      )
    }

    if (path === '/organisations/chitsime' || path === '/organisations/chitsime/organisation') {
      return route.fulfill(
        json(200, {
          id: 'org-1',
          name: 'Chitsime',
          slug: 'chitsime',
          businessType: null,
          contactEmail: 'owner@test.mw',
          contactPhone: null,
          timezone: 'Africa/Blantyre',
          currency: 'MWK',
          logoKey: null,
          status: 'ACTIVE',
          onboardingCompletedAt: '2026-11-01T08:00:00Z',
          createdAt: '2026-11-01T08:00:00Z',
          updatedAt: '2026-11-01T08:00:00Z',
          country: 'Malawi',
          onboardingStep: 'done',
          settings: {
            pinLength: 5,
            allowPinEntry: true,
            minGpsAccuracyMeters: 50,
            notifyLateArrivals: true,
            notifyMissedCheckouts: true,
            notifyCorrectionRequests: true,
            dailySummaryEmail: false,
          },
          industry: null,
        }),
      )
    }

    if (path === '/organisations/chitsime/workplaces') {
      return route.fulfill(
        json(200, [
          {
            id: 'wp-1',
            organisationId: 'org-1',
            name: 'Area 3 Shop',
            address: 'Area 3, Lilongwe',
            latitude: -13.98312,
            longitude: 33.77418,
            radiusMeters,
            maxAccuracyMetres: 50,
            locationSource: 'MANUAL_MAP',
            locationAccuracyMetres: null,
            locationCapturedAt: null,
            locationConfirmedAt,
            locationConfirmedBy: 'usr-1',
            timezone: 'Africa/Blantyre',
            policyVersion: 1,
            status: 'active',
            createdAt: '2026-11-01T08:00:00Z',
            updatedAt: '2026-12-01T08:00:00Z',
            geofenceEnabled: true,
            credentials: null,
          },
        ]),
      )
    }

    if (path === '/organisations/chitsime/workplaces/wp-1' && req.method() === 'PUT') {
      if (rejectUpdate) {
        return route.fulfill(
          json(400, {
            success: false,
            error: { code: 'INVALID_INPUT', message: 'Check the supplied information.' },
            message: 'Check the supplied information.',
          }),
        )
      }
      const body = req.postDataJSON() as { radiusMeters: number; latitude: number; longitude: number; locationSource?: string }
      expect(body.locationSource).toBe('MANUAL_MAP')
      radiusMeters = body.radiusMeters
      locationConfirmedAt = '2026-12-03T12:00:00Z'
      return route.fulfill(
        json(200, {
          id: 'wp-1',
          organisationId: 'org-1',
          name: 'Area 3 Shop',
          address: 'Area 3, Lilongwe',
          latitude: body.latitude,
          longitude: body.longitude,
          radiusMeters,
          maxAccuracyMetres: 50,
          locationSource: 'MANUAL_MAP',
          locationAccuracyMetres: null,
          locationCapturedAt: null,
          locationConfirmedAt,
          locationConfirmedBy: 'usr-1',
          timezone: 'Africa/Blantyre',
          policyVersion: 2,
          status: 'active',
          createdAt: '2026-11-01T08:00:00Z',
          updatedAt: locationConfirmedAt,
          geofenceEnabled: true,
          credentials: null,
        }),
      )
    }

    return route.fulfill(json(200, []))
  })

  await page.goto('/workspace/chitsime/workplaces/wp-1')
  await page.getByRole('button', { name: 'Edit workplace' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Allowed radius (metres)').fill('120')
  await dialog.getByText('Enter coordinates manually').click()
  await dialog.getByLabel('Latitude', { exact: true }).fill('-13.99001')
  await dialog.getByLabel('Longitude', { exact: true }).fill('33.72222')
  await dialog.getByRole('button', { name: 'Review coordinates' }).click()
  await dialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  const updatesBeforeFail = await page.evaluate(() => Number(sessionStorage.getItem('nthawi-sw-update-calls') || '0'))
  await dialog.getByRole('button', { name: 'Save workplace' }).click()

  await expect(dialog.getByRole('alert')).toContainText('Check the supplied information')
  await expect(dialog.getByText(/Confirmed pin · 80 m boundary around -13\.98312, 33\.77418/)).toBeVisible()
  await expect(dialog.getByText('Candidate location')).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Review existing pin for a boundary change' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => Number(sessionStorage.getItem('nthawi-sw-update-calls') || '0')))
    .toBeGreaterThan(updatesBeforeFail)

  rejectUpdate = false
  await dialog.getByRole('button', { name: 'Review existing pin for a boundary change' }).click()
  await dialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  await dialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByText(/Confirmed pin · 120 m boundary around -13\.98312, 33\.77418/)).toBeVisible()
})

test('slow mobile QR decode with delayed GPS and reacquisition after stale_location preserves timestamps and uses a new request ID', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await context.grantPermissions(['geolocation'])

  const qrToken = 'Q'.repeat(43)
  const qrImage = await QRCode.toDataURL(qrToken)
  const requestIds: string[] = []
  const assertionRequests: Record<string, unknown>[] = []
  const attemptBodies: Record<string, unknown>[] = []
  let attemptCount = 0

  await page.addInitScript(({ qrImage }) => {
    class FakeAssertionResponse {
      clientDataJSON = new Uint8Array([4]).buffer
      authenticatorData = new Uint8Array([5, 6]).buffer
      signature = new Uint8Array([7, 8, 9]).buffer
      userHandle = null
    }
    class FakePublicKeyCredential {
      rawId = new Uint8Array([1, 2, 3]).buffer
      response = new FakeAssertionResponse()
    }
    Object.defineProperty(window, 'PublicKeyCredential', { configurable: true, value: FakePublicKeyCredential })
    Object.defineProperty(window, 'AuthenticatorAssertionResponse', { configurable: true, value: FakeAssertionResponse })
    Object.defineProperty(navigator, 'credentials', { configurable: true, value: {
      get: async () => {
        if (sessionStorage.getItem('nthawi-gps-ready') !== '1') {
          throw new Error('Verification must follow fresh location acquisition.')
        }
        sessionStorage.removeItem('nthawi-gps-ready')
        return new FakePublicKeyCredential()
      },
    } })
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 480
        const frame = new Image()
        frame.src = qrImage
        await frame.decode()
        const stream = canvas.captureStream(5)
        let draws = 0
        const ctx = canvas.getContext('2d')!
        const paint = () => {
          draws += 1
          if (draws < 4) {
            ctx.fillStyle = '#fff'
            ctx.fillRect(0, 0, 480, 480)
          } else {
            ctx.drawImage(frame, 0, 0, 480, 480)
          }
        }
        paint()
        const timer = setInterval(() => {
          if (stream.active) paint()
          else clearInterval(timer)
        }, 250)
        return stream
      },
    })
    let watchCalls = 0
    let timers: number[] = []
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        watchPosition(success: PositionCallback) {
          watchCalls += 1
          const callIndex = watchCalls
          const age = callIndex === 1 ? 12_000 : 0
          const accuracy = callIndex === 1 ? 9.5 : 6.25
          const delay = callIndex === 1 ? 1_200 : 200
          timers.push(
            window.setTimeout(() => {
              const timestamp = Date.now() - age
               document.body.dataset[`readingTime${callIndex}`] = new Date(timestamp).toISOString()
               sessionStorage.setItem('nthawi-gps-ready', '1')
              success({ coords: { latitude: -13.98, longitude: 33.77, accuracy }, timestamp } as GeolocationPosition)
            }, delay),
          )
          return callIndex
        },
        clearWatch() {
          timers.forEach(clearTimeout)
          timers = []
        },
      },
    })
  }, { qrImage })

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')

    if (path === '/auth/me') {
      return route.fulfill(
        json(200, {
          user: { id: 'usr-1', fullName: 'Thandi Phiri', email: 'thandi@test.mw', phone: null },
          platformAdmin: false,
          memberships: [
            {
              organisationId: 'org-1',
              organisationSlug: 'chitsime',
              organisationName: 'Chitsime',
              role: 'employee',
              employeeId: 'emp-1',
              workplaceIds: ['wp-1'],
            },
          ],
        }),
      )
    }

    if (path === '/organisations/chitsime/attendance/me/today') {
      return route.fulfill(
        json(200, {
          organisation: {
            id: 'org-1',
            slug: 'chitsime',
            name: 'Chitsime',
            timezone: 'Africa/Blantyre',
            pinLength: 5,
            allowPinEntry: true,
            attendanceSecurity: 'required',
          },
          employee: {
            id: 'emp-1',
            organisationId: 'org-1',
            membershipId: 'mem-1',
            employeeCode: 'E-1',
            fullName: 'Thandi Phiri',
            email: 'thandi@test.mw',
            phone: null,
            position: 'Clerk',
            role: 'employee',
            employmentStartDate: '2026-11-01',
            employmentEndDate: null,
            status: 'active',
            createdAt: '2026-11-01T08:00:00Z',
            updatedAt: '2026-11-01T08:00:00Z',
            workplaceId: 'wp-1',
            scheduleId: 'sch-1',
            supervisedWorkplaceIds: [],
          },
          workplace: {
            id: 'wp-1',
            organisationId: 'org-1',
            name: 'Area 3 Shop',
            address: 'Area 3',
            latitude: -13.98,
            longitude: 33.77,
            radiusMeters: 100,
            maxAccuracyMetres: 50,
            timezone: 'Africa/Blantyre',
            policyVersion: 1,
            status: 'active',
            createdAt: '2026-11-01T08:00:00Z',
            updatedAt: '2026-11-01T08:00:00Z',
            geofenceEnabled: true,
            credentials: null,
          },
          schedule: {
            id: 'sch-1',
            organisationId: 'org-1',
            name: 'Day',
            days: [0, 1, 2, 3, 4, 5, 6],
            startTime: '08:00',
            endTime: '17:00',
            graceMinutes: 10,
            breakMinutes: 60,
            flexible: false,
            version: 1,
            status: 'ACTIVE',
            createdAt: '2026-11-01T08:00:00Z',
          },
        }),
      )
    }

    if (path === '/organisations/chitsime/attendance/attempts' && req.method() === 'POST') {
      attemptCount += 1
      const body = req.postDataJSON() as {
        action: string
        clientRequestId: string
        assertion: { id: string; clientDataJSON: string; authenticatorData: string; signature: string }
        credential: Record<string, unknown>
        location: { latitude: number; longitude: number; accuracyMetres: number; capturedAt: string }
      }
      requestIds.push(body.clientRequestId)
      attemptBodies.push({
        action: body.action,
        clientRequestId: body.clientRequestId,
        credential: body.credential,
        location: body.location,
      })
      expect(body.assertion).toEqual({
        id: 'AQID', clientDataJSON: 'BA', authenticatorData: 'BQY', signature: 'BwgJ',
      })
      if (attemptCount === 1) {
        expect(body.credential).toEqual({ method: 'QR', token: qrToken })
        expect(body.location).toEqual({
          latitude: -13.98,
          longitude: 33.77,
          accuracyMetres: 9.5,
          capturedAt: await page.locator('body').getAttribute('data-reading-time1'),
        })
        await new Promise((resolve) => setTimeout(resolve, 1_500))
        return route.fulfill(
          json(201, {
            success: false,
            attemptId: 'att-1',
            verificationStatus: 'REVIEW_REQUIRED',
            error: { code: 'stale_location', canRetry: true, canRequestCorrection: true },
          }),
        )
      }
      expect(body.credential).toEqual({ method: 'PIN', workplaceId: 'wp-1', pin: '48213' })
      expect(body.location).toEqual({
        latitude: -13.98,
        longitude: 33.77,
        accuracyMetres: 6.25,
        capturedAt: await page.locator('body').getAttribute('data-reading-time2'),
      })
      return route.fulfill(
        json(201, {
          success: true,
          data: {
            attemptId: 'att-2',
            attendanceId: 'rec-2',
            action: 'CHECK_IN',
            verificationStatus: 'ACCEPTED',
            method: 'PIN',
            distanceMetres: 0,
            workplace: { name: 'Area 3 Shop' },
            timezone: 'Africa/Blantyre',
            attendanceStatus: 'ON_TIME',
            record: {
              id: 'rec-2',
              organisationId: 'org-1',
              employeeId: 'emp-1',
              workplaceId: 'wp-1',
              date: '2026-12-03',
              scheduledStart: '08:00',
              scheduledEnd: '17:00',
              graceMinutes: 10,
              breakMinutes: 60,
              timezone: 'Africa/Blantyre',
              scheduledStartAt: '2026-12-03T06:00:00Z',
              scheduledEndAt: '2026-12-03T15:00:00Z',
              attendanceStatus: 'on_time',
              arrivalStatus: 'ON_TIME',
              sessionStatus: 'OPEN',
              grossDurationSeconds: null,
              checkIn: { at: '2026-12-03T06:01:00Z', method: 'pin', verification: 'verified' },
              checkOut: null,
            },
          },
        }),
      )
    }

    if (path === '/organisations/chitsime/attendance/security/assertion/options' && req.method() === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>
      assertionRequests.push(body)
      return route.fulfill(json(201, {
        challenge: 'AQID', rpId: 'localhost', timeout: 60_000, userVerification: 'required',
        allowCredentials: [{ type: 'public-key', id: 'AQID' }],
      }))
    }
    if (path === '/organisations/chitsime/attendance/security/me') return route.fulfill(json(200, [{
      id: 'registration-1', employeeId: 'emp-1', status: 'approved', createdAt: '2026-12-03T04:00:00Z',
      backupEligible: false, backedUp: false,
    }]))

    return route.fulfill(json(200, []))
  })

  await page.goto('/employee/clock')
  await page.getByRole('button', { name: 'Open camera' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Acquire a fresh location')

  await page.getByRole('button', { name: 'Enter PIN' }).click()
  await page.getByLabel('Workplace PIN').fill('48213')
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await expect(page.getByRole('heading', { name: 'Check-in recorded' })).toBeVisible()
  expect(requestIds).toHaveLength(2)
  expect(requestIds[1]).not.toBe(requestIds[0])
  expect(assertionRequests).toEqual(attemptBodies)
})

test('Phase 41 authentication 202 acceptance copy, clock-in eligibility states, and correction idempotency', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-09T12:00:00Z'))
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')
    if (path === '/auth/register' && req.method() === 'POST') {
      return route.fulfill(json(202, { accepted: true }))
    }
    if (path === '/auth/forgot-password' && req.method() === 'POST') {
      return route.fulfill(json(202, { accepted: true }))
    }
    return route.fulfill(json(401, { success: false, error: { code: 'UNAUTHENTICATED', message: 'Sign in' } }))
  })

  await page.goto('/register')
  await page.getByLabel('Your full name').fill('Test Owner')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByLabel('New password').fill('ValidPassword!123')
  await page.getByRole('button', { name: 'Create organisation' }).click()
  await expect(page.getByText(/Acceptance of this request does not confirm inbox delivery/i)).toBeVisible()
  await expect(page.getByText('Check your inbox')).toHaveCount(0)

  await page.goto('/forgot-password')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.getByRole('button', { name: 'Send recovery link' }).click()
  await expect(page.getByText(/Acceptance of this request does not confirm inbox delivery/i)).toBeVisible()

  let eligibility: Record<string, unknown> = {
    eligible: false,
    action: null,
    code: 'clock_in_window_not_open',
    message: 'Window opens at 06:30.',
    windowOpensAt: '2026-12-09T04:30:00Z',
    windowClosesAt: '2026-12-09T15:00:00Z',
  }
  const seenKeys: string[] = []
  let failCorrection = true
  let corrections: Record<string, unknown>[] = []

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')
    if (path === '/auth/me') {
      return route.fulfill(json(200, {
        user: { id: 'usr-1', fullName: 'Thandi Phiri', email: 'thandi@test.mw', phone: null },
        platformAdmin: false,
        memberships: [{ organisationId: 'org-1', organisationSlug: 'chitsime', organisationName: 'Chitsime', role: 'employee', employeeId: 'emp-1', workplaceIds: ['wp-1'] }],
      }))
    }
    if (path === '/organisations/chitsime/attendance/me/today') {
      return route.fulfill(json(200, {
        date: '2026-12-09',
        organisation: { id: 'org-1', slug: 'chitsime', name: 'Chitsime', timezone: 'Africa/Blantyre', pinLength: 5, allowPinEntry: true, attendanceSecurity: 'optional' },
        employee: { id: 'emp-1', organisationId: 'org-1', membershipId: 'mem-1', employeeCode: 'EMP-0001', fullName: 'Thandi Phiri', email: 'thandi@test.mw', position: 'Clerk', role: 'employee', status: 'active', createdAt: '2026-11-01T08:00:00Z', workplaceId: 'wp-1', scheduleId: 'sch-1', supervisedWorkplaceIds: [] },
        workplace: { id: 'wp-1', name: 'Area 3 Shop', address: 'Area 3', latitude: -13.98, longitude: 33.77, radiusMeters: 100, geofenceEnabled: true, timezone: 'Africa/Blantyre' },
        schedule: { id: 'sch-1', name: 'Day Shift', days: [0, 1, 2, 3, 4, 5, 6], startTime: '08:00', endTime: '17:00', graceMinutes: 10, breakMinutes: 60, flexible: false },
        scheduleDay: { dayOfWeek: 3, isRestDay: false, startTime: '08:00', endTime: '17:00', endsNextDay: false, breakMinutes: 60 },
        records: [],
        openSession: null,
        clockInEligibility: eligibility,
      }))
    }
    if (path === '/organisations/chitsime/attendance/me/history') return route.fulfill(json(200, []))
    if (path === '/organisations/chitsime/corrections/me') return route.fulfill(json(200, corrections))
    if (path === '/organisations/chitsime/corrections' && req.method() === 'POST') {
      const key = req.headers()['idempotency-key']
      const body = req.postDataJSON() as Record<string, unknown>
      expect(key).toBeTruthy()
      expect(body.clientRequestId).toBe(key)
      expect(body).toMatchObject({
        date: '2026-12-08',
        type: 'missed_check_out',
        proposedCheckOut: '17:00',
        reason: 'Forgot to clock out cleanly',
      })
      seenKeys.push(key)
      if (failCorrection) {
        failCorrection = false
        return route.fulfill(json(503, { success: false, error: { code: 'UNAVAILABLE', message: 'Temporary outage' } }))
      }
      const created = {
        id: 'cor-p41',
        organisationId: 'org-1',
        employeeId: 'emp-1',
        workplaceId: 'wp-1',
        date: body.date,
        type: body.type,
        proposedCheckIn: body.proposedCheckIn ?? null,
        proposedCheckOut: body.proposedCheckOut ?? null,
        reason: body.reason,
        supportingInfo: body.supportingInfo ?? null,
        status: 'pending',
        submittedAt: '2026-12-09T09:00:00Z',
        originalCheckInAt: null,
        originalCheckOutAt: null,
        history: [{ at: '2026-12-09T09:00:00Z', actorName: 'Thandi Phiri', action: 'submitted' }],
      }
      corrections = [created]
      return route.fulfill(json(201, created))
    }
    return route.fulfill(json(200, []))
  })

  await page.goto('/employee/clock')
  await expect(page.getByText('Clock-in window not open yet')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Enter PIN' })).toHaveCount(0)

  eligibility = {
    eligible: false,
    action: null,
    code: 'missing_schedule_assignment',
    message: null,
    windowOpensAt: null,
    windowClosesAt: null,
  }
  await page.reload()
  await expect(page.getByText('No work schedule assigned')).toBeVisible()

  await page.goto('/employee/history?action=correct-shift')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Shift date', { exact: true }).fill('2026-12-08')
  await dialog.getByRole('combobox', { name: 'Correction type' }).selectOption('missed_check_out')
  await dialog.getByLabel('Proposed check-out (optional)').fill('17:00')
  await dialog.getByLabel('Reason', { exact: true }).fill('Forgot to clock out cleanly')
  const submit = dialog.getByRole('button', { name: 'Submit for review', exact: true })
  await submit.click()
  await expect.poll(() => seenKeys.length).toBe(1)
  await expect(dialog.getByRole('alert')).toHaveCount(1)
  await expect(dialog.getByLabel('Reason', { exact: true })).toHaveValue('Forgot to clock out cleanly')
  await expect(dialog.getByLabel('Proposed check-out (optional)')).toHaveValue('17:00')
  await submit.click()
  await expect.poll(() => seenKeys.length).toBe(2)
  expect(seenKeys[1]).toBe(seenKeys[0])
  await expect(dialog).not.toBeVisible()
  const submitted = page.locator('.request').filter({ hasText: 'Forgot to clock out cleanly' })
  await expect(submitted).toHaveCount(1)
  await submitted.locator('summary').click()
  await expect(submitted.getByText('Forgot to clock out cleanly', { exact: true })).toBeVisible()
})

test('Phase 41 owner dashboard analytics renders KPIs, 6 charts, filters, empty/error states, and employee removal lifecycle', async ({ page }) => {
  let failAnalytics = true
  let analyticsQueries = 0
  let employeeRemoved = false
  let failDeleteWithConflict = true
  const analyticsPayload = {
    range: { from: '2026-12-03', to: '2026-12-09', timezone: 'Africa/Blantyre' },
    workforce: {
      total: 3,
      active: 2,
      invited: 1,
      awaitingActivation: 0,
      deactivated: 0,
      byWorkplace: [{ workplaceId: 'wp-1', workplaceName: 'Area 3 Shop', total: 3, active: 2, invited: 1, awaitingActivation: 0, deactivated: 0 }],
    },
    attendance: {
      expected: 4, checkedIn: 3, onTime: 2, late: 1, absent: 1, overdue: 0, notYet: 0,
      working: 0, incomplete: 1, checkedOut: 2, grossDurationSeconds: 57600,
      attendancePercent: 75, punctualityPercent: 66.7,
      scheduledEmployees: 2, presentEmployees: 2, absentEmployees: 1, lateEmployees: 1,
      missingClockOuts: 1, missingClockOutEmployees: 1,
    },
    trends: {
      daily: [
        { period: '2026-12-08', from: '2026-12-08', to: '2026-12-08', expected: 2, checkedIn: 2, onTime: 2, late: 0, absent: 0, overdue: 0, notYet: 0, working: 0, incomplete: 0, checkedOut: 2, grossDurationSeconds: 28800, attendancePercent: 100, punctualityPercent: 100, absentPercent: 0, latePercent: 0, completedHours: 8, averageCompletedHours: 8 },
        { period: '2026-12-09', from: '2026-12-09', to: '2026-12-09', expected: 2, checkedIn: 1, onTime: 0, late: 1, absent: 1, overdue: 0, notYet: 0, working: 0, incomplete: 1, checkedOut: 0, grossDurationSeconds: 28800, attendancePercent: 50, punctualityPercent: 0, absentPercent: 50, latePercent: 100, completedHours: 8, averageCompletedHours: 8 },
      ],
      weekly: [{ period: '2026-12-07', from: '2026-12-07', to: '2026-12-09', expected: 4, checkedIn: 3, onTime: 2, late: 1, absent: 1, overdue: 0, notYet: 0, working: 0, incomplete: 1, checkedOut: 2, grossDurationSeconds: 57600, attendancePercent: 75, punctualityPercent: 66.7, absentPercent: 25, latePercent: 33.3, completedHours: 16, averageCompletedHours: 8 }],
      monthly: [{ period: '2026-12', from: '2026-12-03', to: '2026-12-09', expected: 4, checkedIn: 3, onTime: 2, late: 1, absent: 1, overdue: 0, notYet: 0, working: 0, incomplete: 1, checkedOut: 2, grossDurationSeconds: 57600, attendancePercent: 75, punctualityPercent: 66.7, absentPercent: 25, latePercent: 33.3, completedHours: 16, averageCompletedHours: 8 }],
    },
    workingHours: {
      completedSessions: 2, incompleteSessions: 1, openSessions: 0,
      totalCompletedSeconds: 57600, totalCompletedHours: 16, averageCompletedSeconds: 28800, averageCompletedHours: 8,
      byWorkplace: [{ workplaceId: 'wp-1', workplaceName: 'Area 3 Shop', completedSessions: 2, incompleteSessions: 1, openSessions: 0, totalCompletedSeconds: 57600, totalCompletedHours: 16, averageCompletedSeconds: 28800, averageCompletedHours: 8 }],
      byEmployee: [{ employeeId: 'emp-2', employeeCode: 'EMP-0002', fullName: 'Thandiwe Phiri', completedSessions: 2, incompleteSessions: 1, openSessions: 0, totalCompletedSeconds: 57600, totalCompletedHours: 16, averageCompletedSeconds: 28800, averageCompletedHours: 8 }],
    },
  }

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/me') {
      return route.fulfill(json(200, {
        user: { id: 'usr-own', fullName: 'Linda Chirwa', email: 'linda@test.mw', phone: null },
        platformAdmin: false,
        memberships: [{ organisationId: 'org-1', organisationSlug: 'chitsime', organisationName: 'Chitsime', role: 'owner' }],
      }))
    }
    if (path === '/organisations/chitsime') {
      return route.fulfill(json(200, {
        id: 'org-1', slug: 'chitsime', name: 'Chitsime', contactEmail: 'hello@test.mw', timezone: 'Africa/Blantyre',
        onboardingStep: 'done', settings: { pinLength: 5, allowPinEntry: true, minGpsAccuracyMeters: 50, notifyLateArrivals: true, notifyMissedCheckouts: true, notifyCorrectionRequests: true, dailySummaryEmail: false },
        createdAt: '2026-11-01T08:00:00Z',
      }))
    }
    if (path === '/organisations/chitsime/workplaces') {
      return route.fulfill(json(200, [{ id: 'wp-1', name: 'Area 3 Shop', address: 'Area 3', latitude: -13.98, longitude: 33.77, radiusMeters: 100, geofenceEnabled: true, status: 'active', createdAt: '2026-11-01T08:00:00Z', credentials: null }]))
    }
    if (path === '/organisations/chitsime/employees') {
      const rows = [
        { id: 'emp-2', organisationId: 'org-1', employeeCode: 'EMP-0002', fullName: 'Thandiwe Phiri', email: 'thandi@test.mw', position: 'Cashier', role: 'employee', status: 'active', createdAt: '2026-11-01T08:00:00Z', workplaceId: 'wp-1', scheduleId: 'sch-1', supervisedWorkplaceIds: [] },
      ]
      return route.fulfill(json(200, employeeRemoved ? [] : rows))
    }
    if (path === '/organisations/chitsime/employees/emp-2' && req.method() === 'DELETE') {
      if (failDeleteWithConflict) {
        failDeleteWithConflict = false
        return route.fulfill(json(409, {
          success: false,
          error: { code: 'EMPLOYEE_HAS_ACTIVE_DEPENDENCIES', message: 'Reassign open attendance or correction dependencies before removing this employee.' },
        }))
      }
      employeeRemoved = true
      return route.fulfill({ status: 204, headers: { 'cache-control': 'no-store' } })
    }
    if (path === '/organisations/chitsime/dashboard/analytics') {
      analyticsQueries += 1
      if (failAnalytics) {
        failAnalytics = false
        return route.fulfill(json(503, { success: false, error: { code: 'UNAVAILABLE', message: 'Analytics temporarily unavailable' } }))
      }
      return route.fulfill(json(200, analyticsPayload))
    }
    return route.fulfill(json(200, []))
  })

  await page.goto('/workspace/chitsime/dashboard')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('region', { name: 'Workforce status' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Employees by workplace' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Attendance by shift' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Attendance, punctuality and absenteeism trends' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Working hours by workplace' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Working hours by employee' })).toBeVisible()
  await expect(page.getByText('16h 00m').first()).toBeVisible()
  const trendInterval = page.getByRole('combobox', { name: 'Trend interval', exact: true })
  await trendInterval.selectOption('weekly')
  await expect(trendInterval).toHaveValue('weekly')
  await page.getByRole('group', { name: 'Dashboard filters' }).getByRole('button', { name: /^Filters/ }).click()
  const filterPanel = page.getByRole('dialog', { name: 'Filters' })
  await filterPanel.getByRole('combobox', { name: 'Workplace', exact: true }).selectOption('wp-1')
  await filterPanel.getByRole('button', { name: 'Apply filters' }).click()
  await expect.poll(() => analyticsQueries).toBeGreaterThanOrEqual(3)

  await page.goto('/workspace/chitsime/employees/emp-2')
  await page.getByRole('button', { name: 'Remove employee', exact: true }).click()
  const removeDialog = page.getByRole('dialog')
  await expect(removeDialog.getByText(/Historical attendance records, audit logs/)).toContainText('identifier reservation are retained')
  const confirmRemoval = removeDialog.getByRole('button', { name: 'Permanently remove employee', exact: true })
  await expect(confirmRemoval).toBeDisabled()
  await removeDialog.getByRole('checkbox').check()
  await confirmRemoval.click()
  await expect(removeDialog.getByRole('alert')).toContainText('Resolve open attendance sessions and pending correction requests')
  await expect.poll(() => employeeRemoved).toBe(false)
  await confirmRemoval.click()
  await expect(page).toHaveURL(/\/workspace\/chitsime\/employees$/)
  await expect.poll(() => employeeRemoved).toBe(true)
})

test('employee allowance follows the server pilot switch and an enforced limit keeps its reason and entries', async ({ page }) => {
  // UI coverage over mocked responses, not release evidence: creation beyond
  // the former limit is proven against the real backend in
  // phase44-employee-creation.spec.ts.
  let enforced = false
  const posts: unknown[] = []
  const staff = ['Thandiwe Phiri', 'Chikondi Mwale', 'Tadala Kumwenda'].map((fullName, i) => ({
    id: `emp-${i + 2}`, organisationId: 'org-1', employeeCode: `EMP-000${i + 2}`, fullName, email: `staff${i + 2}@test.mw`,
    position: 'Cashier', role: 'employee', status: 'active', createdAt: '2026-11-01T08:00:00Z', workplaceId: null, scheduleId: null,
    supervisedWorkplaceIds: [],
  }))
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')
    if (path === '/auth/me') {
      return route.fulfill(json(200, {
        user: { id: 'usr-own', fullName: 'Linda Chirwa', email: 'linda@test.mw', phone: null },
        platformAdmin: false,
        memberships: [{ organisationId: 'org-1', organisationSlug: 'chitsime', organisationName: 'Chitsime', role: 'owner' }],
      }))
    }
    if (path === '/organisations/chitsime') {
      return route.fulfill(json(200, {
        id: 'org-1', slug: 'chitsime', name: 'Chitsime', contactEmail: 'hello@test.mw', timezone: 'Africa/Blantyre',
        onboardingStep: 'done', settings: { pinLength: 5, allowPinEntry: true, minGpsAccuracyMeters: 50, notifyLateArrivals: true, notifyMissedCheckouts: true, notifyCorrectionRequests: true, dailySummaryEmail: false },
        createdAt: '2026-11-01T08:00:00Z',
      }))
    }
    if (path === '/organisations/chitsime/subscription') {
      return route.fulfill(json(200, {
        organisationId: 'org-1', planId: 'micro', status: 'trialing', trialEndsAt: '2026-12-26T08:00:00Z', currentPeriodEnd: null,
        activeEmployees: 3, employeeLimitEnforced: enforced,
      }))
    }
    if (path === '/plans') {
      return route.fulfill(json(200, [
        { id: 'micro', name: 'Micro', minEmployees: 1, maxEmployees: 3, monthlyPrice: 5000 },
        { id: 'starter', name: 'Starter', minEmployees: 4, maxEmployees: 10, monthlyPrice: 12500 },
      ]))
    }
    if (path === '/organisations/chitsime/employees' && req.method() === 'POST') {
      posts.push(req.postDataJSON())
      return route.fulfill(json(409, { success: false, error: { code: 'EMPLOYEE_LIMIT_REACHED', message: 'Employee limit reached for the current plan.' } }))
    }
    if (path === '/organisations/chitsime/employees') return route.fulfill(json(200, staff))
    return route.fulfill(json(200, []))
  })

  // Pilot: no allowance gauge, upgrade prompt or limit on the subscription page.
  await page.goto('/workspace/chitsime/employees')
  const allowance = page.getByRole('region', { name: 'Employee allowance' })
  await expect(allowance).toContainText('Free pilot')
  await expect(allowance).toContainText('3 active or invited')
  await expect(allowance.getByRole('progressbar')).toHaveCount(0)
  await expect(allowance.getByRole('link')).toHaveCount(0)
  await page.goto('/workspace/chitsime/subscription')
  await expect(page.getByText('Free pilot: employee limits are not applied')).toBeVisible()
  await expect(page.getByText('3 / 3')).toHaveCount(0)

  // Enforced: the gauge returns and a refused creation keeps the reason and entries.
  enforced = true
  await page.goto('/workspace/chitsime/employees')
  await expect(allowance).toContainText('3 / 3 employees')
  await expect(allowance).toContainText('allowance is full')
  await page.getByRole('button', { name: 'Add employee' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Full name').fill('Yamikani Banda')
  await dialog.getByLabel('Email address').fill('yamikani@test.mw')
  await dialog.getByLabel('Position').fill('Cashier')
  await dialog.getByRole('button', { name: 'Create invitation' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Your employee allowance has been reached')
  await expect(dialog.getByRole('alert').getByRole('link', { name: 'Review subscription' })).toHaveAttribute('href', '/workspace/chitsime/subscription')
  await expect(dialog.getByLabel('Full name')).toHaveValue('Yamikani Banda')
  await expect(dialog.getByLabel('Email address')).toHaveValue('yamikani@test.mw')
  await expect(dialog.getByText('has been saved')).toHaveCount(0)
  expect(posts).toHaveLength(1)
})


test('prepared employee can reopen offline clock and retain both unverified events', async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.clock.setFixedTime(new Date('2026-12-04T06:59:00Z'))
  await page.goto('/sign-in')
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(true)
  // Seed only a prepared shift, not authenticated pages or attendance credentials.
  await page.goto('/offline-attendance.html')
  await page.evaluate(() => {
    localStorage.removeItem('nthawi.signed-out')
    const now = Date.now()
    localStorage.setItem('nthawi.offline-permit.v1', JSON.stringify({ userId: 'offline-user', organisationId: 'offline-org', employeeId: 'offline-employee',
      date: new Date(now).toISOString().slice(0, 10), timezone: 'Africa/Blantyre',
      start: now - 3600_000, end: now + 3600_000, preparedAt: now, expiresAt: now + 7 * 3600_000, checkInRecorded: false }))
  })
  await context.setOffline(true)
  try {
    await page.goto('/employee/home')
    await expect(page.getByRole('heading', { name: 'Offline attendance' })).toBeVisible()
    await page.getByRole('button', { name: 'Save arrival' }).click()
    const saved = page.locator('#saved')
    await expect(saved).toContainText('Arrival at 08:59')
    await expect(saved).toContainText('Saved on this device · Waiting to sync')
    await expect(saved).toContainText('after departure or shift end')
    await expect(saved).toBeInViewport()
    await page.clock.setFixedTime(new Date('2026-12-04T07:05:00Z'))
    await page.reload()
    await expect(saved).toContainText('Arrival at 08:59')
    await expect(page.getByRole('button', { name: 'Save arrival' })).toBeDisabled()
    await page.getByRole('button', { name: 'Save departure' }).click()
    await expect(saved).toContainText('Departure at 09:05')
    await page.reload()
    await expect(saved).toContainText('Arrival at 08:59 · Departure at 09:05')
    await expect(saved).toContainText('Waiting to sync')
    await expect(saved).not.toContainText('after departure or shift end')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.getByRole('button', { name: 'Save departure' })).toBeDisabled()
    await expect(page.getByText('This is not a verified clock-in or clock-out.', { exact: false })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
})
