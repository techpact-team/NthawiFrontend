import { expect, test, type Page } from '@playwright/test'
import { captureEvidence } from './release-evidence'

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
