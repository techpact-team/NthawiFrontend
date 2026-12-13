import { expect, test, type Page } from '@playwright/test'
import { captureEvidence } from './release-evidence'
import { settleAnimations } from './axe-settle'

/*
 * Desktop and landscape layouts at full viewport size (width and height):
 * wide desktop, tablet landscape and phone landscape. Complements the
 * width-only sweeps in phase37-ui and workflows, which use a fixed 850 px height.
 */
const viewports = [
  { name: 'desktop', width: 1920, height: 1080 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'phone-landscape', width: 844, height: 390 },
]
const base = '/workspace/chitsime-hardware'

async function role(page: Page, name: string) {
  await page.goto('/preview')
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await expect(page).not.toHaveURL(/\/preview$/)
}

async function noPageOverflow(page: Page, label: string) {
  const result = await page.evaluate(() => ({ viewport: innerWidth, documentWidth: document.documentElement.scrollWidth }))
  expect(result.documentWidth, `${label}: ${JSON.stringify(result)}`).toBeLessThanOrEqual(result.viewport)
}

/** The element's box lies inside the viewport on both axes. */
async function insideViewport(page: Page, selector: string, label: string) {
  const box = await page.locator(selector).first().evaluate(el => {
    const r = el.getBoundingClientRect()
    return { top: r.top, left: r.left, bottom: r.bottom, right: r.right, w: innerWidth, h: innerHeight }
  })
  expect(box.left, `${label} left ${JSON.stringify(box)}`).toBeGreaterThanOrEqual(0)
  expect(box.top, `${label} top ${JSON.stringify(box)}`).toBeGreaterThanOrEqual(0)
  expect(box.right, `${label} right ${JSON.stringify(box)}`).toBeLessThanOrEqual(box.w)
  expect(box.bottom, `${label} bottom ${JSON.stringify(box)}`).toBeLessThanOrEqual(box.h)
}

for (const viewport of viewports) {
  test.describe(`${viewport.name} ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    test('public pages and the offline shells fit', async ({ page }) => {
      for (const path of ['/', '/pricing', '/sign-in', '/register', '/offline.html', '/offline-attendance.html']) {
        await page.goto(path)
        await expect(page.locator('h1').first()).toBeVisible()
        await noPageOverflow(page, path)
      }
      await page.goto('/offline.html')
      for (const name of ['Try again', 'Go back']) {
        const button = page.getByRole('button', { name })
        await button.scrollIntoViewIfNeeded()
        await expect(button).toBeInViewport()
      }
      await captureEvidence(page, `offline-shell-${viewport.name}`)
    })

    test('owner workspace: navigation, headers, dashboards and tables fit', async ({ page }) => {
      await role(page, 'Organisation owner')
      for (const section of ['dashboard', 'employees', 'workplaces', 'attendance/live', 'attendance/records',
        'attendance/corrections', 'reports', 'settings', 'subscription']) {
        await page.goto(`${base}/${section}`)
        await expect(page.locator('main .page-heading h1')).toBeVisible()
        await noPageOverflow(page, section)
        const controlsFit = await page.locator('.topbar').evaluate(header => {
          const bounds = header.getBoundingClientRect()
          return [...header.querySelectorAll('.top-actions > *')].every(control => {
            const rect = control.getBoundingClientRect()
            return rect.top >= bounds.top && rect.bottom <= bounds.bottom && rect.right <= innerWidth
          })
        })
        expect(controlsFit, `${section} header`).toBe(true)
        // Sections stay reachable: a visible section list, or the menu button that opens it.
        const sections = page.getByRole('navigation', { name: 'Sections' })
        const menu = page.getByRole('button', { name: 'Open navigation' })
        expect(await sections.isVisible() || await menu.isVisible(), `${section} navigation reachable`).toBe(true)
        if (['dashboard', 'employees', 'reports'].includes(section)) await captureEvidence(page, `owner-${section.replace('/', '-')}-${viewport.name}`)
      }
      // Wide tables scroll inside their container, never the page.
      await page.goto(`${base}/attendance/records`)
      const table = page.locator('.table-scroll:has(.attendance-table)').first()
      await expect(table).toBeVisible()
      await noPageOverflow(page, 'attendance records')
      expect(await table.evaluate(el => el.getBoundingClientRect().right <= innerWidth)).toBe(true)
    })

    test('employee registration dialog fits and its actions are reachable', async ({ page }) => {
      await role(page, 'Organisation owner')
      await page.goto(`${base}/employees`)
      await page.getByRole('button', { name: 'Add employee', exact: true }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByLabel('Full name')).toBeVisible()
      await insideViewport(page, '[role="dialog"]', 'employee dialog')
      const submit = dialog.getByRole('button', { name: 'Create invitation' })
      await submit.scrollIntoViewIfNeeded()
      await expect(submit).toBeInViewport()
      await noPageOverflow(page, 'employee dialog')
      await captureEvidence(page, `employee-dialog-${viewport.name}`)
      await page.keyboard.press('Escape')
      await expect(dialog).not.toBeVisible()
    })

    test('employee views, navigation and the QR scanner fit', async ({ page, context }) => {
      // A blank camera stream: layout only, no code is decoded.
      await context.addInitScript(() => {
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
          value: async () => {
            const canvas = document.createElement('canvas')
            canvas.width = 640
            canvas.height = 480
            canvas.getContext('2d')!.fillRect(0, 0, 640, 480)
            return canvas.captureStream(5)
          },
        })
      })
      await role(page, 'Employee')
      const nav = page.getByRole('navigation', { name: 'Employee navigation' })
      for (const section of ['home', 'clock', 'history', 'schedule', 'profile']) {
        await page.goto(`/employee/${section}`)
        await expect(nav).toBeVisible()
        await noPageOverflow(page, `employee ${section}`)
        await insideViewport(page, 'nav[aria-label="Employee navigation"]', `employee ${section} navigation`)
        // The fixed navigation never hides the end of the page.
        const covered = await page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight)
          const navTop = document.querySelector('nav[aria-label="Employee navigation"]')!.getBoundingClientRect().top
          const main = document.querySelector('main')!
          const last = [...main.querySelectorAll('*')].filter(el => el.getBoundingClientRect().height > 0).pop()
          return last ? last.getBoundingClientRect().bottom - navTop : 0
        })
        expect(covered, `employee ${section}: navigation covers ${covered}px of content`).toBeLessThanOrEqual(0)
        if (section === 'home') await captureEvidence(page, `employee-home-${viewport.name}`)
      }
      await page.goto('/employee/clock')
      await page.getByRole('button', { name: 'Open camera' }).click()
      const scanner = page.getByLabel('Live QR scanner')
      await expect(scanner).toBeVisible()
      await noPageOverflow(page, 'QR scanner')
      // Scrolled to the top of the viewport, the whole viewfinder shows above the fixed navigation.
      const frame = await page.locator('.camera').evaluate(el => {
        // Scroll the window as a user would (scrollIntoView honours the marketing header's scroll-padding).
        window.scrollBy({ top: el.getBoundingClientRect().top, behavior: 'instant' })
        const r = el.getBoundingClientRect()
        const navTop = document.querySelector('nav[aria-label="Employee navigation"]')!.getBoundingClientRect().top
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), right: Math.round(r.right), navTop: Math.round(navTop), w: innerWidth }
      })
      expect(frame.right, `scanner ${JSON.stringify(frame)}`).toBeLessThanOrEqual(frame.w)
      expect(frame.bottom, `scanner hidden behind navigation ${JSON.stringify(frame)}`).toBeLessThanOrEqual(frame.navTop)
      await captureEvidence(page, `qr-scanner-${viewport.name}`)
    })
  })
}

/*
 * Mobile refinement sweep: the dashboard search toolbar, its filter panel and
 * charts, the employee dialog and the offline attendance shell at every target
 * width, in portrait and landscape.
 */
const sweep = [
  { width: 320, height: 640 }, { width: 360, height: 740 }, { width: 375, height: 667 }, { width: 390, height: 844 },
  { width: 414, height: 896 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 900 },
  { width: 1920, height: 1080 }, { width: 844, height: 390 },
]
const charts = ['Workforce statuses', 'Employees by workplace', 'Attendance by shift',
  'Attendance, punctuality and absenteeism trends', 'Working hours by workplace', 'Working hours by employee']

for (const size of sweep) {
  // Evidence files are named <view>-<orientation>-<width>.png.
  const tag = size.width > size.height ? 'landscape' : 'portrait'
  test.describe(`mobile refinement ${size.width}x${size.height}`, () => {
    test.use({ viewport: size })

    test('dashboard search, filter panel and charts fit', async ({ page }) => {
      await role(page, 'Organisation owner')
      await page.goto(`${base}/dashboard`)
      const toolbar = page.getByRole('group', { name: 'Dashboard filters' })
      await expect(toolbar.getByRole('combobox', { name: 'Search employees or workplaces' })).toBeVisible()
      // Filter fields stay out of the page until the panel is opened.
      await expect(page.getByLabel('Start date')).toHaveCount(0)
      await noPageOverflow(page, 'dashboard')
      await insideViewport(page, '[aria-label="Dashboard filters"] .toolbar-bar', 'search toolbar')
      for (const name of charts) {
        const chart = page.getByRole('region', { name, exact: true })
        await chart.scrollIntoViewIfNeeded()
        const box = await chart.evaluate(el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, w: innerWidth } })
        expect(box.left, `${name} ${JSON.stringify(box)}`).toBeGreaterThanOrEqual(0)
        expect(box.right, `${name} ${JSON.stringify(box)}`).toBeLessThanOrEqual(box.w)
      }
      const analytics = page.locator('.analytics-card').first().locator('xpath=..')
      await analytics.scrollIntoViewIfNeeded()
      await captureEvidence(page, `dashboard-charts-${tag}`, analytics)
      await page.evaluate(() => window.scrollTo(0, 0))
      await captureEvidence(page, `dashboard-toolbar-${tag}`)

      await toolbar.getByRole('button', { name: /^Filters/ }).click()
      const panel = page.getByRole('dialog', { name: 'Filters' })
      await expect(panel.getByLabel('Start date')).toBeVisible()
      // Measure the settled panel, not the bottom sheet mid slide-in.
      await settleAnimations(page)
      await noPageOverflow(page, 'filter panel')
      const frame = await panel.evaluate(el => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: innerWidth, h: innerHeight } })
      expect(frame.left, `filter panel ${JSON.stringify(frame)}`).toBeGreaterThanOrEqual(0)
      expect(frame.right, `filter panel ${JSON.stringify(frame)}`).toBeLessThanOrEqual(frame.w)
      expect(frame.top, `filter panel ${JSON.stringify(frame)}`).toBeGreaterThanOrEqual(0)
      expect(frame.bottom, `filter panel ${JSON.stringify(frame)}`).toBeLessThanOrEqual(frame.h + 1)
      for (const name of ['Close filters', 'Clear all', 'Apply filters']) {
        const control = panel.getByRole('button', { name, exact: true })
        await control.scrollIntoViewIfNeeded()
        await expect(control, name).toBeInViewport()
        const box = await control.boundingBox()
        expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(size.width < 768 ? 44 : 32)
      }
      await captureEvidence(page, `dashboard-filters-${tag}`)
      await panel.getByRole('button', { name: 'Close filters' }).click()
      await expect(panel).toBeHidden()
    })

    test('employee dialog keeps its heading, close button and actions reachable', async ({ page }) => {
      await role(page, 'Organisation owner')
      await page.goto(`${base}/employees`)
      await page.getByRole('button', { name: 'Add employee', exact: true }).click()
      const dialog = page.getByRole('dialog')
      const heading = dialog.getByRole('heading', { name: 'Add employee' })
      await expect(heading).toBeInViewport({ ratio: 1 })
      // Measure the settled frame: mid zoom-in (scale 0.95 to 1) the 44px close
      // button reads 43.8px, as a slow CI runner showed.
      await settleAnimations(page)
      await insideViewport(page, '[role="dialog"]', 'employee dialog')
      const close = dialog.getByRole('button', { name: 'Close' })
      const closeBox = await close.boundingBox()
      expect(closeBox!.width).toBeGreaterThanOrEqual(44)
      expect(closeBox!.height).toBeGreaterThanOrEqual(44)
      // The body scrolls under a fixed heading rather than pushing it off screen.
      await dialog.getByLabel('Position').focus()
      const submit = dialog.getByRole('button', { name: 'Create invitation' })
      await submit.scrollIntoViewIfNeeded()
      await expect(submit).toBeInViewport()
      await expect(heading).toBeInViewport({ ratio: 1 })
      await noPageOverflow(page, 'employee dialog')
      await captureEvidence(page, `employee-dialog-${tag}`)
      await close.click()
      await expect(dialog).toBeHidden()
    })

    test('offline attendance shell explains readiness and fits', async ({ page }) => {
      await page.goto('/offline-attendance.html')
      await expect(page.locator('h1').first()).toBeVisible()
      await expect(page.locator('#readiness')).toBeVisible()
      await expect(page.locator('#problem')).toBeVisible()
      await noPageOverflow(page, 'offline attendance shell')
      await insideViewport(page, '#readiness', 'readiness indicator')
      await captureEvidence(page, `offline-attendance-${tag}`)
    })
  })
}
