import { defineConfig } from '@playwright/test';

/**
 * Dedicated config for the Model & Prompt Drift *evaluation* specs
 * (tests/drift/evaluation/**). These specs are pure Node-side evaluator
 * checks — they never request a `page`/`context` fixture, so no browser is
 * ever launched. That keeps them fast, Linux-friendly in CI without
 * `playwright install --with-deps`, and safe to run with a single worker
 * so scenario fixtures are never evaluated concurrently against shared
 * state.
 *
 * The dashboard's own browser-based UI specs (tests/drift/dashboard.spec.ts)
 * intentionally live OUTSIDE this testDir and run under the main
 * playwright.config.ts instead, alongside the rest of the app's UI coverage.
 *
 * Usage:
 *   npx playwright test -c playwright.drift.config.ts
 */
export default defineConfig({
  testDir: './tests/drift/evaluation',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  timeout: 15_000,
  reporter: [['list']],
});
