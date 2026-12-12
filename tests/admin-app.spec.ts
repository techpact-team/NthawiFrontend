import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { settleAnimations } from './axe-settle'

/** Automated WCAG 2.2 A/AA regression check; not a conformance claim on its own. */
async function expectNoAxeViolations(page: Page, label: string) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await settleAnimations(page)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).exclude('nextjs-portal').analyze()
  expect(violations.map(v => `${label} [${v.id}] ${v.help}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([])
}

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    status,
    contentType: 'application/json',
    headers: { 'cache-control': 'no-store', ...headers },
    body: JSON.stringify(body),
  }
}

test('dedicated admin origin requires TOTP, restores its isolated session, and signs out', async ({
  page,
  request,
}) => {
  let authenticated = false
  let loginPayload: Record<string, unknown> | null = null
  let logoutCalls = 0
  const admin = { id: 'adm-1', fullName: 'Platform Ops', email: 'ops@nthawi.test', phone: null }

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')

    if (path === '/platform/auth/me') {
      return authenticated
        ? route.fulfill(json(200, admin))
        : route.fulfill(json(401, {
            success: false,
            error: { code: 'UNAUTHENTICATED', message: 'Sign-in failed.' },
            message: 'Sign-in failed.',
          }))
    }
    if (path === '/platform/auth/login' && req.method() === 'POST') {
      loginPayload = req.postDataJSON() as Record<string, unknown>
      expect(req.headers()['x-nthawi-request']).toBe('1')
      expect(req.headers()['x-nthawi-client']).toBe('36.1')
      authenticated = loginPayload.otp === '654321'
      return authenticated
        ? route.fulfill(json(200, admin, {
            'set-cookie': 'ws_admin_session=isolated; Path=/api/v1/platform; HttpOnly; SameSite=Strict',
          }))
        : route.fulfill(json(401, {
            success: false,
            error: { code: 'UNAUTHENTICATED', message: 'Sign-in failed.' },
            message: 'Sign-in failed.',
          }))
    }
    if (path === '/platform/auth/logout' && req.method() === 'POST') {
      logoutCalls += 1
      authenticated = false
      return route.fulfill({ status: 204, headers: {
        'cache-control': 'no-store',
        'set-cookie': 'ws_admin_session=; Path=/api/v1/platform; HttpOnly; SameSite=Strict; Max-Age=0',
      } })
    }
    if (path === '/platform/organisations' || path === '/platform/payments' || path === '/plans') {
      return route.fulfill(json(200, []))
    }
    if (path === '/platform/health') {
      return route.fulfill(json(200, { checkedAt: '2026-12-04T08:00:00Z', services: [] }))
    }
    return route.fulfill(json(404, {
      success: false,
      error: { code: 'NOT_FOUND', message: 'Not found.' },
      message: 'Not found.',
    }))
  })

  await page.goto('/')
  await expect(page).toHaveURL(/\/admin\/sign-in$/)
  await expect(page.getByRole('heading', { name: 'Super Admin sign in' })).toBeVisible()
  await expectNoAxeViolations(page, 'admin sign-in')
  const otp = page.getByLabel('Authenticator code')
  await expect(otp).toHaveAttribute('required', '')
  await page.getByLabel('Email address').fill('ops@nthawi.test')
  await page.getByLabel('Password').fill('very-secure-passphrase')
  await otp.fill('654321')
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page).toHaveURL(/\/platform\/dashboard$/)
  expect(loginPayload).toEqual({
    email: 'ops@nthawi.test',
    password: 'very-secure-passphrase',
    otp: '654321',
  })
  await expect(page.getByRole('heading', { name: 'Platform overview' })).toBeVisible()
  await expectNoAxeViolations(page, 'platform overview')
  for (const width of [320, 360, 390, 414, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  const adminCookie = (await page.context().cookies()).find((cookie) => cookie.name === 'ws_admin_session')
  expect(adminCookie).toMatchObject({ httpOnly: true, path: '/api/v1/platform' })
  expect(await page.evaluate(() => document.cookie)).not.toContain('ws_admin_session')

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Platform overview' })).toBeVisible()
  await page.getByLabel('Account menu').click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/admin\/sign-in$/)
  expect(logoutCalls).toBe(1)

  const ordinaryTenantRoute = await request.get('/api/v1/organisations')
  expect(ordinaryTenantRoute.status()).toBe(404)
  const wrongOrigin = await request.post('/api/v1/platform/auth/login', {
    headers: {
      origin: 'https://untrusted.example',
      'x-nthawi-request': '1',
      'x-nthawi-client': '36.1',
      'content-type': 'application/json',
    },
    data: { email: admin.email, password: 'password', otp: '654321' },
  })
  expect(wrongOrigin.status()).toBe(403)
})

test('Super Admin enforces private onboarding, invitation activation with TOTP, mandatory-TOTP recovery, and admin management', async ({
  page,
  request,
}) => {
  expect((await request.get('/admin/register')).status()).toBe(404)
  await page.goto('/admin/sign-in')
  await expect(page.getByRole('link', { name: /register/i })).toHaveCount(0)

  const inviteToken = 'A'.repeat(43)
  let currentStatus: 'ACTIVE' | 'SUSPENDED' = 'ACTIVE'
  let invitedPayload: Record<string, unknown> | null = null
  const admins = [
    {
      id: 'padm-1',
      userId: 'adm-1',
      email: 'ops@nthawi.test',
      fullName: 'Platform Ops',
      userStatus: 'ACTIVE',
      status: 'ACTIVE',
      mfaEnrolled: true,
      createdAt: '2026-11-01T08:00:00Z',
      activatedAt: '2026-11-01T08:15:00Z',
      revokedAt: null,
      lastLoginAt: '2026-12-08T08:00:00Z',
    },
    {
      id: 'padm-2',
      userId: 'adm-2',
      email: 'backup@nthawi.test',
      fullName: 'Backup Admin',
      userStatus: 'ACTIVE',
      status: 'ACTIVE',
      mfaEnrolled: true,
      createdAt: '2026-11-02T08:00:00Z',
      activatedAt: '2026-11-02T08:15:00Z',
      revokedAt: null,
      lastLoginAt: null,
    },
  ]

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace('/api/v1', '')

    if (path === '/platform/auth/invitations/preview' && req.method() === 'POST') {
      expect(req.postDataJSON()).toEqual({ token: inviteToken })
      return route.fulfill(json(200, {
        email: 'new-admin@nthawi.test',
        fullName: 'New Super Admin',
        kind: 'invite',
        status: 'pending',
        expiresAt: '2026-12-12T08:00:00Z',
        emailVerified: false,
        hasExistingAccount: false,
        mfaEnrolmentStarted: false,
      }))
    }
    if (path === '/platform/auth/invitations/enrol' && req.method() === 'POST') {
      expect(req.postDataJSON()).toEqual({ token: inviteToken, password: 'AdminStrongPassword!123' })
      return route.fulfill(json(200, {
        secret: 'JBSWY3DPEHPK3PXP',
        otpauthUri: 'otpauth://totp/Nthawi%20Admin:new-admin@nthawi.test?secret=JBSWY3DPEHPK3PXP&issuer=Nthawi%20Admin',
        issuer: 'Nthawi Admin',
        accountName: 'new-admin@nthawi.test',
        expiresAt: '2026-12-12T08:00:00Z',
      }))
    }
    if (path === '/platform/auth/invitations/activate' && req.method() === 'POST') {
      expect(req.postDataJSON()).toEqual({ token: inviteToken, otp: '123456' })
      return route.fulfill(json(200, {
        id: 'padm-new',
        userId: 'usr-new',
        email: 'new-admin@nthawi.test',
        fullName: 'New Super Admin',
        status: 'ACTIVE',
        activatedAt: '2026-12-09T09:00:00Z',
      }))
    }
    if (path === '/platform/auth/forgot-password' && req.method() === 'POST') {
      return route.fulfill(json(202, { accepted: true }))
    }
    if (path === '/platform/auth/reset-password' && req.method() === 'POST') {
      expect(req.postDataJSON()).toEqual({
        token: inviteToken,
        password: 'RotatedPassword!456',
        otp: '654321',
      })
      return route.fulfill({ status: 204, headers: { 'cache-control': 'no-store' } })
    }
    if (path === '/platform/auth/me') {
      return route.fulfill(json(200, {
        id: 'adm-1',
        fullName: 'Platform Ops',
        email: 'ops@nthawi.test',
        phone: null,
      }))
    }
    if (path === '/platform/admins' && req.method() === 'GET') {
      return route.fulfill(json(200, admins.map((a) => (a.id === 'padm-2' ? { ...a, status: currentStatus } : a))))
    }
    if (path === '/platform/admins/invitations' && req.method() === 'GET') {
      return route.fulfill(json(200, []))
    }
    if (path === '/platform/admins/invitations' && req.method() === 'POST') {
      invitedPayload = req.postDataJSON() as Record<string, unknown>
      return route.fulfill(json(201, {
        id: 'pinv-1',
        email: invitedPayload.email,
        fullName: invitedPayload.fullName,
        kind: 'invite',
        status: 'pending',
        expiresAt: '2026-12-11T09:00:00Z',
        acceptedAt: null,
        revokedAt: null,
        emailVerifiedAt: null,
        createdAt: '2026-12-09T09:00:00Z',
      }))
    }
    if (path === '/platform/admins/padm-2/status' && req.method() === 'PATCH') {
      const body = req.postDataJSON() as { status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED' }
      if (body.status === 'REVOKED') {
        return route.fulfill(json(409, {
          success: false,
          error: { code: 'LAST_ADMIN_PROTECTED', message: 'Last active admin protected.' },
          message: 'Last active admin protected.',
        }))
      }
      currentStatus = body.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE'
      return route.fulfill(json(200, { ...admins[1], status: currentStatus }))
    }
    if (path === '/platform/audit-logs') {
      return route.fulfill(json(200, [{
        id: 'aud-1',
        userId: 'adm-1',
        actorUserId: 'adm-1',
        targetUserId: null,
        action: 'PLATFORM_LOGIN_SUCCEEDED',
        metadata: { email: 'ops@nthawi.test' },
        createdAt: '2026-12-09T08:00:00Z',
      }]))
    }
    if (path === '/platform/mail/status') {
      return route.fulfill(json(200, {
        queued: 1,
        sending: 0,
        accepted: 2,
        temporaryFailure: 0,
        permanentFailure: 0,
        exhausted: 0,
        providerAcceptanceOnly: true,
        confirmedDeliverySupported: false,
        recentFailures: [],
      }))
    }
    return route.fulfill(json(200, []))
  })

  await page.goto(`/admin/activate?token=${inviteToken}`)
  await expect(page.getByText('New Super Admin')).toBeVisible()
  await expect(page).toHaveURL(/\/admin\/activate$/)
  await page.getByLabel('Establish password').fill('AdminStrongPassword!123')
  await page.getByLabel('Confirm password').fill('AdminStrongPassword!123')
  await page.getByRole('button', { name: 'Continue to authenticator setup' }).click()
  await expect(page.getByLabel('Authenticator manual setup key')).toContainText('JBSWY3DPEHPK3PXP')
  await expect(page.getByAltText('Super Admin authenticator QR code')).toBeVisible()
  await expectNoAxeViolations(page, 'admin MFA enrolment')
  await page.getByLabel('Authenticator code').fill('123456')
  await page.getByRole('button', { name: 'Verify MFA and activate' }).click()
  await expect(page.getByText('Super Admin access activated')).toBeVisible()

  await page.goto('/admin/forgot-password')
  await expect(page.getByLabel('Email address')).toBeVisible()
  await expectNoAxeViolations(page, 'admin forgot password')
  await page.getByLabel('Email address').fill('ops@nthawi.test')
  await page.getByRole('button', { name: 'Send recovery link' }).click()
  await expect(page.getByText(/does not confirm inbox delivery/i)).toBeVisible()

  await page.goto(`/admin/reset-password?token=${inviteToken}`)
  await expect(page).toHaveURL(/\/admin\/reset-password$/)
  await expect(page.getByLabel('Authenticator code')).toHaveAttribute('required', '')
  await expectNoAxeViolations(page, 'admin reset password')
  await page.locator('input[name="password"][type="password"]').fill('RotatedPassword!456')
  await page.locator('input[name="confirmPassword"][type="password"]').fill('RotatedPassword!456')
  await page.getByLabel('Authenticator code').fill('654321')
  await page.getByRole('button', { name: 'Reset password' }).click()
  await expect(page.getByText('Your Super Admin password has been reset and existing sessions were revoked.')).toBeVisible()

  await page.goto('/platform/administrators')
  await expect(page.getByRole('heading', { name: 'Super administrators' })).toBeVisible()
  await expect(page.getByText(/do not confirm inbox receipt/i)).toBeVisible()
  await expectNoAxeViolations(page, 'super administrators')
  await page.getByRole('button', { name: 'Invite administrator' }).click()
  const inviteDialog = page.getByRole('dialog')
  await expect(inviteDialog.getByLabel('Full name')).toBeVisible()
  await expectNoAxeViolations(page, 'invite administrator dialog')
  await inviteDialog.getByLabel('Full name').fill('Third Operator')
  await inviteDialog.getByLabel('Work email').fill('third@nthawi.test')
  await inviteDialog.getByRole('button', { name: 'Create invitation' }).click()
  expect(invitedPayload).toEqual({ fullName: 'Third Operator', email: 'third@nthawi.test' })
  await page.getByRole('row', { name: /Backup Admin/ }).getByRole('button', { name: 'Revoke access' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke access' }).click()
  await expect(page.getByText(/The last operational platform administrator cannot be suspended or revoked/i)).toBeVisible()
})
