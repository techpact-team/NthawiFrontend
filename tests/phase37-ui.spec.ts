import { test, expect, type Page } from '@playwright/test'
import { captureEvidence } from './release-evidence'

const widths = [320, 360, 390, 414, 768, 1024, 1440]
const base = '/workspace/chitsime-hardware'

async function role(page: Page, name: string) {
  await page.goto('/preview')
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await expect(page).not.toHaveURL(/\/preview$/)
}

async function noPageOverflow(page: Page) {
  const result = await page.evaluate(() => ({
    viewport: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    route: location.pathname,
  }))
  expect(result.documentWidth, JSON.stringify(result)).toBeLessThanOrEqual(result.viewport)
}

test('login and sign-up centre one unified Nthawi brand at every target width', async ({ page }) => {
  for (const route of ['/sign-in', '/register']) {
    await page.setViewportSize({ width: 390, height: 850 })
    await page.goto(route)
    const brand = page.locator('.account-page .brand-auth').first()
    await expect(brand).toBeVisible()
    await expect(brand.locator('.brand-wordmark')).toHaveText('Nthawi')
    await expect.poll(() => page.locator('.account-page').getByText('Nthawi', { exact: true }).count()).toBe(1)
    const home = page.getByRole('link', { name: 'Go to Nthawi home' })
    await expect(home).toHaveAttribute('href', '/')
    await expect(home).toHaveAttribute('title', 'Home')
    await expect(home).toHaveText('')
    await expect(page.getByText('Previous', { exact: true })).toHaveCount(0)

    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 })
      const box = await brand.boundingBox()
      expect(box, `${route} at ${width}px`).not.toBeNull()
      const centre = box!.x + box!.width / 2
      expect(Math.abs(centre - width / 2), `${route} at ${width}px`).toBeLessThanOrEqual(2)
      const image = await brand.locator('img').boundingBox()
      const wordmark = await brand.locator('.brand-wordmark').boundingBox()
      expect(image, `${route} at ${width}px`).not.toBeNull()
      expect(wordmark, `${route} at ${width}px`).not.toBeNull()
      expect(
        Math.abs(image!.y + image!.height / 2 - (wordmark!.y + wordmark!.height / 2)),
        `${route} wordmark alignment at ${width}px`,
      ).toBeLessThanOrEqual(3)
      const target = await home.boundingBox()
      expect(target, `home touch target at ${width}px`).not.toBeNull()
      expect(target!.width).toBeGreaterThanOrEqual(44)
      expect(target!.height).toBeGreaterThanOrEqual(44)
      await noPageOverflow(page)
      if (width === 390 || width === 1440) await captureEvidence(page, route.slice(1))
    }
    await home.focus()
    await expect(home).toBeFocused()
    await expect.poll(() => home.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe('none')
    await home.click()
    await expect(page).toHaveURL('/')
  }
})

test('attendance records keeps effective columns, single-line cells and local scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 })
  await role(page, 'Organisation owner')
  await page.goto(`${base}/attendance/records`)
  const headers = page.locator('.attendance-table thead th')
  await expect(headers.first()).toBeVisible()
  const labels = await headers.allTextContents()
  expect(labels.some((label) => /Original in\s*\/\s*out/i.test(label))).toBe(false)
  expect(labels.some((label) => /Check-in/i.test(label))).toBe(true)
  expect(labels.some((label) => /Check-out/i.test(label))).toBe(true)

  const name = page.locator('.attendance-table tbody tr').first().locator('td').first()
  const time = page.locator('.attendance-table tbody td time').first()
  await expect(name).toBeVisible()
  await expect(time).toBeVisible()
  const cells = await Promise.all([name, time].map((cell) => cell.evaluate((element) => {
    const style = getComputedStyle(element)
    const contentHeight = element.scrollHeight
      - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom)
    return {
      whiteSpace: style.whiteSpace,
      contentHeight,
      lineHeight: Number.parseFloat(style.lineHeight),
    }
  })))
  for (const cell of cells) {
    expect(cell.whiteSpace).toBe('nowrap')
    expect(cell.contentHeight, JSON.stringify(cell)).toBeLessThan(cell.lineHeight * 1.5)
  }

  for (const width of widths) {
    await page.setViewportSize({ width, height: 850 })
    await expect(page.getByRole('link', { name: 'correction history' })).toBeVisible()
    await noPageOverflow(page)
    if (width === 320) {
      const scrolled = await page.locator('.table-scroll:has(.attendance-table)').first().evaluate(el => {
        el.scrollLeft = 100
        const localScroll = el.scrollLeft > 0 && window.scrollX === 0
        el.scrollLeft = 0
        return localScroll
      })
      expect(scrolled).toBe(true)
    }
    if (width === 390 || width === 1440) await captureEvidence(page, 'attendance-records')
  }
})

test('page headers, filters and table containers stay inside every viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 })
  await role(page, 'Organisation owner')
  for (const section of [
    'dashboard', 'employees', 'workplaces', 'schedules', 'attendance/live',
    'attendance/records', 'attendance/timesheets', 'attendance/corrections',
    'reports', 'settings', 'subscription',
  ]) {
    await page.goto(`${base}/${section}`)
    await expect(page.locator('main .page-heading h1')).toBeVisible()
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 })
      await noPageOverflow(page)
      const controlsFit = await page.locator('.topbar').evaluate(header => {
        const bounds = header.getBoundingClientRect()
        return [...header.querySelectorAll('.top-actions > *')].every(control => {
          const rect = control.getBoundingClientRect()
          return rect.top >= bounds.top && rect.bottom <= bounds.bottom && rect.right <= innerWidth
        })
      })
      expect(controlsFit, `${section} header at ${width}px`).toBe(true)
    }
  }
})

test('employee and Super Admin views do not overflow and keep navigation reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 })
  await role(page, 'Employee')
  for (const section of ['home', 'clock', 'history', 'schedule', 'profile']) {
    await page.goto(`/employee/${section}`)
    await expect(page.getByRole('navigation')).toBeVisible()
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 })
      await noPageOverflow(page)
    }
  }

  await role(page, 'Platform administrator')
  for (const section of ['dashboard', 'organisations', 'subscriptions', 'support', 'settings']) {
    await page.goto(`/platform/${section}`)
    await expect(page.locator('main .page-heading h1')).toBeVisible()
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 })
      await noPageOverflow(page)
    }
    await page.setViewportSize({ width: 320, height: 850 })
    await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible()
    await page.keyboard.press('Escape')
  }
})

test('role guards still block privileged sections at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 })
  await role(page, 'Supervisor')
  for (const path of [`${base}/settings`, `${base}/subscription`, '/platform/dashboard']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'Access is restricted' }), path).toBeVisible()
    await noPageOverflow(page)
  }
  await role(page, 'Employee')
  for (const path of [`${base}/dashboard`, '/platform/dashboard']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'Access is restricted' }), path).toBeVisible()
  }
})
