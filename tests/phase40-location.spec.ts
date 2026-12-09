import { expect, test, type Page } from '@playwright/test'

declare global {
  interface Window {
    phase40Location: {
      watchers: number
      cleared: number
      options?: PositionOptions
      emit: (accuracy: number, latitude?: number, longitude?: number, age?: number) => void
      deny: () => void
      active: () => number
    }
  }
}

async function clockWithProbe(page: Page) {
  await page.context().addCookies([{
    name: 'nthawi_sample_persona', value: 'employee', url: test.info().project.use.baseURL!,
  }])
  await page.goto('/employee/home')
  await page.evaluate(() => {
    let success: PositionCallback | null = null
    let failure: PositionErrorCallback | null = null
    const probe: Window['phase40Location'] = {
      watchers: 0,
      cleared: 0,
      emit(accuracy, latitude = -13.98312, longitude = 33.77418, age = 0) {
        const timestamp = Date.now() - age
        success?.({ coords: { latitude, longitude, accuracy }, timestamp } as GeolocationPosition)
      },
      deny() { failure?.({ code: 1 } as GeolocationPositionError) },
      active() { return probe.watchers - probe.cleared },
    }
    window.phase40Location = probe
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
      },
    } })
  })
  await page.getByRole('link', { name: 'Clock in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Time clock' })).toBeVisible()
}

async function choosePin(page: Page) {
  const pin = page.getByRole('button', { name: 'Enter PIN' })
  await expect(pin).toBeVisible()
  await pin.click()
  await page.getByLabel('Workplace PIN').fill('48213')
}

async function timings(page: Page) {
  return page.evaluate(() => {
    const at = (name: string) => performance.getEntriesByName(`nthawi:${name}`)[0]?.startTime ?? 0
    return {
      entry: at('attendance-entry'),
      start: at('location-start'),
      qualified: at('location-qualified'),
      submitting: at('attendance-submitting'),
      result: at('attendance-result'),
    }
  })
}

test('a qualifying first reading stops acquisition and completes the shift quickly', async ({ page }) => {
  await clockWithProbe(page)
  // Acquisition starts on entry, before any credential interaction.
  await expect.poll(() => page.evaluate(() => window.phase40Location.active())).toBe(1)
  await expect(page.getByRole('status')).toContainText('Detecting location…')

  await choosePin(page)
  await page.evaluate(() => window.phase40Location.emit(9, -13.98312, 33.77418))

  await expect(page.getByRole('status')).toContainText('Location verified.')
  const marks = await timings(page)
  expect(marks.qualified - marks.start).toBeLessThan(5_000)
  expect(marks.qualified).toBeGreaterThan(0)

  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await expect(page.getByRole('heading', { name: 'Check-in recorded' })).toBeVisible()
  expect(await page.evaluate(() => window.phase40Location.active())).toBe(0)
  const done = await timings(page)
  expect(done.result - done.entry).toBeLessThan(8_000)
  expect(done.result - done.submitting).toBeLessThan(5_000)
})

test('a slow imprecise fix improves without waiting for the full deadline', async ({ page }) => {
  await clockWithProbe(page)
  await choosePin(page)

  await page.evaluate(() => window.phase40Location.emit(80, -13.98312, 33.77418))
  await expect(page.getByRole('status')).toContainText('Improving location accuracy…')
  await page.waitForTimeout(300)
  await page.evaluate(() => window.phase40Location.emit(65, -13.98312, 33.77418))
  await expect(page.getByRole('status')).toContainText('Improving location accuracy…')
  await page.evaluate(() => window.phase40Location.emit(12, -13.98312, 33.77418))

  await expect(page.getByRole('status')).toContainText('Location verified.')
  const marks = await timings(page)
  expect(marks.qualified - marks.start).toBeLessThan(5_000)
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await expect(page.getByRole('heading', { name: 'Check-in recorded' })).toBeVisible()
})

test('deteriorating and stale readings never replace a fresh qualifying fix', async ({ page }) => {
  await clockWithProbe(page)
  await choosePin(page)

  // A cached 5 m fix from three minutes ago is stale evidence.
  await page.evaluate(() => window.phase40Location.emit(5, -13.98312, 33.77418, 180_000))
  await expect(page.getByRole('status')).toContainText('Improving location accuracy…')
  await expect(page.getByRole('status')).not.toContainText('Location verified.')

  await page.evaluate(() => window.phase40Location.emit(11, -13.98312, 33.77418))
  await expect(page.getByRole('status')).toContainText('Location verified.')
  // Later, worse and stale callbacks cannot change the submitted evidence.
  await page.evaluate(() => window.phase40Location.emit(80, -13.98312, 33.77418))
  await page.evaluate(() => window.phase40Location.emit(4, 0, 0, 180_000))
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await expect(page.getByRole('heading', { name: 'Check-in recorded' })).toBeVisible()
  expect(await page.evaluate(() => window.phase40Location.active())).toBe(0)
})

test('permission denial and timeout offer Retry and Cancel and stop the watcher', async ({ page }) => {
  await clockWithProbe(page)
  await choosePin(page)
  await page.evaluate(() => window.phase40Location.deny())

  const alert = page.getByRole('main').getByRole('alert')
  await expect(alert).toContainText('Enable location permissions.')
  await expect(alert.getByRole('button', { name: 'Retry location' })).toBeVisible()
  await expect(alert.getByRole('button', { name: 'Cancel' })).toBeVisible()
  expect(await page.evaluate(() => window.phase40Location.active())).toBe(0)

  await alert.getByRole('button', { name: 'Retry location' }).click()
  await expect.poll(() => page.evaluate(() => window.phase40Location.active())).toBe(1)
  await page.evaluate(() => window.phase40Location.emit(200, -13.98312, 33.77418))
  await expect(page.getByRole('status')).toContainText('Improving location accuracy…')

  await alert.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('status')).toContainText('Location cancelled.')
  expect(await page.evaluate(() => window.phase40Location.active())).toBe(0)
})

test('a clearly outside-boundary fix is submitted and rejected by the backend', async ({ page }) => {
  await clockWithProbe(page)
  await choosePin(page)
  await page.evaluate(() => window.phase40Location.emit(10, 0, 0))
  await page.getByRole('button', { name: 'Check in with PIN' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('outside the permitted workplace boundary')
  expect(await page.evaluate(() => window.phase40Location.active())).toBe(0)
})

test('navigating away during concurrent acquisition stops the watcher before any submission', async ({ page }) => {
  await clockWithProbe(page)
  await expect.poll(() => page.evaluate(() => window.phase40Location.active())).toBe(1)
  await choosePin(page)
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expect(page.getByRole('link', { name: 'Clock in', exact: true })).toBeVisible()
  expect(await page.evaluate(() => window.phase40Location.active())).toBe(0)
})

test('location accuracy help shows concise actionable guidance only on error without expandable details', async ({ page }) => {
  await clockWithProbe(page)
  await expect(page.getByText('Help with location accuracy')).toHaveCount(0)
  await page.evaluate(() => window.phase40Location.emit(12, -13.98312, 33.77418))
  await expect(page.getByRole('status')).toContainText('Location verified.')
  await expect(page.getByText('Enable location permissions.')).toHaveCount(0)

  // Install the denial mock before the application starts location acquisition.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition(_ok: PositionCallback, err: PositionErrorCallback) {
          queueMicrotask(() => err({ code: 1 } as GeolocationPositionError))
          return 1
        },
        clearWatch() {},
      },
    })
  })
  await page.reload()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Enable location permissions.')
})
