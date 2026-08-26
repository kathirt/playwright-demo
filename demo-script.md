# Azure App Testing & Playwright Demo Script

## Customer Demo — Step-by-Step Guide

---

## Pre-Demo Setup Checklist

Before the demo, ensure the following are ready:

| # | Item | Command / Action |
|---|------|-----------------|
| 1 | Node.js 20+ installed (22 LTS recommended) | `node --version` |
| 2 | Azure CLI installed & logged in | `az login` |
| 3 | Project dependencies installed | `npm install` |
| 4 | Playwright browsers installed | `npx playwright install --with-deps` |
| 5 | Todo app deployed to Azure SWA | `azd up` (or SWA CLI) |
| 6 | Playwright Workspace created | `azd up` provisions it, or Azure Portal → "Playwright Workspaces" |
| 7 | Reporting enabled on the workspace | Workspace → **Storage configuration** → point at the demo storage account |
| 8 | `.env` configured | `PLAYWRIGHT_SERVICE_URL=wss://...` |
| 9 | **`APP_URL` cleared in `.env`** | Leave empty so Part 1 runs against localhost |

> ⚠️ **Common gotcha:** if `APP_URL` is set in `.env`, every local run silently targets
> that URL instead of the local dev server. Clear it before the local half of the demo.

**Versions used in this demo:** Playwright **1.62**, `@azure/playwright` **1.1.6**.

---

# PART 1: LOCAL TESTING DEMO

---

## Step 1 — Show the Todo Application

**Talking point:** "Let me first show you the application we'll be testing — a simple Todo app built with vanilla HTML/CSS/JS."

**Action:** Serve it locally.

```bash
npm run serve
# Open http://localhost:3000
```

**Demo:** Add a few todos, mark one complete, use the filters, delete one. Show that data persists on page reload.

**Key points to mention:**
- The app uses `data-testid` attributes on all interactive elements — a Playwright best practice for resilient selectors
- Every control also has a proper `aria-label`, which we'll exercise in the accessibility tests
- Data is stored in localStorage for persistence
- The app is deployed on Azure Static Web Apps (Free tier)

---

## Step 2 — Show the Test Architecture

**Talking point:** "Now let's look at how the tests are structured. We use the Page Object Model pattern for maintainability."

**Action:** Open `tests/fixtures.ts` in VS Code.

**Key points to mention:**
- `TodoPage` class encapsulates all selectors and actions
- Uses `getByTestId()` — Playwright's recommended selector strategy
- Reusable methods: `addTodo()`, `toggleTodo()`, `deleteTodo()`, `filterByActive()`
- Assertion helpers: `expectTodoCount()`, `expectTodoCompleted()`

**Highlight the `reset()` helper** — it uses Playwright 1.61's WebStorage API:

```typescript
async reset() {
    await this.page.goto('/');
    await this.page.localStorage.clear();   // no more page.evaluate()
    await this.page.reload();
    await expect(this.title).toBeVisible();
}
```

**Then open** `tests/todo-crud.spec.ts` and show how clean the tests are:

```typescript
test('should add a new todo', { tag: '@smoke' }, async () => {
    await todoPage.addTodo('Buy groceries');
    const ids = await todoPage.getVisibleTodoIds();
    expect(ids).toHaveLength(1);
    await todoPage.expectTodoText(ids[0], 'Buy groceries');
});
```

**Point out the tags** — `@smoke`, `@crud`, `@filter`, `@persistence`, `@visual`, `@a11y`. We'll use them in Step 5.

---

## Step 3 — Run Tests in UI Mode (Interactive)

**Talking point:** "Let me show you Playwright's interactive UI mode — great for debugging and exploring tests visually."

**Action:**

```bash
npm run test:ui
```

**Demo in the UI:**
1. Click a test to run it, then click an individual **action step** in the timeline
2. Use the **Before / Action / After** tabs to see the page state around each step
   *(the initial "Before" is `about:blank` — that's expected, not a bug)*
3. Show the **Locator** tab — it highlights which element each selector targets
4. Run all tests and show the green pass indicators

**Exit UI mode** when done.

---

## Step 4 — Watch a Test Execute Live

**Talking point:** "For a walkthrough, it's often clearer to just watch the browser drive itself."

**Action:**

```powershell
$env:SLOW_MO=500
npx playwright test tests/todo-crud.spec.ts --headed --project=chromium
```

**Key points:**
- `SLOW_MO` is wired into `launchOptions` in the config, so it costs nothing when unset
- A real Chrome window opens and every action is paced at 500 ms

---

## Step 5 — Run Tests Headless + Selective Runs

**Talking point:** "In CI/CD you'd run headless. And with tags, you can slice the suite for fast feedback."

**Action:**

```bash
# Full suite, all 5 browser projects
npx playwright test --ignore-snapshots

# Just the smoke tests
npm run test:smoke

# Just accessibility
npm run test:a11y
```

**While tests run, point out:**
- 5 browser projects: Chromium, Firefox, WebKit, Mobile Chrome, Mobile Safari
- **32 tests** per browser project
- `retryStrategy: 'isolated'` — retries are deferred to the end and run in a single worker, so a flaky test is re-run without interference from parallel neighbours
- Note the wall-clock duration; we'll compare it in Part 2

---

## Step 6 — Show the HTML Report

**Talking point:** "Playwright generates a rich HTML report after every run."

**Action:**

```bash
npm run report
```

**Demo in the report:**
1. Summary page — pass/fail/flaky/skipped counts
2. The **Speedboard** tab — tests sorted by duration, so you can see what's slowing the suite down
3. Click into a test to open the **trace viewer** — timeline, DOM snapshots, network, console
4. Show a screenshot-on-failure example, if any
5. Show the visual regression results — baseline vs. actual

---

## Step 7 — Visual Regression & Accessibility

**Action:** Open `tests/visual-regression.spec.ts`.

```typescript
await expect(page).toHaveScreenshot('todo-with-items.webp', {
    fullPage: true,
    maxDiffPixelRatio: 0.01,
});
```

**Talking point:** "Pixel-level comparison with configurable thresholds. Playwright 1.62 added **WebP** golden files — roughly half the size of PNG, which matters when baselines live in git."

**Then open** `tests/accessibility.spec.ts`:

```typescript
await expect(page).toMatchAriaSnapshot(`
  - navigation "Todo filters":
    - button "All"
    - button "Active"
    - button "Completed"
  - list "Todo list":
    - listitem: No todos yet — add one above!
`);
```

**Talking point:** "`page.accessibility` was removed in Playwright 1.57. ARIA snapshots are the supported replacement — they assert the accessibility tree as a readable YAML shape, plus `toHaveRole`, `toHaveAccessibleName`, and friends."

**Demo the failure mode:** delete an `aria-label` from `app/index.html`, re-run `npm run test:a11y`, and show the readable diff.

---

## Step 8 — Run the Same Tests Against Azure

**Talking point:** "The same tests work against any environment — just point them at a different URL."

**Action:**

```powershell
$env:APP_URL = "https://<your-swa>.azurestaticapps.net"
npx playwright test --project=chromium --ignore-snapshots
```

**Key points:**
- Identical test code, different `APP_URL`
- This validates the deployed app, not just localhost
- In CI/CD this runs automatically after every deployment

---

# PART 2: AZURE APP TESTING — PLAYWRIGHT WORKSPACES

---

## Step 9 — Introduce the Scaling Problem

**Talking point:** "Running 32 tests across 5 browsers on a single machine takes about 2 minutes. Real enterprise suites have thousands of tests. How do we scale?"

**Show the math:**
- 500 tests × 5 browsers = 2,500 test executions
- Single machine with 4 workers ≈ 30+ minutes
- With Playwright Workspaces: 20–100 workers = **under 3 minutes**

**Frame the product:** "**Azure App Testing** is the umbrella. Underneath it sit **Playwright Workspaces** for functional/E2E testing and **Azure Load Testing** for performance. Microsoft Playwright Testing — the old preview — retired in March 2026; Playwright Workspaces is the GA replacement."

---

## Step 10 — Provision Everything with One Command

**Talking point:** "The whole demo environment is infrastructure as code — nothing was clicked together by hand."

**Action:** Open `infra/main.bicep`, then run:

```bash
azd up
```

**Walk through what gets created:**

| Module | Resource | Why |
|---|---|---|
| `static-web-app.bicep` | Azure Static Web App | Hosts the Todo app |
| `playwright-workspace.bicep` | Playwright Workspace | Cloud-hosted browsers |
| `storage.bicep` | Storage account + container | Holds reports and traces |
| `log-analytics.bicep` | Log Analytics workspace | Diagnostics |

**Two details worth calling out in `playwright-workspace.bicep`:**

```bicep
properties: {
  regionalAffinity: 'Enabled'   // keep browser sessions near the workspace
  localAuth: 'Disabled'         // access tokens off — Entra ID only
}
```

**And in `storage.bicep`** — the CORS rule that lets Trace Viewer read traces straight from blob storage in the customer's browser:

```bicep
allowedOrigins: ['https://trace.playwright.dev']
allowedMethods: ['GET', 'OPTIONS']
```

**Talking point:** "Reporting is bring-your-own-storage. Your test artifacts stay in your subscription, under your RBAC — Microsoft never holds them."

---

## Step 11 — Tour the Workspace in the Portal

**Action:** Open the Azure Portal and navigate to the Playwright Workspace.

**Show:**
1. **Overview** — region, provisioning state
2. **Get started** — the browser endpoint URL (`wss://<region>.api.playwright.microsoft.com/...`)
3. **Storage configuration** — where reporting is enabled and pointed at the storage account
4. **Access control (IAM)** — the Contributor/Owner assignment the test identity needs
5. **Test runs** — currently empty; we'll fill it in Step 13

**Talking point:** "Your test code runs locally or in CI. Only the browser automation traffic goes to Azure over a WebSocket. Nothing about your source or your network has to change."

---

## Step 12 — Show the Service Configuration

**Action:** Open `playwright.service.config.ts` in VS Code.

```typescript
export default defineConfig(
  baseConfig,
  createAzurePlaywrightConfig(baseConfig, {
    exposeNetwork: '<loopback>',
    connectTimeout: 3 * 60 * 1000,
    os: serviceOs,                              // LINUX or WINDOWS
    serviceAuthType: ServiceAuth.ENTRA_ID,
    runName,                                    // labels the run in the portal
    credential: new DefaultAzureCredential(),
  }),
  {
    reporter: [
      ['html', { open: 'never' }],              // must be first
      ['list'],
      ['@azure/playwright/reporter'],           // uploads to your storage
    ],
  },
);
```

**Key points to explain:**
- `createAzurePlaywrightConfig()` — the current API; it replaced the older `getServiceConfig()`
- `exposeNetwork: '<loopback>'` — cloud browsers can reach *your* localhost app, so you can test before you deploy
- `serviceAuthType: ServiceAuth.ENTRA_ID` — access tokens behave like long-lived passwords and are disabled by default; Entra ID is also the only auth type that supports portal reporting
- `runName` — auto-derived from the CI run, or timestamped locally, so runs are easy to tell apart
- `@azure/playwright/reporter` — requires Playwright 1.57+ and the HTML reporter listed first
- **No test code changes** — same specs, different config file

---

## Step 13 — Run Tests on Cloud Browsers

**Talking point:** "Same 32 tests, now on cloud-hosted browsers with 20 parallel workers."

**Action:**

```bash
npm run test:cloud
```

Which runs:
```bash
npx playwright test -c playwright.service.config.ts --workers=20
```

**While tests run, point out:**
- 20 workers connecting to fresh cloud browsers over WebSocket
- Your machine is only orchestrating — CPU stays idle
- Compare the wall-clock time against Step 5

---

## Step 14 — Show Results in the Azure Portal ⭐

**Talking point:** "This is the part that's new in 2026 — results land in the portal, not just in a local folder."

**Action:** Azure Portal → Playwright Workspace → **Test runs**.

**Demo:**
1. Find the run by the `runName` from Step 13
2. Open it — pass/fail counts, duration, worker count
3. Click through to the uploaded **HTML report**
4. Open a trace → it launches **Trace Viewer** reading directly from your storage account

**Talking point:** "A developer gets a failing CI run and a link. They click it and land in a full time-travel trace — DOM snapshots, network, console — without cloning the repo or reproducing anything locally."

---

## Step 15 — Cross-OS Cloud Browsers

**Talking point:** "Customers frequently ask about Windows-specific rendering. One environment variable."

**Action:**

```bash
npm run test:cloud:windows
```

**Key points:**
- Same suite, `ServiceOS.WINDOWS` instead of `ServiceOS.LINUX`
- No Windows VMs to build, patch, or pay for while idle
- Linux is the cheaper default; use Windows where it actually matters

---

## Step 16 — Show the CI/CD Pipeline

**Action:** Open `.github/workflows/playwright.yml`.

**Walk through the jobs:**

1. **Deploy** — pushes the Todo app to Azure Static Web Apps
2. **Test (Cloud)** — matrix over `linux` and `windows`, 20 workers each
3. **Test (Local)** — fallback job running Chromium-only without Azure

**Key points:**
- OIDC federation via `azure/login@v2` — no secrets, no passwords, no token rotation
- **No `playwright install` step in the cloud job** — the browsers live in Azure, so that ~60 s per run disappears
- `PLAYWRIGHT_SERVICE_RUN_NAME` ties the portal run back to the GitHub run ID
- Reports uploaded both to Azure and as GitHub artifacts

**Talking point:** "Every pull request gets the full cross-browser, cross-OS suite in about a minute, and failures link straight to a trace."

---

# PART 3: AI-ASSISTED TEST AUTHORING

---

## Step 17 — Playwright Test Agents

**Talking point:** "Writing and maintaining tests is the real cost. Playwright now ships agents for that."

**Action:**

```bash
npm run agents:init      # npx playwright init-agents --loop=vscode
```

**Explain the three agents:**

| Agent | What it does |
|---|---|
| 🎭 **planner** | Explores the running app from a seed test and writes a Markdown test plan to `specs/` |
| 🎭 **generator** | Turns that plan into real specs in `tests/`, verifying every locator against the live page |
| 🎭 **healer** | Runs the suite, replays failures, inspects the current UI, and patches broken locators until green |

**Demo the healer (the money shot):**
1. Rename a `data-testid` in `app/index.html` so tests break
2. Run the suite — show the failure
3. Invoke the healer agent — it inspects the live DOM, updates the locator, re-runs, goes green

**Talking point:** "Note the healer *doesn't* paper over real bugs. If the functionality is genuinely broken rather than just relocated, it reports that instead of forcing a pass."

---

## Step 18 — Playwright MCP Server

**Talking point:** "And for exploratory work, the MCP server lets an AI agent drive a real browser."

**Action:**

```bash
npm run mcp              # npx playwright mcp
```

**Key points:**
- Bundled into Playwright as of 1.62 — no separate install
- **Snapshot-based, not screenshot-based**: it reads the accessibility tree, so a page costs ~200–400 tokens instead of thousands
- 40+ tools: navigation, forms, network interception, storage state, tracing, locator generation
- One-line VS Code setup:

```json
{ "mcpServers": { "playwright": { "command": "npx", "args": ["@playwright/mcp@latest"] } } }
```

**Talking point:** "This is how Copilot in VS Code can actually open your app, click through a flow, and write the test it just performed."

---

# KEY TAKEAWAYS (Closing Slide)

---

## Architecture Summary

```
┌─────────────────────┐     WebSocket      ┌──────────────────────────┐
│   Your Machine /    │ ──────────────────▶ │  Playwright Workspaces   │
│   CI/CD Agent       │                     │  (Azure App Testing)     │
│                     │                     │                          │
│  - Test code        │                     │  - Cloud browsers        │
│  - Playwright 1.62  │                     │  - Chromium / Firefox /  │
│  - @azure/playwright│                     │    WebKit                │
│  - Assertions       │                     │  - Linux + Windows       │
└─────────────────────┘                     │  - up to 100 workers     │
         │      │                           └──────────────────────────┘
         │      │                                        │
         │      │  reporter uploads                      │
         │      ▼                                        │
         │  ┌────────────────────┐                       │
         │  │  Your Storage      │◀──── Azure portal ────┘
         │  │  Account           │      "Test runs" +
         │  │  (reports+traces)  │      Trace Viewer
         │  └────────────────────┘
         │
         │              Tests against
         ▼
   ┌────────────────────┐
   │  Azure Static      │
   │  Web Apps          │
   │  (Todo App)        │
   └────────────────────┘
```

## Value Proposition

| Benefit | Detail |
|---------|--------|
| **Speed** | 20–100 parallel workers — minutes instead of hours |
| **No infrastructure** | Fully managed cloud browsers, no Selenium grid to patch |
| **Same code** | Zero test code changes — just swap the config file |
| **Cross-browser & cross-OS** | Chromium, Firefox, WebKit, mobile viewports, Linux + Windows |
| **Results where you need them** | Reports and traces in the Azure portal, one click to Trace Viewer |
| **Your data stays yours** | Reporting writes to *your* storage account under *your* RBAC |
| **Secure by default** | Microsoft Entra ID auth; access tokens disabled out of the box |
| **Cost effective** | Pay only for browser minutes consumed |
| **CI/CD ready** | GitHub Actions + Azure DevOps with OIDC federation |
| **AI-assisted** | Playwright test agents and MCP reduce authoring and maintenance cost |

## Service Limits Worth Knowing

| Item | Value |
|---|---|
| Parallel workers per workspace | 100 |
| Workspaces per region per subscription | 2 |
| Minimum Playwright version | 1.50 (1.57+ for portal reporting) |
| Supported runners | Playwright Test runner, NUnit |
| Hosted browser OS | Linux and Windows |
| Free trial | 30 days / 100 test minutes / 1 workspace |

> Confirm current pricing at **aka.ms/pww/pricing** before quoting figures.

## Next Steps for the Customer

1. Create a Playwright Workspace (Azure Portal, or Bicep as shown in Step 10)
2. `npm install -D @azure/playwright @azure/identity`
3. Add `playwright.service.config.ts` — about 15 lines
4. Enable Reporting and grant `Storage Blob Data Contributor` on a storage account
5. `npx playwright test -c playwright.service.config.ts --workers=20`
6. Wire into CI/CD with `azure/login@v2` and OIDC

**Total setup time: ~15 minutes**

## Migration Note (for existing MPT customers)

| Old | New |
|---|---|
| Microsoft Playwright Testing (preview) | Playwright Workspaces (GA) — MPT retired **8 March 2026** |
| `@azure/microsoft-playwright-testing` | `@azure/playwright` |
| `getServiceConfig()` | `createAzurePlaywrightConfig()` |
| `aka.ms/mpt/portal` | Azure portal workspace blade |
| Microsoft-managed results | Your own storage account |

---

## Useful Links

- Azure App Testing docs: https://learn.microsoft.com/azure/app-testing/
- Playwright Workspaces: https://learn.microsoft.com/azure/app-testing/playwright-workspaces/
- Playwright docs: https://playwright.dev
- Playwright MCP: https://playwright.dev/mcp/introduction
- `@azure/playwright` npm package: https://www.npmjs.com/package/@azure/playwright
- Azure samples: https://github.com/Azure/playwright-workspaces
- This demo repo: https://github.com/kathirt/playwright-demo

---

## Appendix — Command Cheat Sheet

```bash
# Local
npm test                          # full suite, all browsers
npm run test:ui                   # interactive UI mode
npm run test:smoke                # @smoke tagged only
npm run test:a11y                 # accessibility only
npm run test:update-snapshots     # refresh visual baselines
npm run report                    # open the HTML report

# Watch it drive (PowerShell)
$env:SLOW_MO=500; npx playwright test tests/todo-crud.spec.ts --headed --project=chromium

# Cloud
npm run test:cloud                # 20 workers, Linux browsers
npm run test:cloud:windows        # 20 workers, Windows browsers

# AI-assisted
npm run agents:init               # scaffold planner/generator/healer
npm run mcp                       # start the Playwright MCP server

# Infrastructure
azd up                            # provision SWA + workspace + storage
```

---

*Demo script for Azure App Testing & Playwright Workspaces*
*Playwright 1.62 · @azure/playwright 1.1.6 · Updated August 2026*
