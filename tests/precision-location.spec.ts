import { expect, test, type Page } from '@playwright/test'
import { circlePolygon, distanceMeters, locationQuality } from '../lib/geo'

const site = '/workspace/chitsime-hardware/workplaces/wp_area3'

declare global {
  interface Window {
    locationTest: {
      watchers: number
      cleared: number
      timers: Set<number>
      options?: PositionOptions
      lastTimestamp?: number
      emit: (accuracy: number, latitude?: number, age?: number, longitude?: number) => void
      deny: () => void
    }
  }
}

async function fakeLocation(page: Page) {
  await page.clock.install()
  await page.evaluate(() => {
    let success: PositionCallback | null = null
    let failure: PositionErrorCallback | null = null
    const probe: Window['locationTest'] = {
      watchers: 0, cleared: 0, timers: new Set(),
      emit(accuracy, latitude = -13.98312, age = 0, longitude = 33.77418) {
        const timestamp = Date.now() - age
        probe.lastTimestamp = timestamp
        success?.({ coords: { latitude, longitude, accuracy }, timestamp } as GeolocationPosition)
      },
      deny() { failure?.({ code: 1 } as GeolocationPositionError) },
    }
    window.locationTest = probe
    const browser: Window = window
    const timeout = browser.setTimeout.bind(browser)
    const clear = browser.clearTimeout.bind(browser)
    browser.setTimeout = (fn, ms, ...args) => {
      const id = timeout(fn, ms, ...args)
      if (ms === 40_000 || ms === 25_000) probe.timers.add(id)
      return id
    }
    browser.clearTimeout = (id) => {
      probe.timers.delete(Number(id))
      clear(id)
      sessionStorage.setItem('location-test-cleanup', JSON.stringify({
        timers: probe.timers.size,
        active: probe.watchers - probe.cleared,
      }))
    }
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      watchPosition(ok: PositionCallback, err: PositionErrorCallback, options: PositionOptions) {
        success = ok
        failure = err
        probe.options = options
        return ++probe.watchers
      },
      clearWatch() {
        probe.cleared++
        success = null
        failure = null
        sessionStorage.setItem('location-test-cleanup', JSON.stringify({
          timers: probe.timers.size,
          active: probe.watchers - probe.cleared,
        }))
      },
    } })
  })
}

async function openEdit(page: Page) {
  await setPreviewRole(page, 'owner')
  await page.goto(site)
  await page.getByRole('button', { name: 'Edit workplace' }).click()
  return page.getByRole('dialog')
}

async function setPreviewRole(page: Page, role: 'owner' | 'employee') {
  await page.context().addCookies([{ name: 'nthawi_sample_persona', value: role,
    url: test.info().project.use.baseURL! }])
}

async function expectStopped(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const { timers, watchers, cleared } = window.locationTest
    return { timers: timers.size, active: watchers - cleared }
  })).toEqual({ timers: 0, active: 0 })
}

test('quality thresholds and geographic radii are in metres', () => {
  expect([0, 10, 10.1, 20, 20.1, 50, 50.1, 100, 100.1].map(locationQuality)).toEqual([
    'Excellent', 'Excellent', 'Good', 'Good', 'Moderate', 'Moderate', 'Poor', 'Poor', 'Unacceptable',
  ])
  const centre = { latitude: -13.98312, longitude: 33.77418 }
  for (const [longitude, latitude] of circlePolygon(centre, 212).geometry.coordinates[0]) {
    expect(distanceMeters(centre, { latitude, longitude })).toBeCloseTo(212, 4)
  }
})

test('stale, invalid and conflicting readings; timeout, retry, denial and cancellation clean up', async ({ page }) => {
  const dialog = await openEdit(page)
  await fakeLocation(page)
  const detect = dialog.getByRole('button', { name: /precise location/ })
  await detect.click()
  expect(await page.evaluate(() => window.locationTest.options)).toEqual({
    enableHighAccuracy: true, maximumAge: 0, timeout: 30_000,
  })
  await page.evaluate(() => {
    window.locationTest.emit(5, -13.98, 180_000)
    window.locationTest.emit(-1)
    window.locationTest.emit(3, 91)
    window.locationTest.emit(3, 1, 0, 181)
  })
  await expect(dialog.getByText('Best recent reading')).toHaveCount(0)
  await page.clock.fastForward(40_000)
  await expect(dialog.getByText(/Timed out without/)).toBeVisible()
  await expectStopped(page)

  await detect.click()
  await page.evaluate(() => window.locationTest.emit(27.25))
  await page.clock.fastForward(500)
  await page.evaluate(() => window.locationTest.emit(44, -13.98316))
  await page.clock.fastForward(40_000)
  await expect(dialog.getByText('Reported uncertainty: ±27.25 m · Moderate')).toBeVisible()
  await expect(dialog.getByText('Latitude: -13.98312 · Longitude: 33.77418')).toBeVisible()
  await expectStopped(page)

  await detect.click()
  await page.evaluate(() => window.locationTest.emit(212))
  await page.clock.fastForward(500)
  await page.evaluate(() => window.locationTest.emit(9, -14.5))
  await expect(dialog.getByText(/Estimates disagree/)).toBeVisible()
  await page.clock.fastForward(40_000)
  await expect(dialog.getByText(/estimates kept moving/)).toBeVisible()
  await expectStopped(page)

  await detect.click()
  await page.evaluate(() => window.locationTest.emit(212))
  await page.clock.fastForward(40_000)
  await expect(dialog.getByText(/Location accuracy is insufficient/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Confirm workplace location' })).toBeDisabled()
  await expect(dialog.getByText(/Confirmed pin · 80 m/)).toBeVisible()
  await expectStopped(page)

  await detect.click()
  await page.evaluate(() => window.locationTest.deny())
  await expect(dialog.getByText(/Location permission is required/)).toBeVisible()
  await expectStopped(page)
  await detect.click()
  await dialog.getByRole('button', { name: 'Cancel location' }).click()
  await expectStopped(page)
  await detect.click()
  await page.keyboard.press('Escape')
  await expectStopped(page)
})

test('expired evidence is discarded and a retry uses the new device reading', async ({ page }) => {
  const dialog = await openEdit(page)
  await fakeLocation(page)
  const detect = dialog.getByRole('button', { name: /precise location/ })
  await detect.click()
  await page.evaluate(() => window.locationTest.emit(212, -13.98312, 100_000))
  await page.clock.fastForward(40_000)
  await expect(dialog.getByText(/Timed out without a fresh, reliable location/)).toBeVisible()
  await expectStopped(page)

  await detect.click()
  await page.evaluate(() => window.locationTest.emit(8, -13.98291, 0, 33.77401))
  await expect(dialog.getByText('Latitude: -13.98291 · Longitude: 33.77401')).toBeVisible()
  await expect(dialog.getByText('Reported uncertainty: ±8 m · Excellent')).toBeVisible()
  await expectStopped(page)
})

test('navigating away aborts location acquisition and clears its watcher and deadline', async ({ page }) => {
  const dialog = await openEdit(page)
  await fakeLocation(page)
  await dialog.getByRole('button', { name: /precise location/ }).click()
  await expect.poll(() => page.evaluate(() => window.locationTest.watchers)).toBe(1)
  await page.goto('/sign-in')
  const cleanup = await page.evaluate(() => sessionStorage.getItem('location-test-cleanup'))
  expect(cleanup).toBe(JSON.stringify({ timers: 0, active: 0 }))
})

test('mobile map placement explicitly replaces a pin, provider failure keeps coordinate entry', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const dialog = await openEdit(page)
  let loads = 0
  await page.route('**/styles/positron*', (route) => {
    if (++loads > 1) return route.abort()
    return route.fulfill({ json: { version: 8, sources: {}, layers: [
      { id: 'base', type: 'background', paint: { 'background-color': '#fff' } },
    ] } })
  })
  const choose = dialog.getByRole('button', { name: 'Choose pin on map' })
  expect(loads).toBe(0)
  await choose.click()
  const usePin = dialog.getByRole('button', { name: 'Use this pin' })
  await expect(usePin).toBeDisabled()
  await expect(dialog.locator('canvas')).toBeVisible()
  await dialog.locator('canvas').focus()
  await page.keyboard.press('ArrowRight')
  await expect(usePin).toBeEnabled()
  await dialog.locator('canvas').click({ position: { x: 55, y: 103 } })
  await expect(usePin).toBeEnabled()
  await dialog.getByRole('button', { name: 'Use this pin' }).click()
  await expect(dialog.getByText('Source: Manual map or coordinates', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  await dialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByText('80 m boundary', { exact: false }).first()).toContainText(/80 m boundary/)
  await expect(page.getByText(/around -13\.98\d+, 33\.77\d+/)).toBeVisible()
  await expect(page.getByText(/around -13\.98312, 33\.77418/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit workplace' }).click()
  await choose.click()
  await expect(dialog.getByText('The map couldn’t load.')).toBeVisible()
  await expect(dialog.getByRole('img', {
    name: 'Coordinate preview of the saved workplace boundary and candidate location',
  })).toBeVisible()
  await dialog.getByText('Enter coordinates manually').click()
  await dialog.getByLabel('Latitude', { exact: true }).fill('-13.99001')
  await dialog.getByLabel('Longitude', { exact: true }).fill('33.72222')
  await dialog.getByRole('button', { name: 'Review coordinates' }).click()
  await dialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  await dialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(page.getByText(/around -13.99001, 33.72222/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('boundary edits require an explicit confirmation step', async ({ page }) => {
  const dialog = await openEdit(page)
  await dialog.getByLabel('Allowed radius (metres)').fill('90')
  await dialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(
    dialog.getByText('Review and confirm the workplace location and boundary before saving.'),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Review existing pin for a boundary change' }).click()
  await expect(dialog.getByText('Source: Manual map or coordinates', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  await dialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(page.getByText('90 m boundary', { exact: false }).first()).toBeVisible()
})

test('legacy workplace is labelled as not reconfirmed and can be reconfirmed', async ({ page }) => {
  await setPreviewRole(page, 'owner')
  await page.goto('/workspace/chitsime-hardware/workplaces/wp_kanengo')
  await expect(page.getByText(/^Location not reconfirmed\./).first()).toBeVisible()
  await page.getByRole('button', { name: 'Edit workplace' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/^Location not reconfirmed\./).first()).toBeVisible()
  await dialog.getByRole('button', { name: 'Reconfirm existing location' }).click()
  await expect(dialog.getByText('Source: Manual map or coordinates', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  await dialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByText(/^Location not reconfirmed\./)).toHaveCount(0)
  await expect(page.getByText(/Confirmed pin · 150 m boundary/)).toBeVisible()
})

test('employee navigation cancels acquisition before any attendance request', async ({ page }) => {
  await setPreviewRole(page, 'employee')
  await page.goto('/employee/home')
  await fakeLocation(page)
  await page.getByRole('link', { name: 'Clock in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Time clock' })).toBeVisible()
  await page.getByRole('button', { name: 'Enter PIN' }).click()
  await page.getByLabel('Workplace PIN').fill('48213')
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await page.evaluate(() => window.locationTest.emit(212))
  await expect(page.getByText('Improving location accuracy…')).toBeVisible()
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expectStopped(page)
  await expect(page.getByRole('link', { name: 'Clock in', exact: true })).toBeVisible()
})

test('a delayed device callback keeps its original reading within the backend freshness window', async ({ page }) => {
  const dialog = await openEdit(page)
  await fakeLocation(page)
  await dialog.getByRole('button', { name: /precise location/ }).click()

  // This fix is delivered 6 seconds after acquisition starts and its device
  // timestamp is 4 seconds before the request. The capture time itself stays intact.
  await page.clock.fastForward(6_000)
  await page.evaluate(() => window.locationTest.emit(18.5, -13.98291, 10_000, 33.77401))

  await expect(dialog.getByText('Reported uncertainty: ±18.5 m · Good')).toBeVisible()
  await expect(dialog.getByText('Latitude: -13.98291 · Longitude: 33.77401')).toBeVisible()
  await expectStopped(page)
})

test('an older callback cannot replace a newer location estimate', async ({ page }) => {
  const dialog = await openEdit(page)
  await fakeLocation(page)
  const detect = dialog.getByRole('button', { name: /precise location/ })
  await detect.click()
  await page.evaluate(() => window.locationTest.emit(27.25, -13.98312))
  await page.clock.fastForward(1_000)
  // This fix is more precise but its device timestamp is older than the first fix.
  await page.evaluate(() => window.locationTest.emit(5, -13.98291, 5_000, 33.77401))
  await expect(dialog.getByText('Latitude: -13.98312 · Longitude: 33.77418')).toBeVisible()
  await expect(dialog.getByText('Reported uncertainty: ±27.25 m · Moderate')).toBeVisible()
  await page.clock.fastForward(40_000)
  await expect(dialog.getByText('Latitude: -13.98312 · Longitude: 33.77418')).toBeVisible()
  await expectStopped(page)
})

test('manual map selection ignores zoom and programmatic recentering but accepts a deliberate tap', async ({ page }) => {
  const dialog = await openEdit(page)
  await page.route('**/styles/positron*', (route) => route.fulfill({ json: {
    version: 8, sources: {}, layers: [{ id: 'base', type: 'background', paint: { 'background-color': '#fff' } }],
  } }))
  await dialog.getByRole('button', { name: 'Choose pin on map' }).click()
  const canvas = dialog.locator('.maplibregl-canvas')
  const usePin = dialog.getByRole('button', { name: 'Use this pin' })
  await expect(canvas).toBeVisible()
  await expect(usePin).toBeDisabled()

  await dialog.getByText('Enter coordinates manually').click()
  await dialog.getByLabel('Latitude', { exact: true }).fill('-13.99001')
  await dialog.getByLabel('Longitude', { exact: true }).fill('33.72222')
  await dialog.getByRole('button', { name: 'Review coordinates' }).click()
  await dialog.getByRole('button', { name: 'Centre on candidate' }).click()
  await expect(usePin).toBeDisabled()

  await dialog.locator('.maplibregl-ctrl-zoom-in').click()
  await expect(usePin).toBeDisabled()

  await canvas.click({ position: { x: 150, y: 120 } })
  await expect(usePin).toBeEnabled()
  await usePin.click()
  await expect(dialog.getByRole('button', { name: 'Confirm workplace location' })).toBeVisible()
})

test('dragging the map deliberately selects its new centre', async ({ page }) => {
  const dialog = await openEdit(page)
  await page.route('**/styles/positron*', (route) => route.fulfill({ json: {
    version: 8, sources: {}, layers: [{ id: 'base', type: 'background', paint: { 'background-color': '#fff' } }],
  } }))
  await dialog.getByRole('button', { name: 'Choose pin on map' }).click()
  const canvas = dialog.locator('.maplibregl-canvas')
  const usePin = dialog.getByRole('button', { name: 'Use this pin' })
  await expect(canvas).toBeVisible()
  await expect(usePin).toBeDisabled()
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.move(box!.x + 120, box!.y + 120)
  await page.mouse.down()
  await page.mouse.move(box!.x + 190, box!.y + 150, { steps: 5 })
  await page.mouse.up()
  await expect(usePin).toBeEnabled()
})

test('saved boundary remains visible until a confirmed candidate is saved and cancellation discards it', async ({ page }) => {
  const dialog = await openEdit(page)
  await dialog.getByText('Enter coordinates manually').click()
  await dialog.getByLabel('Latitude', { exact: true }).fill('-13.99001')
  await dialog.getByLabel('Longitude', { exact: true }).fill('33.72222')
  await dialog.getByRole('button', { name: 'Review coordinates' }).click()
  await dialog.getByRole('button', { name: 'Confirm workplace location' }).click()

  await expect(dialog.getByText(/Confirmed pin · 80 m boundary around -13\.98312, 33\.77418/)).toBeVisible()
  await expect(dialog.getByText('Latitude: -13.99001 · Longitude: 33.72222')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()

  await page.getByRole('button', { name: 'Edit workplace' }).click()
  const reopened = page.getByRole('dialog')
  await expect(reopened.getByText(/Confirmed pin · 80 m boundary around -13\.98312, 33\.77418/)).toBeVisible()
  await expect(reopened.getByText('Latitude: -13.99001 · Longitude: 33.72222')).toHaveCount(0)
})

test('acquisition window rejects stale cached fixes, corroborates jumps, and handles mid-acquisition permission revocation', async ({ page }) => {
  const dialog = await openEdit(page)
  await fakeLocation(page)
  const detect = dialog.getByRole('button', { name: /precise location/ })

  // A 60-second-old cached reading must be rejected during acquisition even with high precision,
  // while a delayed reading within the 30-second acquisition window survives subsequent deterioration.
  await detect.click()
  await page.evaluate(() => window.locationTest.emit(5, -13.98000, 60_000, 33.77000))
  await expect(dialog.getByText('Best recent reading')).toHaveCount(0)
  await page.clock.fastForward(4_000)
  await page.evaluate(() => window.locationTest.emit(24, -13.98312, 8_000, 33.77418))
  await page.clock.fastForward(2_000)
  await page.evaluate(() => window.locationTest.emit(65, -13.98316, 0, 33.77420))
  await page.clock.fastForward(40_000)
  await expect(dialog.getByText('Reported uncertainty: ±24 m · Moderate')).toBeVisible()
  await expect(dialog.getByText('Latitude: -13.98312 · Longitude: 33.77418')).toBeVisible()
  await expectStopped(page)

  // A jump followed by corroboration at the new position settles and selects the accurate fix.
  await detect.click()
  await page.evaluate(() => window.locationTest.emit(212, -13.98312, 0, 33.77418))
  await page.clock.fastForward(1_000)
  await page.evaluate(() => window.locationTest.emit(9, -13.99001, 0, 33.72222))
  await expect(dialog.getByText(/Estimates disagree/)).toBeVisible()
  await page.clock.fastForward(1_000)
  // Once corroborated, the next fresh 12 m fix qualifies immediately; no
  // waiting for the 40 s deadline and no falling back to the older 9 m fix.
  await page.evaluate(() => window.locationTest.emit(12, -13.99002, 0, 33.72221))
  await expect(dialog.getByText('Latitude: -13.99002 · Longitude: 33.72221')).toBeVisible()
  await expect(dialog.getByText('Reported uncertainty: ±12 m · Good')).toBeVisible()
  await expectStopped(page)

  // Permission revoked after an initial fix must abort immediately and clean up.
  await detect.click()
  await page.evaluate(() => window.locationTest.emit(30, -13.98312, 0, 33.77418))
  await expect(dialog.getByText(/Current uncertainty: ±30 m/)).toBeVisible()
  await page.evaluate(() => window.locationTest.deny())
  await expect(dialog.getByText(/Location permission is required/)).toBeVisible()
  await expect(dialog.getByText('Candidate location')).toHaveCount(0)
  await expectStopped(page)
})

test('delayed user interaction after capture rejects expired evidence until reacquired', async ({ page }) => {
  const dialog = await openEdit(page)
  await fakeLocation(page)
  const detect = dialog.getByRole('button', { name: /precise location/ })

  await detect.click()
  await page.evaluate(() => window.locationTest.emit(8, -13.98291, 5_000, 33.77401))
  await expect(dialog.getByText('Latitude: -13.98291 · Longitude: 33.77401')).toBeVisible()
  await expectStopped(page)

  // User delays past the 120s backend window before confirming.
  await page.clock.fastForward(125_000)
  await dialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  await expect(dialog.getByRole('status')).toContainText(/outside the API time window/)

  // Reacquisition acquires a fresh reading and saves cleanly.
  await detect.click()
  await page.evaluate(() => window.locationTest.emit(6, -13.98300, 0, 33.77410))
  await dialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  await dialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByText(/around -13\.98300, 33\.77410/)).toBeVisible()
})

test('new workplace map ignores zoom-only interaction and requires confirmation of staged candidates', async ({ page }) => {
  await setPreviewRole(page, 'owner')
  await page.goto('/workspace/chitsime-hardware/workplaces')
  await page.route('**/styles/positron*', (route) => route.fulfill({ json: {
    version: 8, sources: {}, layers: [{ id: 'base', type: 'background', paint: { 'background-color': '#fff' } }],
  } }))
  await page.getByRole('button', { name: 'Add workplace' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Workplace name').fill('Area 47 Kiosk')
  await dialog.getByLabel('Street address').fill('Area 47, Lilongwe')
  await dialog.getByRole('button', { name: 'Choose pin on map' }).click()
  const canvas = dialog.locator('.maplibregl-canvas')
  const usePin = dialog.getByRole('button', { name: 'Use this pin' })
  await expect(canvas).toBeVisible()
  await expect(usePin).toBeDisabled()

  await dialog.locator('.maplibregl-ctrl-zoom-in').click()
  await dialog.locator('.maplibregl-ctrl-zoom-out').click()
  await canvas.dispatchEvent('wheel', { deltaY: -120 })
  await expect(usePin).toBeDisabled()

  await canvas.click({ position: { x: 140, y: 110 } })
  await expect(usePin).toBeEnabled()
  await usePin.click()
  await dialog.getByRole('button', { name: 'Create workplace and codes' }).click()
  await expect(dialog.getByText(/Confirm the staged workplace location/)).toBeVisible()

  await dialog.getByRole('button', { name: 'Confirm workplace location' }).click()
  await dialog.getByRole('button', { name: 'Create workplace and codes' }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByRole('link', { name: 'Area 47 Kiosk' })).toBeVisible()
})

test('staged candidate can be discarded to keep saved pin and edit saves safely', async ({ page }) => {
  const dialog = await openEdit(page)
  await dialog.getByText('Enter coordinates manually').click()
  await dialog.getByLabel('Latitude', { exact: true }).fill('-13.99001')
  await dialog.getByLabel('Longitude', { exact: true }).fill('33.72222')
  await dialog.getByRole('button', { name: 'Review coordinates' }).click()
  await dialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(dialog.getByText(/Confirm the staged workplace location/)).toBeVisible()

  await dialog.getByRole('button', { name: 'Keep saved pin' }).click()
  await expect(dialog.getByText('Candidate location')).toHaveCount(0)
  await dialog.getByLabel('Street address').fill('Paul Kagame Road, Area 3')
  await dialog.getByRole('button', { name: 'Save workplace' }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByText(/around -13\.98312, 33\.77418/)).toBeVisible()
})

test('employee attendance handles 25s deadline expiry, permission loss, delayed callback, and temporary deterioration', async ({ page }) => {
  await setPreviewRole(page, 'employee')
  await page.goto('/employee/home')
  await fakeLocation(page)
  await page.getByRole('link', { name: 'Clock in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Time clock' })).toBeVisible()
  await page.getByRole('button', { name: 'Enter PIN' }).click()
  await page.getByLabel('Workplace PIN').fill('48213')

  // Stale fix beyond acquisition window expires at 25s attendance deadline.
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await page.evaluate(() => window.locationTest.emit(5, -13.98312, 60_000, 33.77418))
  await page.clock.fastForward(25_000)
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Unable to detect your location.')
  await expectStopped(page)

  // Permission revoked mid-acquisition on employee clock aborts cleanly.
  // A 75m reading does not qualify, so the watcher is still open when the
  // permission is revoked; a qualifying fix would already have been submitted.
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await page.evaluate(() => window.locationTest.emit(75, -13.98312, 0, 33.77418))
  await page.evaluate(() => window.locationTest.deny())
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Enable location permissions.')
  await expectStopped(page)

  // Delayed callback followed by temporary deterioration keeps the better reading and submits immediately.
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await page.clock.fastForward(4_000)
  await page.evaluate(() => window.locationTest.emit(25, -13.98312, 8_000, 33.77418))
  await page.clock.fastForward(2_000)
  await page.evaluate(() => window.locationTest.emit(48, -13.98315, 0, 33.77420))
  await page.clock.fastForward(18_000)
  await expect(page.getByRole('heading', { name: 'Check-in recorded' })).toBeVisible()
  await expectStopped(page)
})

test('a silent GPS provider recovers without a second PIN or a second submission', async ({page}) => {
  await setPreviewRole(page, 'employee')
  await page.goto('/employee/home')
  await fakeLocation(page)
  await page.getByRole('link', {name:'Clock in', exact:true}).click()
  await page.getByRole('button',{name:'Enter PIN'}).click()
  await page.getByLabel('Workplace PIN').fill('48213')
  await page.getByRole('button',{name:'Check in with PIN'}).click()
  // Development StrictMode can start and clean up an extra watcher on mount.
  const before = await page.evaluate(() => {
    // Playwright's virtual clock does not maintain the browser performance timeline.
    const mark = performance.mark.bind(performance)
    performance.mark = (name, options) => {
      if (name === 'nthawi:attendance-submitting') document.body.dataset.submissions = String(Number(document.body.dataset.submissions ?? 0) + 1)
      return mark(name, options)
    }
    return window.locationTest.watchers
  })
  expect(await page.evaluate(() => window.locationTest.cleared)).toBe(before - 1)
  await page.clock.fastForward(8_100)
  expect(await page.evaluate(() => window.locationTest.watchers)).toBe(before + 1)
  expect(await page.evaluate(() => window.locationTest.cleared)).toBe(before)
  await expect(page.getByText('Retry location')).toHaveCount(0)
  await page.evaluate(()=>window.locationTest.emit(6, -13.98312, 0, 33.77418))
  await expect(page.getByRole('heading',{name:'Check-in recorded'})).toBeVisible()
  await expect(page.locator('body')).toHaveAttribute('data-submissions', '1')
  await expectStopped(page)
})
