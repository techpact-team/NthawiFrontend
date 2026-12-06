import type { Locator, Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

/** Opt in during local verification; use only pages containing test records. */
export async function captureEvidence(page: Page, view: string, target: Page | Locator = page) {
  const directory = process.env.NTHAWI_SCREENSHOT_DIR
  if (!directory) return
  await mkdir(directory, { recursive: true })
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await target.screenshot({ path: join(directory, `${view}-${page.viewportSize()!.width}.png`), animations: 'disabled' })
}
