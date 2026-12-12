import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { settleAnimations } from './axe-settle'

/*
 * Automated WCAG 2.2 A/AA checks (axe-core) on public, employer, employee and
 * platform-administrator routes, in the default and the dark-on-phone layout.
 * Automated rules cover only part of WCAG: these tests guard against
 * regressions and do not by themselves establish conformance.
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const base = '/workspace/chitsime-hardware'

async function role(page: Page, name: string) {
  await page.goto('/preview')
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await expect(page).not.toHaveURL(/\/preview$/)
}

async function audit(page: Page, label: string) {
  // Let data, fonts and transitions settle so colour checks see final styles.
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await settleAnimations(page)
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).exclude('nextjs-portal').analyze()
  return violations.map(v => ({
    route: label,
    rule: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.slice(0, 4).map(n => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n').slice(1, 2).join(' ')} :: ${n.html.slice(0, 160)}`),
    count: v.nodes.length,
  }))
}

type Found = Awaited<ReturnType<typeof audit>>
const report = (found: Found) => found.map(f => `${f.route} [${f.rule}/${f.impact}] ${f.help} x${f.count}\n    ${f.nodes.join('\n    ')}`).join('\n')

/** Tabs through the page; every stop must move focus and show a visible focus indicator. */
async function tabWalk(page: Page, label: string, stops: number) {
  const seen: string[] = []
  for (let index = 0; index < stops; index += 1) {
    await page.keyboard.press('Tab')
    const focus = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      // End of the page: focus left the document, or reached the dev-server overlay (absent in production).
      if (!el || el === document.body || el.tagName.toLowerCase() === 'nextjs-portal') return null
      const style = getComputedStyle(el)
      const ring = (style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0) || style.boxShadow !== 'none'
      const name = `${el.tagName.toLowerCase()}:${(el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || '').trim().slice(0, 40)}`
      return { name, ring, visible: el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0 }
    })
    if (!focus) break // focus left the document: the walk wrapped round
    expect(focus.visible, `${label}: stop ${index + 1} ${focus.name} is not rendered`).toBe(true)
    expect(focus.ring, `${label}: stop ${index + 1} ${focus.name} has no visible focus indicator`).toBe(true)
    seen.push(focus.name)
  }
  // Focus keeps moving: no element traps it.
  expect(new Set(seen).size, `${label}: focus stalled ${JSON.stringify(seen)}`).toBeGreaterThan(Math.min(seen.length, 3) - 1)
  return seen
}

test.describe('keyboard', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('skip link, visible focus and dialog focus management', async ({ page }) => {
    await page.goto('/sign-in')
    await tabWalk(page, 'sign-in', 12)

    await role(page, 'Organisation owner')
    await page.goto(`${base}/employees`)
    await expect(page.locator('main .page-heading h1')).toBeVisible()
    await page.locator('body').focus()
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Skip to content' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#content$/)
    await tabWalk(page, 'employees', 25)

    // Keyboard-only dialog: focus moves in, Escape closes it and returns focus to the trigger.
    const add = page.getByRole('button', { name: 'Add employee', exact: true })
    await add.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect.poll(() => dialog.evaluate(el => el.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
    await expect(add).toBeFocused()

    await role(page, 'Employee')
    await page.goto('/employee/home')
    await expect(page.getByRole('navigation', { name: 'Employee navigation' })).toBeVisible()
    await tabWalk(page, 'employee home', 15)
  })
})

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test.describe(`axe ${viewport.width}px`, () => {
    test.use({ viewport })

    test('public and offline pages have no WCAG A/AA violations', async ({ page }) => {
      const found: Found = []
      for (const path of ['/', '/pricing', '/sign-in', '/register', '/forgot-password', '/offline.html', '/offline-attendance.html']) {
        await page.goto(path)
        found.push(...await audit(page, path))
      }
      expect(found, report(found)).toEqual([])
    })

    test('employer workspace has no WCAG A/AA violations', async ({ page }) => {
      await role(page, 'Organisation owner')
      const found: Found = []
      for (const section of ['dashboard', 'employees', 'workplaces', 'schedules', 'attendance/live', 'attendance/records',
        'attendance/timesheets', 'attendance/corrections', 'reports', 'settings', 'subscription']) {
        await page.goto(`${base}/${section}`)
        await expect(page.locator('main .page-heading h1')).toBeVisible()
        found.push(...await audit(page, section))
      }
      await page.goto(`${base}/employees`)
      await page.getByRole('button', { name: 'Add employee', exact: true }).click()
      await expect(page.getByRole('dialog').getByLabel('Full name')).toBeVisible()
      found.push(...await audit(page, 'employees: add employee dialog'))
      expect(found, report(found)).toEqual([])
    })

    test('employee views have no WCAG A/AA violations', async ({ page }) => {
      await role(page, 'Employee')
      const found: Found = []
      for (const section of ['home', 'clock', 'history', 'schedule', 'profile', 'device-setup']) {
        await page.goto(`/employee/${section}`)
        await expect(page.getByRole('navigation', { name: 'Employee navigation' })).toBeVisible()
        found.push(...await audit(page, `employee/${section}`))
      }
      expect(found, report(found)).toEqual([])
    })

    test('platform administration has no WCAG A/AA violations', async ({ page }) => {
      await role(page, 'Platform administrator')
      const found: Found = []
      for (const section of ['dashboard', 'organisations', 'subscriptions', 'support', 'settings']) {
        await page.goto(`/platform/${section}`)
        await expect(page.locator('main .page-heading h1')).toBeVisible()
        found.push(...await audit(page, `platform/${section}`))
      }
      expect(found, report(found)).toEqual([])
    })
  })
}
