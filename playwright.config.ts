import { defineConfig, devices } from '@playwright/test'

const CI = !!process.env.CI
const URL = 'http://localhost:4173'
// PW_CHANNEL=msedge runs the tests in an installed browser instead of Playwright's own download.
const channel = process.env.PW_CHANNEL

// The tests run against the built page, because offline use and the content policy only exist there.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? 'github' : 'list',
  use: { baseURL: URL, trace: 'on-first-retry', locale: 'en-GB', ...(channel && { channel }) },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: URL,
    reuseExistingServer: !CI,
    timeout: 120_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...(channel && { channel }) } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...(channel && { channel }) } },
  ],
})
