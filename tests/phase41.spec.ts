import { expect, test, type Page } from '@playwright/test'

const base = '/workspace/chitsime-hardware'

async function role(page: Page, name: string) {
  await page.goto('/preview')
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await expect(page).not.toHaveURL(/\/preview$/)
}

test('Phase 41 owner dashboard displays analytics charts and responds to filters', async ({ page }) => {
  // Keep the seven-day reporting range within one month, even when CI runs
  // near a calendar boundary.
  await page.clock.setFixedTime(new Date('2026-12-09T12:00:00Z'))
  await role(page, 'Organisation owner')
  await expect(page.getByRole('region', { name: 'Workforce status' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Employees by workplace' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Attendance by shift' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Attendance, punctuality and absenteeism trends' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Working hours by workplace' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Working hours by employee' })).toBeVisible()

  const analytics = page.locator('.panel').filter({ has: page.getByRole('heading', { name: 'Workforce and attendance analytics', exact: true }) })
  const total = analytics.locator('dt').filter({ hasText: /^Total employees$/ }).locator('..').locator('dd')
  const distribution = page.getByRole('region', { name: 'Employees by workplace', exact: true })
  const trend = page.getByRole('region', { name: 'Attendance, punctuality and absenteeism trends', exact: true })
  const interval = trend.getByRole('combobox', { name: 'Trend interval', exact: true })
  await expect(total).toHaveText('13')
  // All six charts must have a visible, nonzero drawing surface, not just
  // headings or a generated SVG viewBox.
  for (const name of [
    'Workforce statuses',
    'Employees by workplace',
    'Attendance by shift',
    'Attendance, punctuality and absenteeism trends',
    'Working hours by workplace',
    'Working hours by employee',
  ]) {
    const surface = page.getByRole('region', { name, exact: true }).locator('svg.recharts-surface').first()
    await expect(surface, `${name} chart must be visible`).toBeVisible()
    await expect.poll(async () => (await surface.boundingBox())?.width ?? 0, {
      message: `${name} chart must have a nonzero drawing width`,
    }).toBeGreaterThan(0)
  }
  await expect(interval).toHaveValue('daily')
  await trend.getByText('View trend data', { exact: true }).click()
  const trendTable = trend.getByRole('table')
  await expect(trendTable).toBeVisible()
  const trendRows = trendTable.locator('tbody tr')
  await expect(trendRows).toHaveCount(7)
  await interval.selectOption('monthly')
  await expect(interval).toHaveValue('monthly')
  // The accessible table and the line chart share the same selected series.
  // Verify the actual aggregation instead of Recharts' internal axis markup.
  await expect(trendRows).toHaveCount(1)
  await expect(trendRows.first().getByRole('cell').first()).toHaveText('2026-12')
  await expect(trendRows.first().getByRole('cell').nth(1)).toHaveText(/^\d+(?:\.\d+)?%$/)
  const trendSurface = trend.locator('svg.recharts-surface').first()
  await expect(trendSurface).toBeVisible()
  // A real responsive chart must remain visible when its container shrinks.
  // Measure the painted SVG against the sized outer container, rather than
  // the intentionally zero-sized Recharts measurement wrapper.
  const originalViewport = page.viewportSize()!
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(async () => trendSurface.evaluate((svg) => {
    const outer = svg.closest('[data-slot="chart"]')
    if (!outer) return false
    const surface = svg.getBoundingClientRect()
    const container = outer.getBoundingClientRect()
    return surface.width > 0 && surface.height > 0 && surface.width <= container.width + 1
  }), { message: 'Trend chart remains visible and fits its mobile container' }).toBe(true)
  await page.setViewportSize(originalViewport)
  await expect(trendSurface).toBeVisible()

  // Filters open on demand from the search bar; they are not permanently shown.
  const filters = page.getByRole('group', { name: 'Dashboard filters' })
  await expect(page.getByLabel('Start date', { exact: true })).toHaveCount(0)
  async function applyWorkplace(value: string) {
    await filters.getByRole('button', { name: /^Filters/ }).click()
    const panel = page.getByRole('dialog', { name: 'Filters' })
    const workplace = panel.getByRole('combobox', { name: 'Workplace', exact: true })
    await workplace.selectOption(value)
    await expect(workplace).toHaveValue(value)
    await panel.getByRole('button', { name: 'Apply filters' }).click()
    await expect(panel).toBeHidden()
  }
  const workplaceTable = distribution.getByRole('table')
  async function showWorkplaceData() {
    if (!(await workplaceTable.isVisible())) {
      await distribution.getByText('View workplace data', { exact: true }).click()
    }
    await expect(workplaceTable).toBeVisible()
  }
  await showWorkplaceData()
  await expect(workplaceTable.getByRole('row', { name: /Kanengo Warehouse/ })).toBeVisible()
  await expect(workplaceTable.getByRole('row', { name: /Area 3 Shop/ })).toBeVisible()

  await applyWorkplace('wp_area3')
  await expect(filters.getByRole('button', { name: 'Filters, 1 applied' })).toBeVisible()
  const chip = filters.getByRole('button', { name: 'Remove workplace filter: Area 3 Shop' })
  await expect(chip).toBeVisible()
  await expect(total).toHaveText('6')
  await showWorkplaceData()
  await expect(workplaceTable.locator('tbody tr')).toHaveCount(1)
  await expect(workplaceTable.getByRole('row', { name: /Area 3 Shop/ })).toBeVisible()
  await expect(workplaceTable.getByRole('row', { name: /Kanengo Warehouse/ })).toHaveCount(0)
  // Removing the chip restores the whole organisation.
  await chip.click()
  await expect(total).toHaveText('13')
  await expect(filters.getByRole('button', { name: 'Filters', exact: true })).toBeVisible()
  await showWorkplaceData()
  await expect(workplaceTable.locator('tbody tr')).toHaveCount(2)
  await expect(workplaceTable.getByRole('row', { name: /Kanengo Warehouse/ })).toBeVisible()

  // Search finds workplaces by name and employees by name or employee ID, and
  // choosing a result applies the same dashboard scope as the filters.
  const search = filters.getByRole('combobox', { name: 'Search employees or workplaces' })
  await search.fill('area 3')
  await page.getByRole('option', { name: /Area 3 Shop/ }).click()
  await expect(total).toHaveText('6')
  await expect(search).toHaveValue('')
  await search.fill('CH-005')
  await expect(page.getByRole('listbox', { name: 'Matching employees and workplaces' }).getByRole('option')).toHaveCount(1)
  await search.press('Enter')
  await expect(filters.getByRole('button', { name: /^Remove employee filter: / })).toBeVisible()
  await expect(filters.getByRole('button', { name: 'Filters, 2 applied' })).toBeVisible()
  await search.fill('no such person')
  await expect(filters.getByText('No employees or workplaces match “no such person”.').first()).toBeVisible()
  await search.press('Escape')
  await filters.getByRole('button', { name: 'Clear all filters' }).click()
  await expect(total).toHaveText('13')

  // An invalid period cannot be applied; the server-side limit is explained.
  await filters.getByRole('button', { name: /^Filters/ }).click()
  const panel = page.getByRole('dialog', { name: 'Filters' })
  await panel.getByLabel('Start date', { exact: true }).fill('2026-12-09')
  await panel.getByLabel('End date', { exact: true }).fill('2026-12-01')
  await expect(panel.getByRole('alert')).toHaveText('The start date must be on or before the end date.')
  await expect(panel.getByRole('button', { name: 'Apply filters' })).toBeDisabled()
  await panel.getByRole('button', { name: 'Clear all' }).click()
  await expect(panel.getByRole('button', { name: 'Apply filters' })).toBeEnabled()
  await panel.getByLabel('Start date', { exact: true }).fill('2026-12-01')
  await panel.getByRole('button', { name: 'Apply filters' }).click()
  await expect(filters.getByRole('button', { name: 'Reset the period to last 7 days' })).toBeVisible()
  await expect(filters.getByRole('button', { name: 'Filters, 1 applied' })).toBeVisible()
  // The analytics request uses the applied period.
  await expect(analytics).toContainText('2026-12-01 to 2026-12-09')
})

test('Phase 41 employee lifecycle handles deactivate, reactivate, code preservation, and permanent removal', async ({ page }) => {
  await role(page, 'Organisation owner')
  await page.goto(`${base}/employees/emp_03`)

  await page.getByRole('button', { name: 'Edit employee' }).click()
  const editDialog = page.getByRole('dialog')
  const codeField = editDialog.getByLabel('Employee ID')
  await expect(codeField).toHaveValue('CH-003')
  await expect(codeField).toHaveAttribute('readonly', '')
  await editDialog.getByLabel('Position').fill('Senior Cashier')
  await editDialog.getByRole('button', { name: 'Save employee', exact: true }).click()
  await expect(editDialog).not.toBeVisible()
  await expect(page.locator('.page-heading')).toContainText('CH-003 · Senior Cashier')

  await page.getByRole('button', { name: 'Deactivate' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click()
  await expect(page.getByRole('button', { name: 'Reactivate' })).toBeVisible()

  await page.getByRole('button', { name: 'Reactivate' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reactivate' }).click()
  await expect(page.getByRole('button', { name: 'Deactivate' })).toBeVisible()

  await expect(page.locator('.page-heading')).toContainText('CH-003 · Senior Cashier')
  await page.getByRole('button', { name: 'Remove employee', exact: true }).click()
  const removeDialog = page.getByRole('dialog')
  await expect(removeDialog.getByText(/Historical attendance records, audit logs/)).toContainText('identifier reservation are retained')
  await expect(removeDialog.getByText(/Any open attendance sessions or pending correction requests/)).toBeVisible()
  const confirmRemoval = removeDialog.getByRole('button', { name: 'Permanently remove employee', exact: true })
  await expect(confirmRemoval).toBeDisabled()
  await removeDialog.getByRole('checkbox').check()
  await expect(confirmRemoval).toBeEnabled()
  await confirmRemoval.click()
  await expect(page).toHaveURL(/\/employees$/)
  await expect(page.getByRole('heading', { name: 'Employees', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Mphatso Mwale', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Thandiwe Phiri', exact: true })).toBeVisible()
})

test('Phase 41 employee PWA has no horizontal overflow or nav overlap at 320px, 360px, 390px, and 430px', async ({ page }) => {
  await role(page, 'Employee')
  const widths = [320, 360, 390, 430]
  const routes = ['/employee/home', '/employee/device-setup', '/employee/history', '/employee/schedule', '/employee/profile']

  for (const width of widths) {
    await page.setViewportSize({ width, height: 740 })
    for (const route of routes) {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 }), `${route} at ${width}px`).toBeVisible()
      const nav = page.getByRole('navigation', { name: 'Employee navigation' })
      await expect(nav).toBeVisible()
      await expect(nav.getByRole('link')).toHaveCount(5)
      await expect(nav.locator('a[aria-current="page"]')).toHaveAttribute('href', route)
      const last = page.getByRole('main').locator(':scope > :last-child')
      await expect(last).toBeVisible()
      // Measure the actual bottom of the page, not an unscrolled viewport.
      await expect.poll(async () => page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight)
        return window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
      }), { message: `Reach the bottom of ${route} at ${width}px` }).toBe(true)
      const metrics = await page.evaluate(() => {
        const navRect = document.querySelector('nav[aria-label="Employee navigation"]')!.getBoundingClientRect()
        const lastRect = document.querySelector('main')!.lastElementChild!.getBoundingClientRect()
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          bottomClearance: navRect.top - lastRect.bottom,
        }
      })
      expect(metrics.overflow, `${route} at ${width}px (scrollWidth=${metrics.scrollWidth})`).toBe(false)
      expect(metrics.bottomClearance, `${route} nav overlap at ${width}px`).toBeGreaterThanOrEqual(-1)
    }
  }
})
