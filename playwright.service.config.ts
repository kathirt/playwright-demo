import { defineConfig } from '@playwright/test';
import { createAzurePlaywrightConfig, ServiceOS, ServiceAuth } from '@azure/playwright';
import { DefaultAzureCredential } from '@azure/identity';
import baseConfig from './playwright.config';

/**
 * Azure App Testing — Playwright Workspaces configuration.
 *
 * Runs tests on cloud-hosted browsers with massive parallelism (up to 100
 * workers per workspace) and publishes results to the Azure portal
 * "Test runs" blade via the @azure/playwright reporter.
 *
 * Prerequisites:
 *   1. Create a Playwright Workspace in Azure (or run `azd up`)
 *   2. Copy the browser endpoint URL to .env as PLAYWRIGHT_SERVICE_URL
 *   3. Enable Reporting on the workspace's "Storage configuration" tab
 *   4. Run `az login` for local auth, or configure OIDC for CI/CD
 *
 * Usage:
 *   npx playwright test -c playwright.service.config.ts --workers=20
 */

/** Cloud browsers run Linux by default; set PLAYWRIGHT_SERVICE_OS=windows to switch. */
const serviceOs =
  process.env.PLAYWRIGHT_SERVICE_OS?.toLowerCase() === 'windows'
    ? ServiceOS.WINDOWS
    : ServiceOS.LINUX;

const runName =
  process.env.PLAYWRIGHT_SERVICE_RUN_NAME ||
  (process.env.GITHUB_RUN_ID
    ? `ci-${process.env.GITHUB_REF_NAME}-${process.env.GITHUB_RUN_ID}`
    : `local-${new Date().toISOString()}`);

export default defineConfig(
  baseConfig,
  createAzurePlaywrightConfig(baseConfig, {
    // Allow cloud browsers to reach localhost apps via loopback
    exposeNetwork: '<loopback>',

    // Connection timeout (3 minutes) — allows for cold-start of cloud browsers
    connectTimeout: 3 * 60 * 1000,

    os: serviceOs,

    // Entra ID is the only auth type that supports portal reporting.
    serviceAuthType: ServiceAuth.ENTRA_ID,

    // Labels the run in the Azure portal so runs are easy to tell apart.
    runName,

    // Locally: `az login` → DefaultAzureCredential picks up token
    // CI/CD: OIDC federation via azure/login@v2 action
    credential: new DefaultAzureCredential(),
  }),
  {
    reporter: [
      // The html reporter must be first — the Azure reporter uploads its output.
      ['html', { open: 'never' }],
      ['list'],
      ['@azure/playwright/reporter'],
    ],
  },
);
