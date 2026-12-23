import { expect, test, type Page, type Route } from '@playwright/test'
import type { components } from '../docs/contracts/v1/api-types'
import { captureEvidence } from './release-evidence'

type Schema = components['schemas']
const org = '/organisations/chitsime'
const todayPath = `${org}/attendance/me/today`
const directoryPath = `${org}/attendance/security/me`
const optionsPath = `${org}/attendance/security/registration/options`
const registrationPath = `${org}/attendance/security/registration`
const friday = { dayOfWeek: 5, startTime: '08:00', endTime: '17:00', endsNextDay: false, breakMinutes: 30 }
const monday = { dayOfWeek: 1, startTime: '21:15', endTime: '06:30', endsNextDay: true, breakMinutes: 45 }
const reference = 'NTW-TEST-123'
const reviewId = '10000000-0000-4000-8000-000000000001'
const workingDate = '2026-12-04'

function shiftContext(date = workingDate, day: Schema['AttendanceScheduleDayResponse'] | null = { ...friday, isRestDay: false }) {
  return {
    date,
    organisation: { id: 'org-1', slug: 'chitsime', name: 'Chitsime', timezone: 'Africa/Blantyre', attendanceSecurity: 'required' },
    employee: { id: 'emp-1', fullName: 'Thandi Phiri', status: 'active', scheduleId: day ? 'sch-1' : null },
    workplace: { id: 'site-1', name: 'Main Gate', address: 'Lilongwe' },
    schedule: day ? {
      id: 'sch-1', name: 'Weekly schedule', days: [1, 5], startTime: monday.startTime, endTime: monday.endTime,
      graceMinutes: 5, breakMinutes: 45, workingDays: [monday, friday],
    } : null,
    scheduleDay: day, records: [], openSession: null,
  }
}

function credential(status: Schema['PersonalCredentialStatus']['status']) {
  return {
    id: reviewId, attendanceDeviceId: reference, status, employeeId: 'emp-1',
    backupEligible: false, backedUp: false, createdAt: '2026-12-01T10:00:00Z',
  }
}

function failure(route: Route, status: number, code: string) {
  return route.fulfill({ status, json: { success: false, error: { code, message: 'Server detail' } } })
}

async function employeeApi(page: Page, respond: (route: Route, path: string) => Promise<void>) {
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (path === '/auth/me') return route.fulfill({ json: {
      user: { id: 'user-1', fullName: 'Thandi Phiri' },
      platformAdmin: false,
      memberships: [{ organisationId: 'org-1', organisationSlug: 'chitsime', organisationName: 'Chitsime', role: 'employee', employeeId: 'emp-1' }],
    } })
    return respond(route, path)
  })
}

function readiness(
  state: Schema['EmployeeResponse']['attendanceRegistrationState'],
  approved = state === 'registered_and_approved',
) {
  return { attendanceRegistrationState: state, attendanceReady: approved, approvedAttendanceDeviceId: approved ? reference : null }
}

test('offline PIN check-in keeps the arrival time through reconnection and employer review submission', async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.clock.setFixedTime(new Date('2026-12-04T06:59:00Z')) // 08:59 in Blantyre
  const shift = shiftContext()
  const submissions: { proposedCheckIn: string }[] = []
  await employeeApi(page, async (route, path) => {
    if (path === todayPath) return route.fulfill({ json: {
      ...shift,
      organisation: { ...shift.organisation, pinLength: 5, allowPinEntry: true },
      employee: { ...shift.employee, ...readiness('registered_and_approved') },
      records: [{ date: workingDate, scheduledStartAt: '2026-12-04T06:00:00Z',
        scheduledEndAt: '2026-12-04T15:00:00Z', timezone: shift.organisation.timezone }],
    } })
    if (path === org + '/corrections' && route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      submissions.push(body)
      return route.fulfill({ status: 201, json: { ...body, status: 'pending', history: [] } })
    }
    return route.fulfill({ json: path === directoryPath ? [credential('approved')] : [] })
  })
  page.on('dialog', dialog => void dialog.accept())
  await page.goto('/employee/clock')
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(true)
  const panel = page.getByRole('region', { name: 'Offline attendance' })
  await panel.getByRole('button', { name: 'Prepare offline attendance' }).click()
  await expect(panel).toContainText('Ready offline')
  await page.getByRole('button', { name: 'Enter PIN' }).click()
  await page.getByLabel('Workplace PIN').fill('48213')
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  const saved = panel.getByRole('listitem')
  await expect(saved).toContainText('Arrival at 08:59')
  await expect(saved).toContainText('Saved on this device · Waiting to sync')
  await expect(saved).toBeInViewport({ ratio: 1 })
  // A fixed navigation bar or floating button must not cover the confirmation.
  expect(await saved.evaluate(row => {
    const rect = row.getBoundingClientRect()
    return [rect.top + 4, rect.bottom - 4].every(y => row.contains(document.elementFromPoint(rect.right - 8, y)))
  })).toBe(true)
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2026-12-04T07:05:00Z'))
  await context.setOffline(false)
  await page.goto('/employee/home')
  await expect(saved).toContainText('Arrival at 08:59')
  await expect(saved).toContainText('Waiting to sync')
  expect(submissions).toHaveLength(0)
  await panel.getByRole('button', { name: 'Send saved times for review' }).click()
  await expect(panel.getByRole('status')).toContainText('submitted for employer review')
  await expect(panel).not.toContainText('Waiting to sync')
  expect(submissions.map(body => body.proposedCheckIn)).toEqual(['08:59'])
})

test('Home uses the organisation-local roster instead of the weekly summary or actual punches', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-03T22:30:00Z')) // Friday in Blantyre.
  let context = shiftContext()
  await employeeApi(page, (route, path) => route.fulfill({
    json: path === todayPath ? {
      ...context,
      employee: { ...context.employee, ...readiness('registered_and_approved') },
      records: [{ date: context.date, scheduledStart: '07:00', scheduledEnd: '16:00', checkIn: { at: '2026-12-04T06:21:00Z' } }],
    } : [credential('approved')],
  }))
  await page.setViewportSize({ width: 390, height: 850 })
  await page.goto('/employee/home')
  const shift = page.getByRole('region', { name: 'Your shift' })
  await expect(shift).toContainText('8:00 AM – 5:00 PM')
  await expect(page.getByText('08:21', { exact: true })).toBeVisible()
  await expect(page.getByText('Device registered.')).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText(/Attendance ID|Device ID|NTW-TEST|10000000-0000/)
  await expect(page.getByRole('link', { name: 'Register device' })).toHaveCount(0)
  await captureEvidence(page, 'employee-approved')

  await page.getByRole('link', { name: 'Schedule', exact: true }).click()
  await expect(page.getByRole('row', { name: /Monday.*9:15 PM.*6:30 AM.*\(\+1 day\)/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /Friday.*8:00 AM.*5:00 PM/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /Tuesday.*Rest day/ })).toBeVisible()

  context = shiftContext('2026-12-07', { ...monday, startTime: '22:30', isRestDay: false })
  await page.goto('/employee/home')
  await expect(shift).toContainText('10:30 PM – 6:30 AM')
  await expect(shift).toContainText('Overnight shift · ends next day')
})

test('Home distinguishes rest days, an open overnight shift and no assignment', async ({ page }) => {
  const restDay = { dayOfWeek: 6, isRestDay: true, startTime: null, endTime: null, endsNextDay: false }
  let context = shiftContext('2026-12-05', restDay)
  let openSession: object | null = null
  await employeeApi(page, (route, path) => route.fulfill({
    json: path === todayPath ? { ...context, openSession, employee: { ...context.employee, ...readiness('not_registered') } } : [],
  }))
  await page.goto('/employee/home')
  const shift = page.getByRole('region', { name: 'Your shift' })
  await expect(shift).toContainText('Rest day')
  openSession = { date: workingDate, scheduledStart: '22:00', scheduledEnd: '06:30', checkIn: { at: '2026-12-04T20:05:00Z' } }
  await page.reload()
  await expect(shift).toContainText('10:00 PM – 6:30 AM')
  await expect(shift.getByRole('link', { name: 'Clock out' })).toBeVisible()
  openSession = null
  context = shiftContext('2026-12-05', null)
  await page.reload()
  await expect(shift).toContainText('No shift assigned.')
})

test('a failed roster request shows retry and never looks like an empty shift', async ({ page }) => {
  let respond: () => void = () => {}
  const firstResponse = new Promise<void>((resolve) => { respond = resolve })
  let failNext = true
  await employeeApi(page, async (route, path) => {
    if (path !== todayPath) return route.fulfill({ json: [] })
    if (failNext) {
      failNext = false
      await firstResponse
      return failure(route, 503, 'UNAVAILABLE')
    }
    return route.fulfill({ json: shiftContext() })
  })
  await page.goto('/employee/home')
  const shift = page.getByRole('region', { name: 'Your shift' })
  await expect(shift.getByRole('status')).toContainText('Loading your shift')
  respond()
  await expect(shift.getByRole('alert')).toHaveText('Your shift could not be loaded.')
  await expect(shift).not.toContainText(/—|No shift assigned|Rest day/)
  await shift.getByRole('button', { name: 'Try again' }).click()
  await expect(shift).toContainText('8:00 AM – 5:00 PM')
})

test('home registration follows employer authorisation and shows pending and revoked states', async ({ page }) => {
  let state: Schema['EmployeeResponse']['attendanceRegistrationState'] = 'not_registered'
  let historyRequests = 0
  await employeeApi(page, (route, path) => {
    if (path.endsWith('/attendance/me/history')) {
      historyRequests += 1
      return failure(route, 503, 'UNAVAILABLE')
    }
    return route.fulfill({
      json: path === todayPath ? { ...shiftContext(), employee: { id: 'emp-1', ...readiness(state) } }
        : path === directoryPath && state === 'revoked' ? [credential('revoked')] : [],
    })
  })
  await page.setViewportSize({ width: 390, height: 850 })
  await page.goto('/employee/home')
  await expect(page.getByText('Registration required.')).toBeVisible()
  await expect(page.getByText('Ask your employer to verify your identity and issue a registration code.')).toBeVisible()
  await captureEvidence(page, 'employee-unregistered')
  await page.getByRole('link', { name: 'Open device setup' }).click()
  await expect(page).toHaveURL(/\/employee\/device-setup$/)
  await expect(page.getByText(/Ask your employer to verify your identity/)).toBeVisible()
  await expect(page.getByLabel('One-time registration code')).toHaveCount(0)
  state = 'pending_registration'
  await page.getByRole('button', { name: 'Check registration status' }).click()
  await expect(page.getByLabel('One-time registration code')).toBeVisible()
  await captureEvidence(page, 'device')

  state = 'pending_approval'
  await page.goto('/employee/home')
  await expect(page.getByText('Registration pending. Awaiting employer approval.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open device setup' })).toHaveCount(0)

  state = 'revoked'
  await page.reload()
  await expect(page.getByText('Device registration revoked.')).toBeVisible()
  await expect(page.getByText('Ask your employer to authorise a replacement device.')).toBeVisible()
  await page.getByRole('link', { name: 'Manage device' }).click()
  await expect(page.getByText('Device registration revoked.', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Request a replacement' })).toBeVisible()
  expect(historyRequests).toBe(0)
})

test('Device navigation is single-line, aligned, keyboard focusable and touch-sized at all target widths', async ({ page }) => {
  await employeeApi(page, (route, path) => route.fulfill({ json: path === todayPath ? shiftContext() : [] }))
  await page.goto('/employee/home')
  const nav = page.getByRole('navigation', { name: 'Employee navigation' })
  const device = nav.getByRole('link', { name: 'Device', exact: true })
  await expect(nav.getByRole('link')).toHaveCount(5)
  for (const width of [320, 360, 390, 414, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    const entries = await nav.getByRole('link').evaluateAll((links) => links.map((link) => {
      const label = link.querySelector('span')!
      const text = document.createRange()
      text.selectNodeContents(label)
      const target = link.getBoundingClientRect()
      const icon = link.querySelector('svg')!.getBoundingClientRect()
      return { width: target.width, height: target.height, top: target.top, left: target.left, right: target.right,
        labelLines: text.getClientRects().length, labelFits: label.scrollWidth <= link.clientWidth,
        iconWidth: icon.width, iconHeight: icon.height }
    }))
    expect(entries).toHaveLength(5)
    for (const entry of entries) {
      expect(entry.width, `${width}px target width`).toBeGreaterThanOrEqual(44)
      expect(entry.height, `${width}px target height`).toBe(entries[0].height)
      expect(entry.height).toBeGreaterThanOrEqual(44)
      expect(entry.top).toBe(entries[0].top)
      expect(entry.left).toBeGreaterThanOrEqual(0)
      expect(entry.right).toBeLessThanOrEqual(width)
      expect(entry.labelLines).toBe(1)
      expect(entry.labelFits).toBe(true)
      expect([entry.iconWidth, entry.iconHeight]).toEqual([17, 17])
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await nav.getByRole('link', { name: 'Home' }).focus()
  await page.keyboard.press('Tab')
  await expect(device).toBeFocused()
  expect(await device.evaluate((link) => link.matches(':focus-visible'))).toBe(true)
  await page.keyboard.press('Enter')
  await expect(device).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Set up your attendance device' })).toBeVisible()
})

for (const [status, code, message] of [
  [403, 'INVALID_REGISTRATION_CODE', /may have expired.*fresh code/],
  [403, 'RECENT_LOGIN_REQUIRED', /sign in again before registering/],
  [404, 'NOT_FOUND', /Device registration is unavailable/],
] as const) {
  test(`registration options ${code} produces visible guidance and no duplicate write`, async ({ page }) => {
    let options = 0
    let registrations = 0
    let respond: () => void = () => {}
    const release = new Promise<void>((resolve) => { respond = resolve })
    await employeeApi(page, async (route, path) => {
      if (path === optionsPath) {
        options += 1
        expect(route.request().postDataJSON()).toEqual({ registrationCode: 'A'.repeat(22) })
        await release
        return failure(route, status, code)
      }
      if (path === registrationPath) registrations += 1
      return route.fulfill({ json: path === todayPath
        ? { ...shiftContext(), employee: { id: 'emp-1', ...readiness('pending_registration') } } : [] })
    })
    await page.goto('/employee/home')
    await page.getByRole('link', { name: 'Open device setup' }).click()
    const input = page.getByLabel('One-time registration code')
    await input.fill('A'.repeat(22))
    await input.press('Enter')
    await expect(page.getByRole('button', { name: 'Verifying with your device…' })).toBeDisabled()
    await page.keyboard.press('Enter')
    respond()
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible()
    expect(options).toBe(1)
    expect(registrations).toBe(0)
  })
}

test('a rejected WebAuthn verification explains how to restart supervised setup', async ({ page }) => {
  const authenticator = await page.context().newCDPSession(page)
  await authenticator.send('WebAuthn.enable')
  await authenticator.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
      hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
    },
  })
  let completion = 0
  await employeeApi(page, async (route, path) => {
    if (path === optionsPath) return route.fulfill({ status: 201, json: {
      challenge: Buffer.alloc(32, 1).toString('base64url'),
      rp: { name: 'Nthawi', id: new URL(route.request().url()).hostname },
      user: { name: 'test@example.test', displayName: 'Employee Test', id: 'AQID' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { userVerification: 'required' },
      excludeCredentials: [],
    } })
    if (path === registrationPath) {
      completion += 1
      const payload = route.request().postDataJSON()
      expect(payload).toMatchObject({ id: expect.any(String), clientDataJSON: expect.any(String), attestationObject: expect.any(String) })
      return failure(route, 403, 'INVALID_REGISTRATION_RESPONSE')
    }
    return route.fulfill({ json: path === todayPath
      ? { ...shiftContext(), employee: { id: 'emp-1', ...readiness('pending_registration') } } : [] })
  })
  await page.goto('/employee/home')
  await page.getByRole('link', { name: 'Open device setup' }).click()
  await page.getByLabel('One-time registration code').fill('A'.repeat(22))
  await page.getByRole('button', { name: 'Verify attendance device' }).click()
  await expect(page.getByRole('alert').filter({ hasText: /fresh code.*attendance phone/ })).toBeVisible()
  await expect(page.getByText('Registration pending', { exact: true })).toHaveCount(0)
  expect(completion).toBe(1)
})

test('device setup displays all 4 backend deviceRegistration statuses without exposing raw device IDs', async ({ page }) => {
  let status: 'registered' | 'required' | 'pending' | 'revoked' = 'required'
  await employeeApi(page, (route, path) => {
    if (path === `${org}/attendance/security/status`) {
      return route.fulfill({
        json: {
          status,
          detail:
            status === 'registered'
              ? 'registered_and_approved'
              : status === 'pending'
                ? 'pending_approval'
                : status === 'revoked'
                  ? 'revoked'
                  : 'not_registered',
          policy: 'required',
          deviceRequired: true,
          canClockInWithDevice: status === 'registered',
          approvedDeviceReference: status === 'registered' ? reference : null,
          revocationReason: status === 'revoked' ? 'lost' : null,
        },
      })
    }
    if (path === directoryPath) {
      return route.fulfill({
        json: status === 'registered' ? [credential('approved')] : status === 'pending' ? [credential('pending')] : status === 'revoked' ? [credential('revoked')] : [],
      })
    }
    if (path === todayPath) {
      return route.fulfill({ json: shiftContext() })
    }
    return route.fulfill({ json: [] })
  })

  for (const [nextStatus, expectedText] of [
    ['required', 'Registration required.'],
    ['pending', 'Registration pending.'],
    ['revoked', 'Device registration revoked.'],
    ['registered', 'Device registered.'],
  ] as const) {
    status = nextStatus
    await page.goto('/employee/device-setup')
    await expect(page.getByText(expectedText, { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(reviewId)
    await expect(page.getByRole('main')).not.toContainText(reference)
  }
})
