# Azure App Testing & Playwright Demo Script

## Customer Demo — Step-by-Step Guide

---

## Pre-Demo Setup Checklist

Before the demo, ensure the following are ready:

| # | Item | Command / Action |
|---|------|-----------------|
| 1 | Node.js 18+ installed | `node --version` |
| 2 | Azure CLI installed & logged in | `az login` |
| 3 | Project dependencies installed | `npm install` |
| 4 | Playwright browsers installed | `npx playwright install --with-deps` |
| 5 | Todo app deployed to Azure SWA | URL: `https://agreeable-coast-02562b40f.2.azurestaticapps.net` |
| 6 | (For cloud demo) Playwright Workspaces resource created | Azure Portal → "Playwright Workspaces" |
| 7 | (For cloud demo) `.env` file configured | `PLAYWRIGHT_SERVICE_URL=wss://...` |

---

# PART 1: LOCAL TESTING DEMO

---

## Step 1 — Show the Todo Application

**Talking point:** "Let me first show you the application we'll be testing — a simple Todo app built with vanilla HTML/CSS/JS."

**Action:** Open the deployed app in a browser.

```
https://agreeable-coast-02562b40f.2.azurestaticapps.net
```

**Demo:** Add a few todos, mark one complete, use the filters, delete one. Show that data persists on page reload.

**Key points to mention:**
- The app uses `data-testid` attributes on all interactive elements — this is a Playwright best practice for resilient test selectors
- Data is stored in localStorage for persistence
- The app is deployed on Azure Static Web Apps (Free tier)

---

## Step 2 — Show the Test Architecture

**Talking point:** "Now let's look at how the tests are structured. We use the Page Object Model pattern for maintainability."

**Action:** Open `tests/fixtures.ts` in VS Code.

**Key points to mention:**
- `TodoPage` class encapsulates all selectors and actions
- Uses `getByTestId()` — Playwright's recommended selector strategy
- Reusable methods: `addTodo()`, `toggleTodo()`, `deleteTodo()`, `filterByActive()`, etc.
- Assertion helpers: `expectTodoCount()`, `expectTodoCompleted()`, etc.

**Then open** `tests/todo-crud.spec.ts` and show how clean the tests are:

```typescript
test('should add a new todo', async () => {
    await todoPage.addTodo('Buy groceries');
    const ids = await todoPage.getVisibleTodoIds();
    expect(ids).toHaveLength(1);
    await todoPage.expectTodoText(ids[0], 'Buy groceries');
});
```

---

## Step 3 — Run Tests in UI Mode (Interactive)

**Talking point:** "Let me show you Playwright's interactive UI mode — great for debugging and exploring tests visually."

**Action:** Run in the terminal:

```bash
npm run test:ui
```

**Demo in the UI:**
1. Click on a test to run it — show the browser rendering in real-time
2. Point out the timeline at the bottom — each action step is recorded
3. Click on a step to see a snapshot of the page at that moment
4. Show the "Locator" tab — it highlights which element each selector targets
5. Run all tests and show the green pass indicators

**Exit UI mode** when done (close the window).

---

## Step 4 — Run Tests Headless (All Browsers)

**Talking point:** "In a real CI/CD pipeline, you'd run tests headless. Let's run across Chromium, Firefox, and WebKit."

**Action:**

```bash
npx playwright test --ignore-snapshots
```

**While tests run, point out:**
- Tests run in parallel with 4 workers by default
- 5 browser projects configured: Chromium, Firefox, WebKit, Mobile Chrome, Mobile Safari
- 27 tests total × 5 browsers = tests across all viewport/browser combinations
- Execution time on a single machine (note the duration)

---

## Step 5 — Show the HTML Report

**Talking point:** "Playwright generates a beautiful HTML report after every run."

**Action:**

```bash
npm run report
```

**Demo in the report:**
1. Show the summary page — pass/fail/flaky/skipped counts
2. Click into a test to see the detailed trace
3. Show the trace viewer — timeline, DOM snapshots, network requests, console logs
4. Show a screenshot-on-failure example (if any test failed)
5. Show the visual regression test results — baseline vs. actual screenshots

---

## Step 6 — Run Tests Against the Deployed Azure App

**Talking point:** "The same tests work against any environment. Let me run them against our Azure deployment."

**Action:**

```bash
$env:APP_URL = "https://agreeable-coast-02562b40f.2.azurestaticapps.net"
npx playwright test --project=chromium --ignore-snapshots
```

**Key points:**
- Exact same test code, just a different `APP_URL`
- This validates the deployed app, not just localhost
- In CI/CD, this runs automatically after every deployment

---

# PART 2: AZURE PLAYWRIGHT WORKSPACES (CLOUD TESTING)

---

## Step 7 — Introduce the Scaling Problem

**Talking point:** "Running 27 tests across 5 browsers on a single machine takes about 2 minutes. But real enterprise test suites have thousands of tests. How do we scale?"

**Show the math:**
- 500 tests × 5 browsers = 2,500 test executions
- Single machine with 4 workers ≈ 30+ minutes
- With Azure Playwright Workspaces: 20-50 workers = **under 3 minutes**

---

## Step 8 — Show the Azure Playwright Workspaces Resource

**Action:** Open the Azure Portal and navigate to the Playwright Workspaces resource.

**Show:**
1. The resource overview page
2. The "Get Started" section with the browser endpoint URL
3. The usage/metrics dashboard (if available)

**Talking point:** "Playwright Workspaces provides cloud-hosted browsers. Your test code runs locally or in CI, but the browsers run in Azure — giving you massive parallelism without managing browser infrastructure."

---

## Step 9 — Show the Service Configuration

**Action:** Open `playwright.service.config.ts` in VS Code.

```typescript
export default defineConfig(
  baseConfig,
  createAzurePlaywrightConfig(baseConfig, {
    exposeNetwork: '<loopback>',
    connectTimeout: 3 * 60 * 1000,
    os: ServiceOS.LINUX,
    credential: new DefaultAzureCredential(),
  }),
);
```

**Key points to explain:**
- `createAzurePlaywrightConfig()` — wraps your local config to redirect browser connections to Azure
- `exposeNetwork: '<loopback>'` — cloud browsers can reach your localhost app (great for pre-deploy testing)
- `ServiceOS.LINUX` — cloud browsers run on Linux for speed and cost
- `DefaultAzureCredential` — secure auth via `az login` (local) or OIDC federation (CI/CD)
- **No code changes needed** in test files — same tests, different config

---

## Step 10 — Run Tests on Azure Playwright Workspaces

**Talking point:** "Now let's run the same tests on cloud-hosted browsers with 20 parallel workers."

**Action:**

```bash
npm run test:cloud
```

This runs:
```bash
npx playwright test -c playwright.service.config.ts --workers=20
```

**While tests run, point out:**
- 20 workers running simultaneously in Azure
- Each worker connects to a fresh cloud browser via WebSocket
- Your test code stays local — only browser interactions go to Azure
- Compare execution time with the local run from Step 4

---

## Step 11 — Compare Results

**Create a comparison table on the whiteboard or slide:**

| Metric | Local (4 workers) | Cloud (20 workers) |
|--------|-------------------|---------------------|
| Workers | 4 | 20 |
| Browsers | Local machine | Azure cloud |
| Total time | ~2 min | ~30 sec |
| Infrastructure | You manage | Fully managed |
| Cost | Your CPU/RAM | Pay-per-minute |

---

## Step 12 — Show the CI/CD Pipeline

**Action:** Open `.github/workflows/playwright.yml` in VS Code.

**Walk through the 3 jobs:**

1. **Deploy** — pushes the Todo app to Azure Static Web Apps
2. **Test (Cloud)** — runs full suite on Playwright Workspaces with 20 workers
3. **Test (Local)** — fallback job running Chromium-only without Azure

**Key points:**
- OIDC federation — no passwords stored, uses `azure/login@v2` with federated credentials
- Test report uploaded as a GitHub Actions artifact
- Runs on every push/PR to `main`

**Talking point:** "Every pull request gets the full cross-browser test suite run in under a minute. Developers get fast feedback without maintaining browser infrastructure."

---

## Step 13 — Show Visual Regression Testing

**Action:** Open `tests/visual-regression.spec.ts` in VS Code.

```typescript
test('with todos screenshot', async ({ page }) => {
    await todoPage.addMultipleTodos('Design wireframes', 'Implement API', 'Write tests');
    const ids = await todoPage.getVisibleTodoIds();
    await todoPage.toggleTodo(ids[1]);
    await expect(page).toHaveScreenshot('todo-with-items.png', {
        fullPage: true,
        maxDiffPixelRatio: 0.01,
    });
});
```

**Show** the baseline screenshots in `tests/visual-regression.spec.ts-snapshots/`.

**Talking point:** "Visual regression tests catch unintended UI changes — pixel-level comparison with configurable thresholds. Baselines are committed to git and compared on every run."

---

# KEY TAKEAWAYS (Closing Slide)

---

## Architecture Summary

```
┌─────────────────────┐     WebSocket      ┌──────────────────────────┐
│   Your Machine /    │ ──────────────────▶ │  Azure Playwright        │
│   CI/CD Agent       │                     │  Workspaces              │
│                     │                     │                          │
│  - Test code        │                     │  - Cloud browsers        │
│  - Playwright       │                     │  - Chromium / Firefox /  │
│  - @azure/playwright│                     │    WebKit                │
│  - Assertions       │                     │  - 20-50 parallel workers│
└─────────────────────┘                     └──────────────────────────┘
         │                                              │
         │              Tests against                    │
         └──────────────────────────────────────────────┘
                              │
                    ┌─────────▼──────────┐
                    │  Azure Static      │
                    │  Web Apps          │
                    │  (Todo App)        │
                    └────────────────────┘
```

## Value Proposition

| Benefit | Detail |
|---------|--------|
| **Speed** | 20-50x parallelism — minutes instead of hours |
| **No infrastructure** | Fully managed cloud browsers, no Selenium grid |
| **Same code** | Zero test code changes — just swap the config file |
| **Cross-browser** | Chromium, Firefox, WebKit, mobile viewports |
| **Secure** | Microsoft Entra ID auth, no passwords |
| **Cost effective** | Pay only for browser minutes consumed |
| **CI/CD ready** | GitHub Actions + Azure DevOps out of the box |

## Next Steps for the Customer

1. Create a Playwright Workspaces resource (Azure Portal → Marketplace)
2. Install `@azure/playwright` in their existing Playwright project
3. Add `playwright.service.config.ts` (5 lines of config)
4. Run `npm test -- -c playwright.service.config.ts --workers=20`
5. Integrate into CI/CD pipeline

**Total setup time: ~15 minutes**

---

## Useful Links

- Azure Playwright Workspaces docs: https://learn.microsoft.com/azure/app-testing/playwright-workspaces/
- Playwright docs: https://playwright.dev
- `@azure/playwright` npm package: https://www.npmjs.com/package/@azure/playwright
- This demo repo: (your GitHub repo URL)

---

*Demo script prepared for Azure App Testing & Playwright Workspaces customer demo*
*Date: March 2026*
