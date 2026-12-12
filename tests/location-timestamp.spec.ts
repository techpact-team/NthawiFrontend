import { expect, test } from '@playwright/test'
import {
  isLocationTimestampWithinAcquisitionWindow as acquisitionOk,
  isLocationTimestampWithinBackendWindow as backendOk,
  normalizeLocationTimestamp as normalize,
  normalizePosition,
} from '../lib/geo'

const now = 1_797_062_497_879 // a fixed millisecond epoch

test.describe('location timestamp normalization', () => {
  test('millisecond readings are unchanged', () => {
    for (const ts of [now, now - 500, now - 29_000, now + 1_000]) expect(normalize(ts, now)).toBe(ts)
    const position = { coords: { latitude: 1, longitude: 2, accuracy: 5, toJSON: () => ({}) }, timestamp: now - 500, toJSON: () => ({}) } as unknown as GeolocationPosition
    expect(normalizePosition(position, now)).toBe(position)
  })

  test('microsecond readings become milliseconds with coordinates untouched', () => {
    expect(normalize((now - 900) * 1000, now)).toBe(now - 900)
    expect(normalize(now * 1000 + 999, now)).toBe(now + 1) // sub-millisecond part is rounded
    const coords = { latitude: -13.98312, longitude: 33.77418, accuracy: 8, toJSON: () => ({ latitude: -13.98312 }) }
    const raw = { coords, timestamp: (now - 900) * 1000, toJSON: () => ({}) } as unknown as GeolocationPosition
    const fixed = normalizePosition(raw, now)
    expect(fixed.timestamp).toBe(now - 900)
    expect(fixed.coords).toBe(coords)
    expect(fixed.toJSON()).toEqual({ coords: { latitude: -13.98312 }, timestamp: now - 900 })
    expect(new Date(fixed.timestamp).toISOString()).toBe(new Date(now - 900).toISOString())
  })

  test('fresh readings pass and stale readings fail, in either unit', () => {
    for (const fresh of [now - 1_000, (now - 1_000) * 1000]) {
      const ts = normalize(fresh, now)
      expect(acquisitionOk(ts, now)).toBe(true)
      expect(backendOk(ts, now)).toBe(true)
    }
    for (const stale of [now - 121_000, (now - 121_000) * 1000, now - 86_400_000, (now - 86_400_000) * 1000]) {
      expect(backendOk(normalize(stale, now), now)).toBe(false)
    }
    // Older than the 30 s acquisition window but within the 120 s submission window.
    expect(acquisitionOk(normalize((now - 60_000) * 1000, now), now)).toBe(false)
    expect(backendOk(normalize((now - 60_000) * 1000, now), now)).toBe(true)
  })

  test('invalid timestamps are rejected', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -1, -now]) {
      const ts = normalize(bad, now)
      expect(Number.isNaN(ts)).toBe(true)
      expect(acquisitionOk(ts, now)).toBe(false)
      expect(backendOk(ts, now)).toBe(false)
    }
    // Seconds are not rescaled: a value 1000x too small is never fresh.
    expect(backendOk(normalize(Math.floor(now / 1000), now), now)).toBe(false)
  })

  test('future readings are rejected', () => {
    for (const future of [now + 31_000, (now + 31_000) * 1000, now + 86_398_354, (now + 3_600_000) * 1000]) {
      const ts = normalize(future, now)
      expect(acquisitionOk(ts, now)).toBe(false)
      expect(backendOk(ts, now)).toBe(false)
    }
  })
})

for (const engine of ['chromium', 'webkit'] as const) {
  test(`${engine} attendance location capture records a PIN check-in`, async ({ playwright, baseURL }) => {
    const browser = await playwright[engine].launch()
    try {
      const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, permissions: ['geolocation'] })
      const page = await context.newPage()
      await page.goto('/preview')
      await page.getByRole('button', { name: /^Employee/ }).click()
      await expect(page).not.toHaveURL(/\/preview$/)
      await page.getByRole('link', { name: 'Clock in', exact: true }).click()
      await page.getByRole('button', { name: 'Enter PIN' }).click()
      await page.getByLabel('Workplace PIN').fill('48213')
      await context.setGeolocation({ latitude: -13.98312, longitude: 33.77418, accuracy: 10 })
      // Record the engine's raw unit for the evidence log (WebKit currently reports microseconds).
      const reading = await page.evaluate(() => new Promise<{ ts: number; now: number }>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(p => resolve({ ts: p.timestamp, now: Date.now() }), reject, { maximumAge: 0 })))
      test.info().annotations.push({ type: 'raw-timestamp-ratio', description: (reading.ts / reading.now).toFixed(3) })
      await page.getByRole('button', { name: 'Check in with PIN' }).click()
      await expect(page.getByRole('heading', { name: 'Check-in recorded' })).toBeVisible()
    } finally {
      await browser.close()
    }
  })
}
