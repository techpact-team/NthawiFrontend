import { execFileSync } from 'node:child_process'
import { expect, type APIRequestContext, type Browser, type BrowserContext, type Page } from '@playwright/test'

/* Shared helpers for Phase 44 live specs (real backend, database and Mailpit). */
export const MAILPIT_URL = process.env.NTHAWI_MAILPIT_URL || 'http://localhost:58025'
const DB_CONTAINER = process.env.NTHAWI_TEST_DB_CONTAINER || 'nthawi-phase35b-test-db-1'
const DB_NAME = process.env.NTHAWI_TEST_DB_NAME || 'nthawi35b'
export const PASSWORD = 'VeryStrongNthawiPassphrase2026!'

export function sql(statement: string) {
  return execFileSync('docker', ['exec', DB_CONTAINER, 'psql', '-U', 'postgres', '-d', DB_NAME, '-Atc', statement],
    { encoding: 'utf8' }).trim()
}

export async function emailLink(request: APIRequestContext, recipient: string, path: '/activate' | '/invitation') {
  const deadline = Date.now() + 90_000
  while (Date.now() < deadline) {
    const list = await (await request.get(`${MAILPIT_URL}/api/v1/messages`)).json() as
      { messages?: { ID: string; To?: { Address?: string }[] }[] }
    for (const message of (list.messages ?? []).filter(m => m.To?.some(to => to.Address?.toLowerCase() === recipient))) {
      const detail = await (await request.get(`${MAILPIT_URL}/api/v1/message/${message.ID}`)).json() as { Text?: string; HTML?: string }
      const link = `${detail.Text ?? ''}\n${detail.HTML ?? ''}`.match(new RegExp(`https?://[^\\s<>"']+${path}\\?token=[^\\s<>"']+`))
      if (link) { const url = new URL(link[0]); return `${url.pathname}${url.search}` }
    }
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  throw new Error(`Timed out waiting for the ${path} email`)
}

export async function signIn(page: Page, email: string, landing: RegExp) {
  await page.goto('/sign-in')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(landing)
}

/**
 * Completes onboarding: a workplace, an all-day, every-day schedule (so a
 * current shift always exists), and a first employee assigned to both.
 */
export async function onboard(owner: Page, ownerContext: BrowserContext, employee: { name: string; email: string }) {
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
  await owner.getByLabel('Full name').fill(employee.name)
  await owner.getByLabel('Email address').fill(employee.email)
  await owner.getByLabel('Position').fill('Stall attendant')
  await owner.locator('select[name="workplaceId"]').selectOption({ label: 'Market Stall' })
  await owner.locator('select[name="scheduleId"]').selectOption({ label: 'All-day shift' })
  const created = owner.waitForResponse(r => r.url().endsWith('/employees') && r.request().method() === 'POST')
  await owner.getByRole('button', { name: 'Create invitation' }).click()
  expect((await created).status()).toBe(201)
}

/** Adds another employee on the same workplace and schedule from the directory. */
export async function addEmployee(owner: Page, slug: string, employee: { name: string; email: string }) {
  await owner.goto(`/workspace/${slug}/employees`)
  await owner.getByRole('button', { name: 'Add employee' }).click()
  const dialog = owner.getByRole('dialog')
  await dialog.getByLabel('Full name').fill(employee.name)
  await dialog.getByLabel('Email address').fill(employee.email)
  await dialog.getByLabel('Position').fill('Stall attendant')
  await dialog.locator('select[name="workplaceId"]').selectOption({ label: 'Market Stall' })
  await dialog.locator('select[name="scheduleId"]').selectOption({ label: 'All-day shift' })
  await dialog.getByRole('button', { name: 'Create invitation' }).click()
  await expect(dialog.getByText(`${employee.name} has been saved.`)).toBeVisible()
}

/** Accepts an emailed invitation in the given page (sets the shared test password). */
export async function acceptInvitation(page: Page, request: APIRequestContext, email: string) {
  await page.goto(await emailLink(request, email, '/invitation'))
  await page.getByLabel('New password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText('Your account is ready')).toBeVisible()
}

/** Registers and activates an owner on a new Micro trial; returns the signed-in page and slug. */
export async function newOwner(browser: Browser, request: APIRequestContext, suffix: string) {
  const email = `owner44-${suffix}@nthawi.test`
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  await page.goto('/register')
  await page.getByLabel(/Organisation name/).fill(`Phase 44 Shop ${suffix}`)
  await page.getByLabel('Your full name').fill('Grace Banda')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('New password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Create organisation' }).click()
  await expect(page.getByText(/Registration request accepted/)).toBeVisible()
  await page.goto(await emailLink(request, email, '/activate'))
  await page.getByLabel('New password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText('Your account is ready')).toBeVisible()
  await signIn(page, email, /\/workspace\/[^/]+\/dashboard$/)
  const slug = new URL(page.url()).pathname.split('/')[2]
  return { context, page, slug, orgId: sql(`select id from organisations where slug='${slug}'`) }
}
