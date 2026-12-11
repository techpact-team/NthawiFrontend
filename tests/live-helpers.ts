import { execFileSync } from 'node:child_process'
import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test'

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
