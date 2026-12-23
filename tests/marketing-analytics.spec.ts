import { expect, test, type Page } from '@playwright/test'
import { NextRequest } from 'next/server'
import { clarityId, clientCookie, measurementId, preferenceCookie, sessionCookie } from '../lib/analytics/config'
import { applicationCookies, conversion } from '../lib/analytics/conversions'

const site = 'https://nthawi.tech'
const google = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId
const clarity = 'https://www.clarity.ms/tag/' + clarityId

// Serve the local build under the production origin, without ever calling the
// real website or analytics providers. All external traffic is intercepted.
async function sandbox(page: Page, base: string) {
  const requests: string[] = []
  await page.routeWebSocket('**/*', () => {})
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== site) {
      requests.push(url.href)
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
    }
    if (url.pathname.startsWith('/api/')) {
      return route.fulfill({ status: 200, json: url.pathname.endsWith('/plans') ? [] : null })
    }
    const response = await route.fetch({ url: base + url.pathname + url.search, maxRedirects: 0 })
    await route.fulfill({ response })
  })
  return requests
}

test.use({ serviceWorkers: 'block' })

test.afterEach(async ({ page }) => {
  // Drain Next.js route prefetches before Playwright tears down the context.
  await page.goto('about:blank')
  await page.unrouteAll({ behavior: 'wait' })
})

test('public analytics requires consent and can be withdrawn', async ({ page, baseURL }) => {
  const requests = await sandbox(page, baseURL!)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(site + '/?ref=producthunt')
  await expect(page.getByRole('button', { name: 'Decline all' })).toBeVisible()
  expect(requests).toEqual([])
  await page.getByText('Decline all').click()
  await page.reload()
  await page.getByText('Cookie settings', { exact: true }).click()
  expect(requests).toEqual([])
  await page.getByText('Google Analytics only').click()
  await expect.poll(() => requests.slice()).toEqual([google])
  await page.getByText('Cookie settings', { exact: true }).click()
  await page.getByText('Allow both').click()
  await expect.poll(() => requests.slice()).toEqual([google, clarity])
  await page.getByText('Cookie settings', { exact: true }).click()
  await Promise.all([page.waitForEvent('load'), page.getByText('Decline all').click()])
  await expect(page.getByText('Cookie settings', { exact: true })).toBeVisible()
  expect(requests).toEqual([google, clarity])
  expect(await page.evaluate(() => !!window.clarity || !!window.gtag)).toBe(false)
})

test('pricing, trial intent and the transition into a private document', async ({ page, baseURL }) => {
  const requests = await sandbox(page, baseURL!)
  await page.goto(site + '/')
  await page.getByText('Allow both').click()
  await expect.poll(() => requests.length).toBe(2)
  await page.getByRole('link', { name: 'Full pricing' }).click()
  await expect(page).toHaveURL(site + '/pricing')
  await expect.poll(() => page.evaluate(() =>
    window.dataLayer?.some(args => args[0] === 'event' && args[1] === 'view_pricing'))).toBe(true)
  expect(requests).toHaveLength(2)
  // The click handler runs during capture, before the document unloads.
  const link = page.getByRole('link', { name: 'Start a free trial', exact: true }).first()
  const count = await link.evaluate(el => {
    el.addEventListener('click', e => e.preventDefault(), { once: true })
    if (el instanceof HTMLAnchorElement) el.click()
    return window.dataLayer?.filter(args => args[1] === 'trial_click').length
  })
  expect(count).toBe(1)
  await link.click()
  await expect(page).toHaveURL(site + '/register')
  await expect(page.getByRole('heading', { name: 'Create your organisation' })).toBeVisible()
  expect(await page.evaluate(() => !!window.clarity || !!window.gtag)).toBe(false)
  expect(requests).toHaveLength(2)
})

test('unexpected parameters, private pages and global privacy control stay untracked', async ({ page, context, baseURL }) => {
  const requests = await sandbox(page, baseURL!)
  await context.addCookies([{ name: preferenceCookie, value: 'all', url: site, secure: true }])
  for (const path of ['/?token=private', '/pricing?email=person%40example.test', '/sign-in', '/reset-password?token=test']) {
    const response = await page.goto(site + path)
    await expect(page.locator('h1').first()).toBeVisible()
    if (path.startsWith('/sign') || path.startsWith('/reset')) {
      const policy = response!.headers()['content-security-policy']
      expect(policy).toBeTruthy()
      expect(policy).not.toMatch(/clarity\.ms|google-analytics|googletagmanager/)
    }
  }
  await page.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }))
  await page.goto(site + '/')
  await expect(page.locator('h1')).toBeVisible()
  expect(requests).toEqual([])
})

test('only successful activation and workplace creation can emit minimal GA4 conversions', () => {
  const cookies = `${preferenceCookie}=metrics; ${clientCookie}=123.456; ${sessionCookie}=9001`
  const request = (cookie: string) => new NextRequest(site + '/api/v1/auth/verify-email', {
    method: 'POST', headers: { origin: site, cookie },
  })
  const req = request(cookies)
  expect(conversion(req, 'auth/register', 202)).toBeUndefined()
  expect(conversion(req, 'auth/verify-email', 400)).toBeUndefined()
  expect(conversion(req, 'organisations/example/workplaces', 409)).toBeUndefined()
  expect(conversion(req, 'organisations/example/attendance/attempts', 201)).toBeUndefined()
  expect(conversion(request(cookies.replace('metrics', 'off')), 'auth/verify-email', 204)).toBeUndefined()
  expect(conversion(request(cookies.replace('123.456', 'untrusted')), 'auth/verify-email', 204)).toBeUndefined()
  expect(conversion(req, 'auth/verify-email', 204)?.events[0].name).toBe('sign_up')
  expect(conversion(req, 'organisations/example/workplaces', 201)).toEqual({
    client_id: '123.456',
    consent: { ad_user_data: 'DENIED', ad_personalization: 'DENIED' },
    events: [{ name: 'workplace_created', params: { session_id: 9001, engagement_time_msec: 1 } }],
  })
  expect(applicationCookies(cookies + '; _ga=123; _clck=abc; ws_session=original')).toBe('ws_session=original')
})
