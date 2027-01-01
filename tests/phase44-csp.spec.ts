import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { acceptInvitation, newOwner, onboard, signIn } from './live-helpers'

/* Content-Security-Policy against the production build (live suite). */

async function watch(context: BrowserContext) {
  await context.addInitScript(() => {
    const seen: string[] = ((window as unknown as { __csp: string[] }).__csp = [])
    addEventListener('securitypolicyviolation', (event) =>
      seen.push(`${event.effectiveDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}`))
  })
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])

test('documents carry an enforced nonce policy; static offline pages have no inline code', async ({ request }) => {
  const first = await request.get('/sign-in')
  const second = await request.get('/sign-in')
  const policy = first.headers()['content-security-policy']
  expect(policy).toBeTruthy()
  expect(first.headers()['content-security-policy-report-only']).toBeUndefined()
  expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/)
  for (const forbidden of ["'unsafe-eval'", "script-src 'self' 'unsafe-inline'", '*']) expect(policy).not.toContain(forbidden)
  expect(policy).toContain("object-src 'none'")
  expect(policy).toContain("frame-ancestors 'self'")
  const nonce = (header: string) => header.match(/'nonce-([^']+)'/)![1]
  expect(nonce(policy)).not.toBe(nonce(second.headers()['content-security-policy']))
  const html = await first.text()
  const scripts = html.match(/<script\b[^>]*>/g) ?? []
  expect(scripts.length).toBeGreaterThan(0)
  for (const tag of scripts) expect(tag).toContain(`nonce="${nonce(policy)}"`)

  for (const path of ['/offline.html', '/offline-attendance.html']) {
    const response = await request.get(path)
    expect(response.headers()['content-security-policy']).toContain("script-src 'self';")
    const body = await response.text()
    expect(body).not.toMatch(/<script>|\son[a-z]+=/i)
  }
})

test('public, owner, map and employee pages raise no CSP violations', async ({ browser, request }) => {
  test.setTimeout(240_000)
  const visitor = await browser.newContext()
  await watch(visitor)
  const page = await visitor.newPage()
  for (const path of ['/', '/pricing', '/sign-in', '/register', '/forgot-password', '/offline.html', '/offline-attendance.html']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    expect(await violations(page), path).toEqual([])
  }
  // The offline page's controls now come from /offline.js.
  await page.goto('/offline.html')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await visitor.close()

  const suffix = `csp${Date.now()}`
  const owner = await newOwner(browser, request, suffix)
  await watch(owner.context)
  const employeeEmail = `csp-employee-${suffix}@nthawi.test`
  await owner.page.goto(`/workspace/${owner.slug}/dashboard`)
  await onboard(owner.page, owner.context, { name: 'Chikondi Phiri', email: employeeEmail })
  for (const section of ['dashboard', 'attendance', 'employees', 'workplaces', 'schedules', 'reports', 'settings', 'subscription']) {
    await owner.page.goto(`/workspace/${owner.slug}/${section}`)
    await owner.page.waitForLoadState('networkidle')
    expect(await violations(owner.page), section).toEqual([])
  }
  // A real map: style, tiles, sprites and glyphs from the configured provider, rendered in a blob worker.
  await owner.page.goto(`/workspace/${owner.slug}/workplaces`)
  await owner.page.getByRole('link', { name: 'Market Stall' }).click()
  // A failed style fetch can remove the canvas before the first Playwright
  // poll. Observe it from the start and still require a visible map canvas.
  await owner.page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const canvas = document.querySelector('.map canvas')
      if (!canvas || !canvas.getClientRects().length || getComputedStyle(canvas).visibility === 'hidden') return
      document.documentElement.dataset.mapCanvasSeen = 'true'
      observer.disconnect()
    })
    observer.observe(document.body, { childList: true, subtree: true })
  })
  await owner.page.getByRole('button', { name: 'View map' }).click()
  await expect(owner.page.locator('html')).toHaveAttribute('data-map-canvas-seen', 'true')
  // When the tile service is unreachable, Chromium can leave the MapLibre
  // worker request open after the coordinate fallback has already appeared.
  const fallback = owner.page.getByText('The map couldn’t load.', { exact: true })
  await Promise.race([
    owner.page.waitForLoadState('networkidle'),
    fallback.waitFor({ state: 'visible' }),
  ])
  if (await fallback.isVisible()) {
    await expect(owner.page.getByRole('img', { name: /Coordinate preview of the saved workplace/ })).toBeVisible()
    await expect(owner.page.getByRole('link', { name: /View pin on OpenStreetMap/ })).toBeVisible()
  } else {
    await expect(owner.page.locator('.map canvas')).toBeVisible()
  }
  expect(await violations(owner.page), 'workplace map').toEqual([])
  await owner.context.close()

  const employee = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await watch(employee)
  const employeePage = await employee.newPage()
  await acceptInvitation(employeePage, request, employeeEmail)
  await signIn(employeePage, employeeEmail, /\/employee\//)
  for (const path of ['/employee/home', '/employee/clock', '/employee/history', '/employee/schedule', '/employee/profile']) {
    await employeePage.goto(path)
    await employeePage.waitForLoadState('networkidle')
    expect(await violations(employeePage), path).toEqual([])
  }
  // The service worker registers under the policy.
  await expect.poll(() => employeePage.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(true)
  await employee.close()
})
