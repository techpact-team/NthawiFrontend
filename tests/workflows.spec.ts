import { test, expect, type Page } from '@playwright/test'
import { workspaceNav, platformNav } from '../lib/navigation'
import { resolveDay, summarise } from '../lib/attendance/logic'
import { checkProximity } from '../lib/geo'
import { createStore, SAMPLE_EMPLOYEE_ID } from '../lib/dev-fixtures/seed'
import { toCsv } from '../lib/csv'
import { attendanceFailureMessage } from '../lib/attendance/feedback'
import { formatDuration } from '../lib/time'
import { captureEvidence } from './release-evidence'

async function role(page: Page, name: string) {
  await page.goto('/preview')
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await expect(page).not.toHaveURL(/\/preview$/)
}
const base = '/workspace/chitsime-hardware'
async function openSectionLink(page: Page, group: string, label: string) {
  const nav = page.getByRole('navigation', { name: 'Sections' })
  const link = nav.getByRole('link', { name: label, exact: true })
  if (!(await link.isVisible())) await nav.locator('summary').filter({ hasText: group }).click()
  await link.click()
}
async function noOverflow(page: Page) {
  const result = await page.evaluate(() => {
    const viewport = window.innerWidth
    const width = document.documentElement.scrollWidth

    const overflowing = width > viewport
      ? Array.from(document.querySelectorAll('body *'))
          .map(el => {
            const rect = el.getBoundingClientRect()
            const style = getComputedStyle(el)

            return {
              tag: el.tagName,
              class: el.getAttribute('class'),
              width: Math.round(rect.width),
              right: Math.round(rect.right),
              scrollWidth: el.scrollWidth,
              clientWidth: el.clientWidth,
              minWidth: style.minWidth,
              whiteSpace: style.whiteSpace,
              overflowX: style.overflowX,
              parent: el.parentElement?.getAttribute('class')
            }
          })
          .filter(el => el.right > viewport)
          .sort((a, b) => b.right - a.right)
          .slice(0, 20)
      : []

    return {
      route: location.pathname,
      viewport,
      documentWidth: width,
      overflowing
    }
  })

  expect(
    result.documentWidth,
    JSON.stringify(result, null, 2)
  ).toBeLessThanOrEqual(result.viewport)
}

test('grace period, overnight absence, GPS quality and export escaping', () => {
  const store = createStore(new Date('2026-11-26T12:00:00Z'))
  const employee = store.employees.find((e) => e.id === SAMPLE_EMPLOYEE_ID)!
  const schedule = { ...store.schedules[2], startTime: '22:00', endTime: '06:00', graceMinutes: 10 }
  const status = (at: string) =>
    resolveDay({
      employee,
      schedule,
      date: '2026-11-26',
      now: new Date(at),
      timezone: 'Africa/Blantyre',
      workplace: null,
      record: null,
    })?.status
  expect(status('2026-11-26T20:10:00Z')).toBe('not_due')
  expect(status('2026-11-27T03:59:00Z')).toBe('not_checked_in')
  expect(status('2026-11-27T04:01:00Z')).toBe('absent')
  const w = store.workplaces[0]
  expect(checkProximity({ ...w, accuracyMeters: Infinity }, w, 100).ok).toBe(false)
  expect(checkProximity({ ...w, accuracyMeters: 2 }, w, 100).ok).toBe(true)
  expect(toCsv(['Name'], [['=1+1']])).toBe("Name\r\n'=1+1")
})

test('summary durations distinguish missing data from a genuine zero-minute checkout', () => {
  const row = (workedMinutes: number | null) => ({
    key: 'employee:shift',
    date: '2026-12-03',
    employee: { id: 'employee', fullName: 'Test Employee', employeeCode: 'EMP-1' },
    workplace: null,
    record: null,
    scheduledStart: '08:00',
    scheduledEnd: '17:00',
    status: 'on_time' as const,
    presence: 'checked_out' as const,
    lateByMinutes: null,
    workedMinutes,
    verification: null,
  })
  expect(summarise([row(null)]).workedMinutes).toBeNull()
  expect(summarise([row(0)]).workedMinutes).toBe(0)
  expect(formatDuration(summarise([row(null)]).workedMinutes)).toBe('—')
  expect(formatDuration(summarise([row(0)]).workedMinutes)).toBe('0h 00m')
})

test('date cells stay on one line and tables scroll at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await role(page, 'Organisation owner')
  await page.goto(`${base}/attendance/records`)
  const date = page.locator('.table-scroll td time').first()
  await expect(date).toBeVisible()
  const metrics = await date.evaluate((element) => ({
    date: element.getAttribute('datetime'),
    height: element.getBoundingClientRect().height,
    lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
    whiteSpace: getComputedStyle(element).whiteSpace,
    text: element.textContent,
  }))
  expect(metrics.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  expect(metrics.whiteSpace).toBe('nowrap')
  expect(metrics.height).toBeLessThan(metrics.lineHeight * 1.5)
  expect(metrics.text).toContain('\u00a0')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('attendance rejection details map to actionable guidance', () => {
  expect(attendanceFailureMessage('low_accuracy', 'uncertainty_over_limit')).toBe(
    'Location accuracy is insufficient. Move to an open area and try again.',
  )
  expect(attendanceFailureMessage('low_accuracy')).toBe(
    'Location accuracy is insufficient. Move to an open area and try again.',
  )
  expect(attendanceFailureMessage('low_accuracy', 'boundary_overlap')).toBe(
    'Your location uncertainty overlaps the workplace boundary. Move farther inside and try again.',
  )
  expect(attendanceFailureMessage('outside_boundary')).toBe(
    'You appear to be outside the permitted workplace boundary.',
  )
  expect(attendanceFailureMessage('stale_location')).toBe(
    'Acquire a fresh location or check your device clock.',
  )
  expect(attendanceFailureMessage('invalid_workplace_configuration')).toBe(
    'Contact your workplace administrator to review workplace settings and attendance credentials.',
  )
})

test('public and account entry points at all target widths', async ({ page }) => {
  await page.goto('/')
  for (const width of [320, 360, 390, 414, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Know who')
    await expect(page.getByText(/Start with Nthawi/i)).toHaveCount(0)
    await noOverflow(page)
    if (width === 390) await captureEvidence(page, 'landing')
  }
  await page.getByRole('link', { name: 'Start your free trial' }).click()
  await expect(page.getByRole('heading', { name: 'Create your organisation' })).toBeVisible()
  for (const route of [
    '/pricing',
    '/sign-in',
    '/activate',
    '/invitation',
    '/forgot-password',
    '/reset-password',
  ]) {
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
})

test('owner navigation, filters, tenant switch and resumable setup', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await role(page, 'Organisation owner')
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible()
  const period = page.locator('.panel').filter({ has: page.getByRole('heading', { name: 'Attendance over the selected period' }) })
  await expect(period.getByRole('table')).toBeVisible()
  // The dashboard header has one search bar; the reporting-period and scope
  // controls open on demand from its filter button.
  const dashboardFilters = page.getByRole('group', { name: 'Dashboard filters' })
  await expect(dashboardFilters.getByRole('combobox', { name: 'Search employees or workplaces' })).toBeVisible()
  await expect(page.getByLabel('Start date', { exact: true })).toHaveCount(0)
  await dashboardFilters.getByRole('button', { name: /^Filters/ }).click()
  const filterPanel = page.getByRole('dialog', { name: 'Filters' })
  await expect(filterPanel.getByRole('combobox', { name: 'Workplace', exact: true })).toBeVisible()
  await expect(filterPanel.getByRole('combobox', { name: 'Employee', exact: true })).toBeVisible()
  await expect(filterPanel.getByLabel('Start date', { exact: true })).toBeVisible()
  await expect(filterPanel.getByLabel('End date', { exact: true })).toBeVisible()
  await filterPanel.getByRole('button', { name: 'Close filters' }).click()
  await expect(filterPanel).toBeHidden()
  await expect(page.getByLabel('Trend interval')).toBeVisible()
  await expect(period.getByText(/Arrival mix:/)).toHaveCount(0)
  await captureEvidence(page, 'attendance', period)
  for (const [group, url, label] of workspaceNav) {
    await openSectionLink(page, group, label)
    await expect(page).toHaveURL(new RegExp(`${base}/${url}$`))
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await noOverflow(page)
  }
  await page.getByLabel('Switch organisation').selectOption('mzati-pharmacy')
  await page.getByRole('link', { name: 'Resume setup' }).click()
  await page.getByLabel('Workplace name').fill('Shop entrance')
  await page.getByLabel('Street address').fill('Main Street')
  const locate = page.getByRole('button', { name: 'Detect precise location' })
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: -13.98, longitude: 33.77, accuracy: 800 })
  await locate.click()
  await expect(page.getByText('Current uncertainty: ±800 m')).toBeVisible()
  await expect(page.getByText('No confirmed workplace pin yet.')).toBeVisible()
  await context.setGeolocation({ latitude: -13.98312, longitude: 33.77418, accuracy: 8 })
  await expect(page.getByText(/Reported uncertainty: ±8 m · Excellent/)).toBeVisible()
  await page.getByRole('button', { name: 'Confirm workplace location' }).click()
  await page.getByRole('button', { name: 'Create workplace and codes' }).click()
  await page.getByRole('button', { name: 'Continue setup' }).click()
  await page.reload()
  await expect(page.getByLabel('Schedule name')).toBeVisible()
  expect(errors).toEqual([])
})

test('pricing navigation works in the compact menu and the desktop header', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/pricing')
  const menu = page.getByRole('navigation', { name: 'Main', exact: true })
  const toggle = page.getByRole('button', { name: 'Open navigation' })
  await expect(menu).toBeHidden()
  await toggle.click()
  await expect(menu.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Contact us' })).toBeVisible()
  await noOverflow(page)
  await page.keyboard.press('Escape')
  await expect(toggle).toBeFocused()
  await expect(menu).toBeHidden()
  await page.setViewportSize({ width: 768, height: 1024 })
  await toggle.click()
  await menu.getByRole('link', { name: 'How it works' }).click()
  await expect(page).toHaveURL(/\/#how$/)
  await expect(menu).toBeHidden()
  await page.setViewportSize({ width: 1024, height: 768 })
  await expect(menu.getByRole('link', { name: 'Start trial' })).toBeVisible()
  await menu.getByRole('link', { name: 'Pricing' }).click()
  await expect(page).toHaveURL(/\/#pricing$/)
  await noOverflow(page)
})

test('the landing tour plays inline with timed captions and a readable transcript', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  const film = page.locator('video')
  await expect(film).toHaveAccessibleName('How to use Nthawi')
  await expect(film.locator('source')).toHaveAttribute('src', '/tour/nthawi-tutorial.mp4')
  await expect(film).toHaveAttribute('poster', '/tour/nthawi-tutorial.webp')
  await expect(film.locator('track')).toHaveAttribute('src', '/tour/nthawi-tutorial.vtt')
  // A sliver peeking in at the bottom edge is not yet in view.
  await film.evaluate((video: HTMLVideoElement) => {
    const { top, height } = video.getBoundingClientRect()
    window.scrollBy(0, top - window.innerHeight + height * 0.15)
  })
  await afterViewportCheck(page)
  expect(await film.evaluate((video: HTMLVideoElement) => {
    const { top } = video.getBoundingClientRect()
    return { peeking: top < window.innerHeight, paused: video.paused }
  })).toEqual({ peeking: true, paused: true })
  await film.scrollIntoViewIfNeeded()
  // In view, the tour starts by itself as a muted preview.
  await expect.poll(() => film.evaluate((video: HTMLVideoElement) => !video.paused && video.muted)).toBe(true)
  await expect.poll(() => film.evaluate((video: HTMLVideoElement) =>
    Array.from(video.textTracks).some(track => track.mode === 'showing' && (track.cues?.length ?? 0) > 80),
  )).toBe(true)
  await expect
    .poll(() => film.evaluate((video: HTMLVideoElement) => video.currentTime))
    .toBeGreaterThan(0.2)
  expect(await film.evaluate((video: HTMLVideoElement) => video.duration)).toBeCloseTo(294, 0)
  expect(await film.evaluate((video: HTMLVideoElement) => [video.videoWidth, video.videoHeight])).toEqual([1920, 1080])
  // Out of view, the automatic preview pauses.
  await scrollToEnd(page)
  await expect.poll(() => film.evaluate((video: HTMLVideoElement) => video.paused)).toBe(true)
  const stoppedAt = await film.evaluate((v: HTMLVideoElement) => v.currentTime)
  await film.scrollIntoViewIfNeeded()
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(stoppedAt + 0.2)
  // A visitor pause must survive a subsequent trip out of view and back.
  await film.evaluate((v: HTMLVideoElement) => v.pause())
  await scrollToEnd(page)
  await afterViewportCheck(page)
  await film.scrollIntoViewIfNeeded()
  await afterViewportCheck(page)
  expect(await film.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true)
  await page.getByText('Read the video transcript').click()
  await expect(page.getByText(/Select Export CSV to save/)).toBeVisible()
  await noOverflow(page)
  await page.getByRole('button', { name: /Prepare for offline attendance/ }).click()
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime >= 197)).toBe(true)
  await expect(film).toBeInViewport()
})

async function scrollToEnd(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
}

// An IntersectionObserver reports within a rendering step or two of a scroll,
// so after a few frames the tour has made its autoplay decision.
async function afterViewportCheck(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => {
    let frames = 4
    const step = () => (--frames ? requestAnimationFrame(step) : setTimeout(resolve, 250))
    requestAnimationFrame(step)
  }))
}

const tourSafeguards: [string, (page: Page) => Promise<unknown>][] = [
  ['reduced motion', (page) => page.emulateMedia({ reducedMotion: 'reduce' })],
  ['Data Saver', (page) => page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'connection', {
      configurable: true,
      get: () => ({ saveData: true }),
    })
  })],
]
for (const [preference, prefer] of tourSafeguards) {
  test(`the landing tour does not start itself or download under ${preference}`, async ({ page }) => {
    await prefer(page)
    const downloads: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.endsWith('.mp4')) downloads.push(request.url())
    })
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/')
    const film = page.locator('video')
    await film.scrollIntoViewIfNeeded()
    await afterViewportCheck(page)
    expect(await film.evaluate((video: HTMLVideoElement) => video.paused)).toBe(true)
    expect(downloads).toEqual([])
    // The visitor can still start it themselves.
    await film.evaluate(async (video: HTMLVideoElement) => {
      video.muted = true
      await video.play()
    })
    await expect
      .poll(() => film.evaluate((video: HTMLVideoElement) => video.currentTime))
      .toBeGreaterThan(0.2)
  })
}

test('a browser autoplay refusal leaves a working manual play button', async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play
    let clicked = false
    document.addEventListener('click', () => { clicked = true }, { capture: true, once: true })
    HTMLMediaElement.prototype.play = function () {
      if (!clicked) {
        return Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'))
      }
      return play.call(this)
    }
  })
  await page.goto('/')
  const film = page.locator('#tour video')
  await film.scrollIntoViewIfNeeded()
  const button = page.getByRole('button', { name: 'Play tutorial' })
  await expect(button).toBeVisible()
  await button.click()
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.2)
  await expect(button).toBeHidden()
})

test('a landing tour the visitor unmutes keeps playing after they scroll away', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  const film = page.locator('video')
  await film.scrollIntoViewIfNeeded()
  await expect.poll(() => film.evaluate((video: HTMLVideoElement) => !video.paused && video.muted)).toBe(true)
  // Unmuting is the visitor's action: the click gives the page the user
  // activation that pressing the player's unmute control would.
  await page.getByRole('heading', { name: 'See Nthawi in action.' }).click()
  await film.evaluate((video: HTMLVideoElement) => {
    video.muted = false
  })
  await scrollToEnd(page)
  await afterViewportCheck(page)
  const playedTo = await film.evaluate((video: HTMLVideoElement) => video.currentTime)
  expect(await film.evaluate((video: HTMLVideoElement) => video.paused || video.muted)).toBe(false)
  await expect
    .poll(() => film.evaluate((video: HTMLVideoElement) => video.currentTime))
    .toBeGreaterThan(playedTo + 0.2)
})

test('command shortcuts respect role, support keyboard selection, and open the actual task', async ({
  page,
}) => {
  await role(page, 'Employee')
  const widget = page.getByRole('button', { name: 'Search and actions' })
  const search = page.getByRole('combobox', { name: 'Search quick actions' })
  await expect(widget).toContainText('⌘ K')
  // The ⌘ K label is server-rendered, but the shortcut listener attaches after
  // hydration. Press again only while the search is still closed (the shortcut toggles).
  await expect(async () => {
    if (!(await search.isVisible())) await page.keyboard.press('Meta+k')
    await expect(search).toBeFocused({ timeout: 2_000 })
  }).toPass()
  await search.fill('invite')
  await expect(page.getByText('No matching actions.', { exact: false })).toBeVisible()
  await search.press('Escape')
  await expect(widget).toBeFocused()
  await page.keyboard.press('Control+k')
  await expect(search).toBeFocused()
  await search.press('ArrowDown')
  await search.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Request correction' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog', { name: 'Quick actions' })).not.toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/employee\/history$/)
})

test('owner creates an invited employee and exports attendance', async ({ page }) => {
  await role(page, 'Organisation owner')
  await page.goto(`${base}/employees`)
  await page.getByRole('button', { name: 'Add employee' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('group', { name: 'Identity and contact' })).toBeVisible()
  await expect(dialog.getByRole('group', { name: 'Assignment and access' })).toBeVisible()
  await dialog.getByLabel('Full name').fill('Test Employee')
  await dialog.getByLabel('Email address').fill('employee@example.test')
  await expect(dialog.getByLabel('Employee ID')).toHaveCount(0)
  await dialog.getByLabel('Position').fill('Shop assistant')
  await dialog.getByRole('button', { name: 'Create invitation' }).click()
  const saved = dialog.getByRole('status').filter({ hasText: 'Test Employee has been saved.' })
  await expect(saved).toBeVisible()
  const generatedId = saved.locator('code')
  await expect(generatedId).toHaveText(/^EMP-\d{4,}$/)
  const employeeCode = (await generatedId.innerText()).trim()
  await dialog.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  // The sample directory starts with 13 employees, and Grid paginates 12
  // records at a time. The newly appended employee belongs on page two.
  const directory = page.locator('.panel').filter({ has: page.getByRole('heading', { name: 'Employee directory', exact: true }) })
  await expect(directory.locator('.grid-foot small')).toHaveText('1–12 of 14')
  await directory.getByRole('button', { name: 'Next', exact: true }).click()
  const newEmployee = directory.getByRole('row').filter({ has: page.getByRole('link', { name: 'Test Employee', exact: true }) })
  await expect(newEmployee).toContainText(employeeCode)
  await expect(newEmployee).toContainText('Invitation pending')
  await directory.getByRole('button', { name: 'Previous', exact: true }).click()
  await page.getByRole('button', { name: 'Search and actions' }).click()
  const search = page.getByRole('combobox', { name: 'Search quick actions' })
  await search.fill(employeeCode)
  await search.press('Enter')
  await expect(page.getByRole('group', { name: 'Applied search' })).toContainText(employeeCode)
  await expect(directory.locator('tbody tr')).toHaveCount(1)
  await expect(newEmployee).toContainText(employeeCode)
  await page.getByRole('link', { name: 'Test Employee', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Test Employee' })).toBeVisible()
  await expect(page.locator('.page-heading')).toContainText(employeeCode)
  await page.goto(`${base}/attendance/records`)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  expect((await download).suggestedFilename()).toBe('attendance.csv')
})

test('supervisor scope and responsive navigation', async ({ page }) => {
  await role(page, 'Supervisor')
  await expect(page.getByRole('heading', { name: 'Supervisor overview' })).toBeVisible()
  // Neither the filters nor the search reach a workplace outside the supervisor's scope.
  const dashboardFilters = page.getByRole('group', { name: 'Dashboard filters' })
  await dashboardFilters.getByRole('button', { name: /^Filters/ }).click()
  const filterPanel = page.getByRole('dialog', { name: 'Filters' })
  await expect(filterPanel.getByRole('combobox', { name: 'Workplace', exact: true })).not.toContainText(
    'Area 3 Shop',
  )
  await filterPanel.getByRole('button', { name: 'Close filters' }).click()
  const search = dashboardFilters.getByRole('combobox', { name: 'Search employees or workplaces' })
  await search.fill('Area 3')
  await expect(page.getByRole('option', { name: /Area 3 Shop/ })).toHaveCount(0)
  await search.fill('')
  for (const width of [320, 360, 390, 414, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    await noOverflow(page)
  }
  await page.setViewportSize({ width: 390, height: 800 })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Employees', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Employees', exact: true })).toBeVisible()
  await page.goto(`${base}/subscription`)
  await expect(page.getByRole('heading', { name: 'Access is restricted' })).toBeVisible()
  await page.goto('/platform/organisations')
  await expect(page.getByRole('heading', { name: 'Access is restricted' })).toBeVisible()
})

test('employee PIN checks distance before recording both shift events', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation'])
  await page.setViewportSize({ width: 360, height: 800 })
  await role(page, 'Employee')
  await page.getByRole('link', { name: 'Clock in', exact: true }).click()
  await page.getByRole('button', { name: 'Enter PIN' }).click()
  await page.getByLabel('Workplace PIN').fill('48213')
  await context.setGeolocation({ latitude: 0, longitude: 0, accuracy: 10 })
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'outside the permitted workplace boundary',
  )
  await context.setGeolocation({ latitude: -13.98312, longitude: 33.77418, accuracy: 10 })
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await expect(page.getByRole('heading', { name: 'Check-in recorded' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to home' }).click()
  await page.getByRole('link', { name: 'Clock out', exact: true }).click()
  await page.getByRole('button', { name: 'Enter PIN' }).click()
  await page.getByLabel('Workplace PIN').fill('48213')
  await context.setGeolocation({ latitude: -13.98312, longitude: 33.77418, accuracy: 10 })
  await page.getByRole('button', { name: 'Check out with PIN' }).click()
  await expect(page.getByRole('heading', { name: 'Check-out recorded' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expect(page.getByRole('link', { name: 'View completed shift' })).toBeVisible()

  const navigation = page.getByRole('navigation', { name: 'Employee navigation' })
  for (const [name, heading] of [['History', 'My attendance'], ['Schedule', 'My schedule']]) {
    await navigation.getByRole('link', { name, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
    await noOverflow(page)
  }
  await navigation.getByRole('link', { name: 'Profile', exact: true }).click()
  await expect(page.getByRole('main').getByRole('button', { name: 'Sign out' })).toBeVisible()
  await noOverflow(page)
})

test('offline attempt stays pending; employee submits and owner reviews', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.clock.setFixedTime(new Date('2026-12-04T06:59:00Z')) // 08:59 in Blantyre
  await role(page, 'Employee')
  await page.getByRole('link', { name: 'Clock in', exact: true }).click()
  await page.getByRole('button', { name: 'Enter PIN' }).click()
  await page.getByLabel('Workplace PIN').fill('48213')
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  const saved = page.getByRole('status').filter({ hasText: 'Waiting to sync' })
  await expect(saved).toContainText('Check-in at 08:59')
  await expect(saved).toContainText('Saved on this device')
  await expect(saved).toBeInViewport()
  await expect(page.getByText(/Send it to your employer for review/)).toBeVisible()
  await noOverflow(page)
  await page.clock.setFixedTime(new Date('2026-12-04T07:05:00Z'))
  await context.setOffline(false)
  // A draft saved before a branding change must still be recoverable after an update.
  const previousKey = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((item) => item.startsWith('nthawi.pending:'))
    if (!key) throw new Error('Expected a scoped Nthawi attendance draft')
    const previousKey = key.replace(/^nthawi\./, 'previous.')
    localStorage.setItem(previousKey, localStorage.getItem(key)!)
    localStorage.removeItem(key)
    return previousKey
  })
  await page.reload()
  await expect(saved).toContainText('Check-in at 08:59')
  await page.getByRole('button', { name: 'Send for review' }).click()
  await expect(page.getByText('Check-in at 08:59')).not.toBeVisible()
  await expect(saved).toHaveCount(0)
  expect(await page.evaluate((key) => localStorage.getItem(key), previousKey)).toBeNull()
  await role(page, 'Organisation owner')
  await page.goto(`${base}/attendance/corrections`)
  const request = page.locator('.request').filter({ hasText: 'Offline check-in captured' })
  await request.locator('summary').click()
  await request.getByRole('button', { name: 'Review request' }).click()
  await page.getByRole('combobox', { name: 'Decision', exact: true }).selectOption('approved')
  await page.getByRole('button', { name: 'Record decision' }).click()
  await expect(request.locator('summary')).toContainText('Approved')
})

test('platform navigation and manual billing review', async ({ page }) => {
  await role(page, 'Platform administrator')
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible()
  for (const [group, url, label] of platformNav) {
    await openSectionLink(page, group, label)
    await expect(page).toHaveURL(new RegExp(`/platform/${url}$`))
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  await page.goto('/platform/subscriptions')
  const row = page.getByRole('row').filter({ hasText: 'NBM-TRF-2291847' })
  await row.getByRole('button', { name: 'Confirm payment' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm payment' }).click()
  await expect(row).toContainText('Confirmed')
  await page.goto(`${base}/attendance/records`)
  await expect(page.getByRole('heading', { name: 'Access is restricted' })).toBeVisible()
})

test('printed workplace QR decodes through the camera interface', async ({ page, context }) => {
  await role(page, 'Organisation owner')
  await page.goto(`${base}/workplaces/wp_area3`)
  const poster = page.getByRole('img', { name: 'Workplace QR code for Area 3 Shop' })
  await expect(poster).toBeVisible()
  const image = await poster.getAttribute('src')
  expect(image).toMatch(/^data:image\/png/)
  // Use a real QR image as a deterministic camera frame; no physical camera
  // or real employee location is required on the build machine.
  await context.addInitScript(
    ({ image }) => {
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        value: async () => {
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = 480
          const frame = new Image()
          frame.src = image
          await frame.decode()
          const stream = canvas.captureStream(5)
          const paint = () => canvas.getContext('2d')!.drawImage(frame, 0, 0, 480, 480)
          paint()
          const timer = setInterval(() => {
            if (stream.active) paint()
            else clearInterval(timer)
          }, 150)
          return stream
        },
      })
    },
    { image: image! },
  )
  await context.grantPermissions(['geolocation'])
  await role(page, 'Employee')
  await page.getByRole('link', { name: 'Clock in', exact: true }).click()
  await context.setGeolocation({ latitude: -13.98312, longitude: 33.77418, accuracy: 5 })
  await page.getByRole('button', { name: 'Open camera' }).click()
  await expect(page.getByRole('heading', { name: 'Check-in recorded' })).toBeVisible()
})


test('employee records and creation form stay usable on small phones', async ({ page }) => {
  await role(page, 'Organisation owner')
  await page.goto(`${base}/employees`)
  const records = page.locator('table.mobile-records')
  await expect(records).toBeVisible()
  for (const width of [320, 360, 390, 414, 768, 1440]) {
    await page.setViewportSize({ width, height: 780 })
    await noOverflow(page)
    const add = page.getByRole('button', { name: 'Add employee', exact: true })
    await expect(add).toBeVisible()
    if (width < 640) {
      expect(await records.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      await expect(page.getByLabel('Sort records')).toBeVisible()
    }
    await add.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Full name')).toBeVisible()
    const submit = dialog.getByRole('button', { name: 'Create invitation' })
    await submit.scrollIntoViewIfNeeded()
    await expect(submit).toBeInViewport()
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
  }
})
