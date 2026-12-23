import { defineConfig } from '@playwright/test'

const liveFrontendUrl = process.env.NTHAWI_LIVE_FRONTEND_URL || 'http://localhost:3189'

export default defineConfig({
  testDir: './tests',
  testMatch: ['**/marketing-analytics.spec.ts', '**/copilot-ui.spec.ts', '**/contract-v1-ui.spec.ts', '**/live-fullstack.spec.ts', '**/phase38-device-onboarding.spec.ts', '**/phase38-contract-guard.spec.ts', '**/phase39-employee.spec.ts', '**/phase44-employee-creation.spec.ts', '**/phase44-offline-sync.spec.ts', '**/phase44-csp.spec.ts', '**/phase44-org-switch.spec.ts', '**/phase44-performance.spec.ts'],
  workers: 1,
  // Report each completed case instead of buffering a long stream of dots.
  reporter: 'list',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: liveFrontendUrl,
    // A missing UI control should fail near the assertion timeout rather
    // than consuming the entire integration-test deadline.
    actionTimeout: 20_000,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    viewport: { width: 1440, height: 900 },
  },
  webServer: process.env.NTHAWI_LIVE_FRONTEND_URL
    ? undefined
    : {
        command: 'node scripts/start-standalone.mjs',
        url: liveFrontendUrl,
        reuseExistingServer: !process.env.CI,
        env: {
          HOSTNAME: '127.0.0.1',
          PORT: '3189',
          NTHAWI_API_ORIGIN: process.env.NTHAWI_API_ORIGIN || 'http://localhost:3001',
        },
        timeout: 60_000,
      },
})
