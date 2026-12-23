import { defineConfig } from '@playwright/test'

const externalPreview = process.env.NTHAWI_TEST_BASE_URL
export default defineConfig({
  testDir: './tests',
  testIgnore: ['**/marketing-analytics.spec.ts', '**/copilot-ui.spec.ts', '**/admin-app.spec.ts', '**/contract-v1-ui.spec.ts', '**/live-fullstack.spec.ts', '**/phase38-device-onboarding.spec.ts', '**/phase39-employee.spec.ts', '**/phase44-employee-creation.spec.ts', '**/phase44-offline-sync.spec.ts', '**/phase44-csp.spec.ts', '**/phase44-org-switch.spec.ts', '**/phase44-performance.spec.ts'],
  workers: 2,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: externalPreview || 'http://127.0.0.1:3187',
    channel: process.env.PLAYWRIGHT_CHANNEL,
    viewport: { width: 1440, height: 900 },
  },
  webServer: externalPreview
    ? undefined
    : {
        command: 'node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3187',
        url: 'http://127.0.0.1:3187',
        env: {
          NEXT_PUBLIC_NTHAWI_DATA_MODE: 'demo',
          NTHAWI_NEXT_DIST_DIR: '.next-playwright',
        },
        timeout: 120_000,
      },
})
