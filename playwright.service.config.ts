import { defineConfig } from '@playwright/test';
import { createAzurePlaywrightConfig, ServiceOS } from '@azure/playwright';
import { DefaultAzureCredential } from '@azure/identity';
import baseConfig from './playwright.config';

/**
 * Azure Playwright Workspaces configuration.
 *
 * Extends the local config to run tests on cloud-hosted browsers
 * with massive parallelism (up to 50 workers).
 *
 * Prerequisites:
 *   1. Create a Playwright Workspaces resource in Azure Portal
 *   2. Copy the browser endpoint URL to .env as PLAYWRIGHT_SERVICE_URL
 *   3. Run `az login` for local auth, or configure OIDC for CI/CD
 *
 * Usage:
 *   npx playwright test -c playwright.service.config.ts --workers=20
 */
export default defineConfig(
  baseConfig,
  createAzurePlaywrightConfig(baseConfig, {
    // Allow cloud browsers to reach localhost apps via loopback
    exposeNetwork: '<loopback>',

    // Connection timeout (3 minutes) — allows for cold-start of cloud browsers
    connectTimeout: 3 * 60 * 1000,

    // Run on Linux browsers in the cloud
    os: ServiceOS.LINUX,

    // Authenticate via Microsoft Entra ID
    // Locally: `az login` → DefaultAzureCredential picks up token
    // CI/CD: OIDC federation via azure/login@v2 action
    credential: new DefaultAzureCredential(),
  }),
);
