# Playwright Demo — Azure App Testing & Playwright Workspaces

A sample **Todo App** with a comprehensive **Playwright** E2E test suite that runs both locally and at scale on **Azure Playwright Workspaces** (Azure App Testing).

## What This Demo Shows

| Feature | Description |
|---------|-------------|
| **Local Testing** | Playwright tests running against a local dev server |
| **Cloud Testing** | Same tests running on Azure Playwright Workspaces with 20+ parallel workers |
| **Cross-Browser** | Chromium, Firefox, WebKit, + mobile viewports |
| **Visual Regression** | Screenshot comparison tests |
| **Page Object Model** | Clean, maintainable test architecture |
| **CI/CD Pipeline** | GitHub Actions workflow with deploy + test |
| **Azure SWA Hosting** | Todo app deployed to Azure Static Web Apps |

## Project Structure

```
PlaywrightDemo/
├── app/                              # Todo web application
│   ├── index.html                    # Main HTML
│   ├── styles.css                    # Styles
│   ├── app.js                        # Vanilla JS logic
│   └── staticwebapp.config.json      # Azure SWA config
├── tests/                            # Playwright E2E tests
│   ├── fixtures.ts                   # TodoPage Page Object Model
│   ├── todo-crud.spec.ts             # CRUD operations
│   ├── todo-filter.spec.ts           # Filter functionality
│   ├── todo-persistence.spec.ts      # localStorage persistence
│   └── visual-regression.spec.ts     # Screenshot comparisons
├── .github/workflows/
│   └── playwright.yml                # CI/CD pipeline
├── playwright.config.ts              # Local Playwright config
├── playwright.service.config.ts      # Azure Playwright Workspaces config
├── package.json
├── tsconfig.json
├── .env.example                      # Environment variable template
└── README.md
```

## Prerequisites

- **Node.js** 18+ (recommended: 20 LTS)
- **Azure subscription** (for cloud testing)
- **Azure CLI** (`az login` for authentication)

## Quick Start

### 1. Install dependencies

```bash
npm install
npx playwright install --with-deps
```

### 2. Run tests locally

```bash
# Headless (all browsers)
npm test

# Interactive UI mode
npm run test:ui

# Headed mode (see the browser)
npm run test:headed

# View HTML report
npm run report
```

### 3. Run the app standalone

```bash
npm run serve
# Open http://localhost:3000
```

## Azure Playwright Workspaces Setup

### 1. Create the resource

1. Go to [Azure Portal](https://portal.azure.com)
2. Search **"Playwright Workspaces"** in the Marketplace
3. Create a new workspace (select region, resource group)
4. Once created, go to the resource → **Get Started** → copy the **Browser Endpoint URL**

### 2. Configure locally

```bash
# Copy the environment template
cp .env.example .env

# Edit .env and paste your browser endpoint URL
# PLAYWRIGHT_SERVICE_URL=wss://eastus.api.playwright.microsoft.com/playwrightworkspaces/<id>/browsers
```

### 3. Authenticate

```bash
az login
```

### 4. Run tests on cloud browsers

```bash
# Run with 20 parallel workers on Azure
npm run test:cloud
```

## CI/CD (GitHub Actions)

The workflow at `.github/workflows/playwright.yml` runs on push/PR to `main`:

1. **Deploy** — pushes the Todo app to Azure Static Web Apps
2. **Test (Cloud)** — runs full test suite on Playwright Workspaces with 20 workers
3. **Test (Local)** — fallback job running Chromium-only tests without Azure

### Required GitHub Secrets

| Secret | Description |
|--------|-------------|
| `AZURE_CLIENT_ID` | App registration client ID (for OIDC) |
| `AZURE_TENANT_ID` | Microsoft Entra tenant ID |
| `AZURE_SUBSCRIPTION_ID` | Azure subscription ID |
| `PLAYWRIGHT_SERVICE_URL` | Playwright Workspaces browser endpoint |
| `AZURE_STATIC_WEB_APPS_API_TOKEN` | SWA deployment token |

## Demo Script

### Slide 1 — Local Testing
```bash
npm run test:ui
```
Show the Playwright UI, run tests interactively, inspect traces.

### Slide 2 — Scale with Azure
```bash
npm run test:cloud
```
Show 20 workers running in parallel on cloud browsers. Compare execution time.

### Slide 3 — Cross-Browser
Show tests running on Chromium, Firefox, WebKit, and mobile viewports simultaneously.

### Slide 4 — CI/CD
Show the GitHub Actions workflow, the deploy + test pipeline, and the uploaded report artifact.

### Slide 5 — Visual Regression
Show screenshot diffs from the visual regression tests.

## Key Concepts (Talking Points)

- **`@azure/playwright`** — the new GA package (replaces deprecated `@azure/microsoft-playwright-testing`)
- **`createAzurePlaywrightConfig()`** — wraps your local config to connect to cloud browsers
- **`exposeNetwork: '<loopback>'`** — lets cloud browsers reach your localhost app
- **`DefaultAzureCredential`** — secure auth via `az login` (local) or OIDC (CI/CD)
- **`ServiceOS.LINUX`** — cloud browsers run on Linux for speed and cost

## License

MIT
