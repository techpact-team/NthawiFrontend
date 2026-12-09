import { expect, test, type Page } from '@playwright/test'

const base = '/workspace/chitsime-hardware'

async function role(page: Page, name: string) {
  await page.goto('/preview')
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await expect(page).not.toHaveURL(/\/preview$/)
}

test('Phase 41 owner dashboard displays analytics charts and responds to filters', async ({ page }) => {
  await role(page, 'Organisation owner')
  await expect(page.getByRole('region', { name: 'Workforce status' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Employees by workplace' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Attendance overview' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Attendance, punctuality and absenteeism trends' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Working hours by workplace' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Working hours by employee' })).toBeVisible()

  await page.getByRole('button', { name: 'Monthly', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Monthly', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('Workplace', { exact: true }).selectOption('wp_area3')
  await expect(page.getByRole('group', { name: 'Workforce status by workplace' })).not.toContainText('Kanengo Warehouse')
})

test('Phase 41 employee lifecycle handles deactivate, reactivate, code preservation, and permanent removal', async ({ page }) => {
  await role(page, 'Organisation owner')
  await page.goto(`${base}/employees/emp_03`)

  await page.getByRole('button', { name: 'Edit employee' }).click()
  const editDialog = page.getByRole('dialog')
  const codeField = editDialog.getByLabel('Employee ID')
  await expect(codeField).toHaveValue('CH-003')
  await expect(codeField).toHaveAttribute('readonly', '')
  await editDialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(editDialog).not.toBeVisible()

  await page.getByRole('button', { name: 'Deactivate' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click()
  await expect(page.getByRole('button', { name: 'Reactivate' })).toBeVisible()

  await page.getByRole('button', { name: 'Reactivate' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reactivate' }).click()
  await expect(page.getByRole('button', { name: 'Deactivate' })).toBeVisible()

  await page.getByRole('button', { name: 'Remove permanently' }).click()
  const removeDialog = page.getByRole('dialog')
  await expect(removeDialog.getByText(/Historical attendance and correction records linked to/)).toBeVisible()
  await removeDialog.getByRole('checkbox').check()
  await removeDialog.getByRole('button', { name: 'Permanently remove employee' }).click()
  await expect(page).toHaveURL(/\/employees$/)
})

test('Phase 41 employee PWA has no horizontal overflow or nav overlap at 320px, 360px, 390px, and 430px', async ({ page }) => {
  await role(page, 'Employee')
  const widths = [320, 360, 390, 430]
  const routes = ['/employee/home', '/employee/device-setup', '/employee/history', '/employee/schedule', '/employee/profile']

  for (const width of widths) {
    await page.setViewportSize({ width, height: 740 })
    for (const route of routes) {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const metrics = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="Employee navigation"]')
        const main = document.querySelector('main')
        const lastChild = main?.lastElementChild
        const navRect = nav?.getBoundingClientRect()
        const lastRect = lastChild?.getBoundingClientRect()
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          bottomClearance: navRect && lastRect
            ? (document.documentElement.scrollHeight - window.scrollY - window.innerHeight) > 0
              ? true
              : lastRect.bottom <= navRect.top
            : true,
        }
      })
      expect(metrics.overflow, `${route} at ${width}px (scrollWidth=${metrics.scrollWidth})`).toBe(false)
      expect(metrics.bottomClearance, `${route} nav overlap at ${width}px`).toBe(true)
    }
  }
})
