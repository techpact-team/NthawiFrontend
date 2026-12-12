import type { Page } from '@playwright/test'

/**
 * Wait for finite animations (such as the 100 ms dialog fade/zoom-in) to finish
 * before an axe scan. Mid-fade, axe blends colours with what is behind the dialog:
 * frozen 10–50 ms into the fade, the dialog's primary button measured 1.17–4.37:1,
 * against 6.5:1 once settled. Infinite animations (spinners) are not awaited.
 */
export async function settleAnimations(page: Page) {
  await page.evaluate(() => Promise.allSettled(document.getAnimations()
    .filter(animation => Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)))
    .map(animation => animation.finished)).then(() => undefined))
}
