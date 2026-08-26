import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Local Playwright configuration.
 * Serves the app from ./app and runs tests against it.
 *
 * Usage:
 *   npx playwright test              # headless
 *   npx playwright test --headed     # headed
 *   npx playwright test --ui         # interactive UI mode
 */
export default defineConfig({
  testDir: './tests',
  // The drift evaluation specs are pure Node-side checks with their own
  // dedicated single-worker config (playwright.drift.config.ts) — they must
  // not also run (5x, once per browser project) under this config.
  testIgnore: '**/drift/evaluation/**',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 4 : undefined,
  timeout: 30_000,

  // Run retries at the end in a single worker so a flaky test can't be
  // influenced by whatever else was running alongside it.
  retryStrategy: 'isolated',

  reporter: [
    ['html', { open: 'never' }],
    ['list'],
  ],

  use: {
    baseURL: process.env.APP_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    launchOptions: {
      slowMo: parseInt(process.env.SLOW_MO || '0', 10),
    },
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 13'] },
    },
  ],

  /* Serve the Todo app before tests */
  webServer: {
    command: 'npx serve app -l 3000',
    port: 3000,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
