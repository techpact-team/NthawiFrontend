import { expect, test, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { acceptInvitation, newOwner, onboard, signIn } from './live-helpers'

/*
 * FE-17 measurement against the real backend and a production build. Records
 * navigation timing, the moment the route's API data finished loading, LCP,
 * JavaScript transferred, duplicate API reads per navigation, idle polling and
 * offline-draft synchronization time. Numbers go to the test annotations and,
 * when NTHAWI_PERF_OUT is set, to that JSON file.
 *
 * Regression guard: a single navigation must not read the same API resource twice.
 */
type Sample = {
  route: string
  ttfb: number
  domContentLoaded: number
  load: number
  lcp: number
  dataSettled: number
  jsKbTransferred: number
  jsKbDecoded: number
  jsFiles: number
  apiReads: number
  duplicateReads: string[]
}

const RUNS = Number(process.env.NTHAWI_PERF_RUNS || 3)
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
const round = (value: number) => Math.round(value)

async function measure(page: Page, route: string, path: string): Promise<Sample> {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await expect(page.locator('.brand-loading')).toHaveCount(0)
  // API reads come from this document's own Resource Timing entries, so requests
  // still in flight from the previous page can never be counted here.
  const timing = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    const scripts = resources.filter(r => r.initiatorType === 'script' || /\.js(\?|$)/.test(r.name))
    const api = resources.filter(r => r.name.includes('/api/v1/'))
    const lcp = (window as unknown as { __lcp?: number }).__lcp ?? 0
    return {
      ttfb: nav.responseStart,
      domContentLoaded: nav.domContentLoadedEventEnd,
      load: nav.loadEventEnd,
      lcp,
      dataSettled: Math.max(nav.domContentLoadedEventEnd, ...api.map(r => r.responseEnd)),
      jsTransferred: scripts.reduce((sum, r) => sum + r.transferSize, 0),
      jsDecoded: scripts.reduce((sum, r) => sum + r.decodedBodySize, 0),
      jsFiles: scripts.length,
      reads: api.filter(r => r.initiatorType === 'fetch' || r.initiatorType === 'xmlhttprequest')
        .map(r => { const url = new URL(r.name); return `${url.pathname}${url.search}` }),
    }
  })
  const reads = timing.reads
  const seen = new Set<string>()
  const duplicateReads = reads.filter(read => seen.has(read) || !seen.add(read))
  return {
    route,
    ttfb: round(timing.ttfb),
    domContentLoaded: round(timing.domContentLoaded),
    load: round(timing.load),
    lcp: round(timing.lcp),
    dataSettled: round(timing.dataSettled),
    jsKbTransferred: round(timing.jsTransferred / 1024),
    jsKbDecoded: round(timing.jsDecoded / 1024),
    jsFiles: timing.jsFiles,
    apiReads: reads.length,
    duplicateReads,
  }
}

/** Median of RUNS fresh navigations (first visit primes the HTTP cache, as for a returning user). */
async function profile(page: Page, route: string, path: string) {
  const samples: Sample[] = []
  for (let run = 0; run < RUNS; run += 1) samples.push(await measure(page, route, path))
  const pick = (key: keyof Omit<Sample, 'route' | 'duplicateReads'>) => median(samples.map(s => s[key] as number))
  return {
    route,
    ttfb: pick('ttfb'),
    domContentLoaded: pick('domContentLoaded'),
    load: pick('load'),
    lcp: pick('lcp'),
    dataSettled: pick('dataSettled'),
    jsKbTransferredFirstVisit: samples[0].jsKbTransferred,
    jsKbDecoded: pick('jsKbDecoded'),
    jsFiles: pick('jsFiles'),
    apiReads: pick('apiReads'),
    duplicateReads: [...new Set(samples.flatMap(s => s.duplicateReads))],
  }
}

const recordLcp = () => {
  new PerformanceObserver(list => {
    const entries = list.getEntries()
    ;(window as unknown as { __lcp?: number }).__lcp = entries[entries.length - 1]?.startTime
  }).observe({ type: 'largest-contentful-paint', buffered: true })
}

test('FE-17 performance profile of the main owner and employee journeys', async ({ browser, request }) => {
  test.setTimeout(600_000)
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const employeeEmail = `perf-${suffix}@nthawi.test`
  const owner = await newOwner(browser, request, `perf-${suffix}`)
  await owner.page.addInitScript(recordLcp)
  const creation = owner.page.waitForRequest(r => r.url().endsWith('/employees') && r.method() === 'POST')
  await onboard(owner.page, owner.context, { name: 'Tamanda Gondwe', email: employeeEmail })
  const template = await creation

  // A realistic directory: the owner's own creation request, replayed for more people.
  const directorySize = Number(process.env.NTHAWI_PERF_EMPLOYEES || 40)
  const created = await owner.page.evaluate(async ({ url, body, client, size, tag }) => {
    let ok = 1
    const statuses: number[] = []
    for (let index = 1; index < size; index += 1) {
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Nthawi-Request': '1', 'X-Nthawi-Client': client },
        body: JSON.stringify({ ...body, clientRequestId: crypto.randomUUID(),
          fullName: `Perf Employee ${index}`, email: `perf-${tag}-${index}@nthawi.test` }),
      })
      statuses.push(response.status)
      if (response.ok) ok += 1
      else break
    }
    return { ok, statuses: [...new Set(statuses)] }
  }, { url: template.url(), body: template.postDataJSON() as Record<string, unknown>,
    client: template.headers()['x-nthawi-client'] ?? '', size: directorySize, tag: suffix })

  const results: Record<string, unknown>[] = []
  const anonymous = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const visitor = await anonymous.newPage()
  await visitor.addInitScript(recordLcp)
  results.push(await profile(visitor, 'public landing', '/'))
  results.push(await profile(visitor, 'sign in', '/sign-in'))
  await anonymous.close()

  results.push(await profile(owner.page, 'employer dashboard', `/workspace/${owner.slug}/dashboard`))
  results.push(await profile(owner.page, `employee list (${created.ok} people)`, `/workspace/${owner.slug}/employees`))
  results.push(await profile(owner.page, 'attendance (owner)', `/workspace/${owner.slug}/attendance`))

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await context.addInitScript(recordLcp)
  const page = await context.newPage()
  page.on('dialog', d => void d.accept())
  await acceptInvitation(page, request, employeeEmail)
  await signIn(page, employeeEmail, /\/employee\/home$/)
  results.push(await profile(page, 'employee dashboard', '/employee/home'))
  results.push(await profile(page, 'attendance context (clock)', '/employee/clock'))

  // Idle polling: API reads per page while both dashboards stay open for 65 s.
  const idle: Record<string, string[]> = { employer: [], employee: [] }
  const count = (key: string) => (r: import('@playwright/test').Request) => {
    if (r.method() === 'GET' && r.url().includes('/api/v1/')) idle[key].push(new URL(r.url()).pathname)
  }
  await owner.page.goto(`/workspace/${owner.slug}/dashboard`)
  await page.goto('/employee/home')
  await Promise.all([owner.page.waitForLoadState('networkidle'), page.waitForLoadState('networkidle')])
  owner.page.on('request', count('employer'))
  page.on('request', count('employee'))
  await page.waitForTimeout(65_000)
  owner.page.removeAllListeners('request')
  page.removeAllListeners('request')

  // Offline synchronization: from reconnecting to the server confirming the review request.
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), { timeout: 30_000 }).toBe(true)
  const panel = page.getByRole('region', { name: 'Offline attendance' })
  await panel.getByRole('button', { name: 'Prepare offline attendance' }).click()
  await expect(panel.getByText('This shift is prepared for offline capture.')).toBeVisible()
  await context.setOffline(true)
  await page.goto('/employee/home')
  await page.getByRole('button', { name: 'Save arrival' }).click()
  await page.getByRole('button', { name: 'Save departure' }).click()
  await expect(page.locator('#saved')).toContainText('Departure')
  const reconnectedAt = Date.now()
  await context.setOffline(false)
  await expect(page.getByRole('region', { name: 'Offline attendance' }).getByRole('status'))
    .toContainText('submitted for employer review', { timeout: 60_000 })
  const offlineSyncMs = Date.now() - reconnectedAt

  const report = {
    frontend: test.info().project.use.baseURL,
    runsPerRoute: RUNS,
    directory: created,
    routes: results,
    idlePolling65s: Object.fromEntries(Object.entries(idle).map(([k, v]) => [k, { reads: v.length, paths: [...new Set(v)] }])),
    offlineSyncMs,
  }
  test.info().annotations.push({ type: 'performance', description: JSON.stringify(report) })
  if (process.env.NTHAWI_PERF_OUT) writeFileSync(process.env.NTHAWI_PERF_OUT, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))

  for (const route of results) expect(route.duplicateReads, `${route.route} reads an API resource twice`).toEqual([])
  await context.close()
  await owner.context.close()
})
