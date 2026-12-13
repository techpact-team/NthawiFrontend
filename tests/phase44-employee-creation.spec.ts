import { expect, test, type Request } from '@playwright/test'
import { newOwner, sql } from './live-helpers'

/*
 * Phase 44 live regression for the reported employee creation failure
 * ("Refresh the page to see the latest information"). Runs against the real
 * backend candidate, database and Mailpit configured for test:live.
 *
 * The backend image defaults to the free pilot (EMPLOYEE_LIMIT_ENFORCED unset),
 * which is how CI starts it: creation must then continue past the plan's
 * former limit. When the API under test runs with EMPLOYEE_LIMIT_ENFORCED=true,
 * set NTHAWI_LIVE_EMPLOYEE_LIMIT_ENFORCED=true to check the genuine allowance
 * refusal instead. The subscription the backend reports must match either way.
 */
const enforced = process.env.NTHAWI_LIVE_EMPLOYEE_LIMIT_ENFORCED === 'true'

test('employee creation reports duplicate, lost-response and allowance outcomes truthfully', async ({ browser, request }) => {
  test.setTimeout(240_000)
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
  // Owner registration, activation and sign-in on a new Micro trial (3 employees).
  const { context, page, slug, orgId } = await newOwner(browser, request, suffix)
  expect(sql(`select p.employee_limit from subscriptions s join subscription_plans p on p.id=s.plan_id where s.organisation_id='${orgId}'`)).toBe('3')
  const employees = (email?: string) =>
    Number(sql(`select count(*) from employees where organisation_id='${orgId}' and status<>'removed'${email ? ` and email='${email}'` : ''}`))

  const posts: Request[] = []
  page.on('request', r => { if (r.method() === 'POST' && r.url().endsWith(`/organisations/${slug}/employees`)) posts.push(r) })

  async function openForm(name: string, email: string) {
    await page.goto(`/workspace/${slug}/employees`)
    await page.getByRole('button', { name: 'Add employee' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Full name').fill(name)
    await dialog.getByLabel('Email address').fill(email)
    await dialog.getByLabel('Position').fill('Cashier')
    return dialog
  }

  // 1. Successful creation shows the backend-generated identifier only after confirmation.
  const first = `first-${suffix}@nthawi.test`
  let dialog = await openForm('Chikondi Mwale', first)
  await dialog.getByRole('button', { name: 'Create invitation' }).click()
  await expect(dialog.getByText('Chikondi Mwale has been saved.')).toBeVisible()
  expect(employees(first)).toBe(1)
  expect(posts[0].postDataJSON().employeeCode).toBeUndefined()
  expect(posts[0].postDataJSON().clientRequestId).toMatch(/^[0-9a-f-]{36}$/)

  // 2. Duplicate email: specific message, dialog and entries retained, nothing created.
  dialog = await openForm('Chikondi Again', first)
  await dialog.getByRole('button', { name: 'Create invitation' }).click()
  await expect(dialog.getByRole('alert')).toContainText('An employee with this email already exists')
  await expect(dialog.getByRole('alert')).not.toContainText('Refresh the page')
  await expect(dialog.getByLabel('Full name')).toHaveValue('Chikondi Again')
  expect(employees(first)).toBe(1)

  // 3. Lost response after the server committed: the retry reuses the request ID
  //    and the backend returns the same employee instead of creating a duplicate.
  const second = `second-${suffix}@nthawi.test`
  dialog = await openForm('Mphatso Phiri', second)
  let dropped = false
  await page.route(`**/api/v1/organisations/${slug}/employees`, async route => {
    if (route.request().method() !== 'POST' || dropped) return route.continue()
    dropped = true
    const committed = await route.fetch()
    expect(committed.status()).toBe(201)
    await route.abort('failed')
  })
  const before = posts.length
  await dialog.getByRole('button', { name: 'Create invitation' }).click()
  await expect(dialog.getByRole('alert')).toContainText('did not confirm whether this employee was created')
  await expect(dialog.getByLabel('Full name')).toHaveValue('Mphatso Phiri')
  expect(employees(second)).toBe(1)
  await dialog.getByRole('button', { name: 'Create invitation' }).click()
  await expect(dialog.getByText('Mphatso Phiri has been saved.')).toBeVisible()
  await page.unroute(`**/api/v1/organisations/${slug}/employees`)
  const [lost, retried] = posts.slice(before)
  expect(retried.postDataJSON().clientRequestId).toBe(lost.postDataJSON().clientRequestId)
  expect(employees(second)).toBe(1)

  // 4. Third employee reaches the Micro plan's limit of 3; the directory shows it.
  dialog = await openForm('Tadala Kumwenda', `third-${suffix}@nthawi.test`)
  await dialog.getByRole('button', { name: 'Create invitation' }).click()
  await expect(dialog.getByText('Tadala Kumwenda has been saved.')).toBeVisible()
  expect(employees()).toBe(3)
  // Leave the page first: creation refetches the subscription there, and that
  // response must not be mistaken for the fresh page's read below.
  await page.goto('about:blank')
  const reported = page.waitForResponse(r =>
    r.request().method() === 'GET' && new URL(r.url()).pathname.endsWith(`/organisations/${slug}/subscription`))
    .then(r => r.json())
  await page.goto(`/workspace/${slug}/employees`)
  expect((await reported).employeeLimitEnforced).toBe(enforced)
  const allowance = page.getByRole('region', { name: 'Employee allowance' })

  if (!enforced) {
    // 5. Pilot: no allowance gauge or upgrade prompt, and the backend creates
    //    the fourth and fifth employees beyond the former Micro limit.
    await expect(allowance).toContainText('Free pilot')
    await expect(allowance).toContainText('3 active or invited')
    await expect(allowance).not.toContainText('allowance is full')
    await expect(allowance.getByRole('link')).toHaveCount(0)
    for (const [name, email] of [['Yamikani Banda', `fourth-${suffix}@nthawi.test`], ['Kondwani Tembo', `fifth-${suffix}@nthawi.test`]]) {
      dialog = await openForm(name, email)
      await dialog.getByRole('button', { name: 'Create invitation' }).click()
      // The confirmation carries the backend-generated identifier.
      await expect(dialog.getByRole('status').filter({ hasText: `${name} has been saved.` })).toContainText(/Employee ID: \S+/)
      expect(employees(email)).toBe(1)
    }
    expect(employees()).toBe(5)
    // The directory and the count refresh after creation without a reload.
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(dialog).toBeHidden()
    await expect(allowance).toContainText('5 active or invited')
    await expect(page.getByRole('link', { name: 'Kondwani Tembo' }).first()).toBeVisible()
    await context.close()
    return
  }

  // 5. Enforced: the directory shows the full allowance and a fourth employee
  //    gets the backend's actual reason, with the entries kept.
  await expect(allowance).toContainText('3 / 3 employees')
  await expect(allowance).toContainText('allowance is full')
  const fourth = `fourth-${suffix}@nthawi.test`
  dialog = await openForm('Yamikani Banda', fourth)
  await dialog.getByRole('button', { name: 'Create invitation' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Your employee allowance has been reached')
  await expect(dialog.getByRole('alert')).not.toContainText('Refresh the page')
  await expect(dialog.getByRole('alert').getByRole('link', { name: 'Review subscription' })).toHaveAttribute(
    'href',
    `/workspace/${slug}/subscription`,
  )
  await expect(dialog.getByLabel('Email address')).toHaveValue(fourth)
  expect(employees(fourth)).toBe(0)
  expect(employees()).toBe(3)
  await context.close()
})
