import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { MAILPIT_URL, newOwner, onboard, PASSWORD, signIn, sql } from './live-helpers'

/*
 * FE-08.8 / Journey 11: one person employed by organisations A and B. An offline
 * draft captured for A is never shown or submitted under B, survives the switch,
 * and is submitted exactly once under A's organisation and employee identity.
 */
/** Both organisations invite the same address: wait for an invitation link not used yet. */
async function nextInvitation(request: APIRequestContext, email: string, used: Set<string>) {
  const deadline = Date.now() + 90_000
  while (Date.now() < deadline) {
    const list = await (await request.get(`${MAILPIT_URL}/api/v1/messages`)).json() as
      { messages?: { ID: string; To?: { Address?: string }[] }[] }
    for (const message of (list.messages ?? []).filter(m => m.To?.some(to => to.Address?.toLowerCase() === email))) {
      const detail = await (await request.get(`${MAILPIT_URL}/api/v1/message/${message.ID}`)).json() as { Text?: string; HTML?: string }
      const link = `${detail.Text ?? ''}\n${detail.HTML ?? ''}`.match(/https?:\/\/[^\s<>"']+\/invitation\?token=[^\s<>"']+/)
      if (link) {
        const url = new URL(link[0])
        const path = `${url.pathname}${url.search}`
        if (!used.has(path)) { used.add(path); return path }
      }
    }
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  throw new Error('Timed out waiting for a second invitation email')
}
const usedLinks = new Set<string>()
async function accept(page: Page, request: APIRequestContext, email: string) {
  await page.goto(await nextInvitation(request, email, usedLinks))
  await page.getByLabel(/^(New password|Your existing password)/).fill(PASSWORD)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText(/Your account is ready|invitation (has been )?accepted/i)).toBeVisible()
}

test('offline drafts stay with their organisation when the employee switches organisations', async ({ browser, request }) => {
  test.setTimeout(360_000)
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const email = `orgswitch-${suffix}@nthawi.test`
  const a = await newOwner(browser, request, `${suffix}a`)
  await onboard(a.page, a.context, { name: 'Tamanda Gondwe', email })
  await a.context.close()
  const b = await newOwner(browser, request, `${suffix}b`)
  await onboard(b.page, b.context, { name: 'Tamanda Gondwe', email })
  await b.context.close()
  const orgName = (slug: string) => sql(`select name from organisations where slug='${slug}'`)
  const [nameA, nameB] = [orgName(a.slug), orgName(b.slug)]
  const employeeA = sql(`select id from employees where email='${email}' and organisation_id='${a.orgId}'`)
  const employeeB = sql(`select id from employees where email='${email}' and organisation_id='${b.orgId}'`)
  const corrections = (id: string) => Number(sql(`select count(*) from attendance_corrections where employee_id='${id}'`))

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  page.on('dialog', d => void d.accept())
  const posts: { org: string; body: string }[] = []
  page.on('request', r => {
    const match = r.method() === 'POST' && r.url().match(/\/organisations\/([^/]+)\/corrections$/)
    if (match) posts.push({ org: match[1], body: r.postData() ?? '' })
  })
  await accept(page, request, email)
  await accept(page, request, email)

  // Online: open organisation A's employee clock and prepare the shift.
  await signIn(page, email, /\/(employee\/home|workspaces)$/)
  await page.goto('/workspaces')
  await page.getByRole('article').filter({ hasText: nameA }).getByRole('button', { name: 'Open employee time clock' }).click()
  await expect(page).toHaveURL(/\/employee\/home$/)
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), { timeout: 30_000 }).toBe(true)
  const panel = page.getByRole('region', { name: 'Offline attendance' })
  await panel.getByRole('button', { name: 'Prepare offline attendance' }).click()
  await expect(panel.getByText('This shift is prepared for offline capture.')).toBeVisible()

  // Offline: capture an unverified shift for A.
  await context.setOffline(true)
  await page.goto('/employee/home')
  await expect(page.getByRole('heading', { name: 'Offline attendance' })).toBeVisible()
  await page.getByRole('button', { name: 'Save arrival' }).click()
  await page.getByRole('button', { name: 'Save departure' }).click()
  await expect(page.locator('#saved')).toContainText('Departure')
  // Switching is unavailable offline: the shell offers no organisation choice and
  // never names B; the organisation picker falls back to the public offline page.
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(nameB)
  await page.goto('/workspaces')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You’re offline')
  for (const name of [nameA, nameB]) await expect(page.locator('body')).not.toContainText(name)
  await expect(page.locator('body')).not.toContainText(/Arrival|Departure/)
  expect(await page.evaluate(id => localStorage.getItem(`nthawi.selectedOrg:${id}`), sql(`select id from users where email='${email}'`)))
    .toBe(a.slug)

  // Reconnect while A's first delivery fails in transit, so the draft is still unsent.
  await page.route(`**/api/v1/organisations/${a.slug}/corrections`, route =>
    route.request().method() === 'POST' ? route.abort('failed') : route.continue())
  await context.setOffline(false)
  await page.goto('/employee/home')
  await expect(panel).toContainText('waiting to retry')
  expect(corrections(employeeA)).toBe(0)

  // The account menu is a <details>; open it only when it is closed.
  const switchTo = async (name: string) => {
    const menu = page.locator('details').filter({ hasText: email })
    if (!(await menu.evaluate(d => (d as HTMLDetailsElement).open))) await menu.locator('summary').click()
    await page.getByRole('combobox', { name: 'Switch employee organisation' }).selectOption({ label: name })
  }

  // Switch to B: A's draft is neither listed nor sent, and stays on the device.
  await switchTo(nameB)
  await expect(panel).toBeVisible()
  await expect(panel).not.toContainText('saved shift')
  await expect(panel).not.toContainText('waiting to retry')
  await page.waitForTimeout(2000)
  expect(posts.filter(p => p.org === b.slug)).toHaveLength(0)
  expect(corrections(employeeB)).toBe(0)
  const stored = await page.evaluate(() => new Promise<number>((resolve, reject) => {
    const open = indexedDB.open('nthawi-offline-v1')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const count = open.result.transaction('review-batches').objectStore('review-batches').count()
      count.onsuccess = () => resolve(count.result)
      count.onerror = () => reject(count.error)
    }
  }))
  expect(stored).toBe(1)

  // Back to A with the network healthy: the same sealed draft is submitted once, under A.
  await page.unroute(`**/api/v1/organisations/${a.slug}/corrections`)
  await switchTo(nameA)
  // The draft is back under A, still in its retry back-off; the employee sends it now.
  await expect(panel).toContainText('1 saved shift on this device')
  await expect(panel).toContainText('waiting to retry (attempt 1 failed)')
  await panel.getByRole('button', { name: 'Send saved times for review' }).click()
  await expect(panel.getByRole('status')).toContainText('submitted for employer review')
  const toA = posts.filter(p => p.org === a.slug)
  expect(toA.length).toBeGreaterThanOrEqual(2)
  expect(new Set(toA.map(p => p.body)).size).toBe(1) // every delivery was byte-identical
  expect(posts.filter(p => p.org === b.slug)).toHaveLength(0)
  expect(sql(`select count(*)||':'||min(status)||':'||min(correction_type) from attendance_corrections where employee_id='${employeeA}'`))
    .toMatch(/^1:pending:connection_failed$/i)
  expect(corrections(employeeB)).toBe(0)
  expect(Number(sql(`select count(*) from attendance_sessions where employee_id in ('${employeeA}','${employeeB}')`))).toBe(0)
  await page.waitForTimeout(1500)
  expect(corrections(employeeA)).toBe(1)
  await context.close()
})
