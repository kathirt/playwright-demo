# Playwright Demo — Azure App Testing & Playwright Workspaces

A sample **Todo App** with a comprehensive **Playwright** E2E test suite that runs both locally and at scale on **Azure Playwright Workspaces** (Azure App Testing).

## What This Demo Shows

| Feature | Description |
|---------|-------------|
| **Local Testing** | Playwright tests running against a local dev server |
| **Cloud Testing** | Same tests running on Azure Playwright Workspaces with 20+ parallel workers |
| **Portal Reporting** | Reports and traces published to the Azure portal via `@azure/playwright/reporter` |
| **Cross-Browser** | Chromium, Firefox, WebKit, + mobile viewports |
| **Cross-OS Cloud Browsers** | Linux and Windows hosted browsers from the same suite |
| **Visual Regression** | WebP screenshot comparison tests |
| **Accessibility** | ARIA snapshot and accessible-name assertions |
| **Page Object Model** | Clean, maintainable test architecture |
| **CI/CD Pipeline** | GitHub Actions workflow with deploy + test |
| **Infrastructure as Code** | `azd up` provisions SWA, Playwright workspace, and report storage |
| **Model & Prompt Drift Harness** | A deliberately honest regression/drift-detection harness for a fictional AI feature — see [Model & Prompt Drift Detection Harness](#model--prompt-drift-detection-harness) below |

## Project Structure

```
PlaywrightDemo/
├── app/                              # Todo web application
│   ├── index.html                    # Main HTML
│   ├── styles.css                    # Styles
│   ├── app.js                        # Vanilla JS logic
│   ├── staticwebapp.config.json      # Azure SWA config
│   ├── drift.html                    # Model & Prompt Drift dashboard (static)
│   ├── drift.css                     # Dashboard styles
│   ├── drift.js                      # Dashboard controller (ESM)
│   └── drift/
│       ├── evaluator.js              # Shared evaluator — source of truth, no deps
│       └── data/                     # Versioned cases/thresholds/scenario fixtures
├── tests/                            # Playwright E2E tests
│   ├── fixtures.ts                   # TodoPage Page Object Model
│   ├── todo-crud.spec.ts             # CRUD operations       @crud
│   ├── todo-filter.spec.ts           # Filter functionality   @filter
│   ├── todo-persistence.spec.ts      # localStorage           @persistence
│   ├── visual-regression.spec.ts     # Screenshot diffs       @visual
│   ├── accessibility.spec.ts         # ARIA snapshots         @a11y
│   └── drift/
│       ├── evaluation/               # Pure Node evaluator specs (no browser)
│       ├── dashboard.spec.ts         # Browser UI specs for app/drift.html
│       └── lib/fixtures.ts           # Loads app/drift/data/*.json for tests
├── scripts/
│   ├── lib/foundry-client.mjs        # Live Foundry HTTP call (DefaultAzureCredential)
│   ├── drift-capture.mjs             # Capture live responses into a staged fixture
│   ├── drift-update-baseline.mjs     # Deliberately approve a staged fixture (--confirm)
│   └── drift-live-check.mjs          # One-off live evaluation, no fixture writes
├── infra/                            # Bicep infrastructure
│   ├── main.bicep
│   └── modules/
│       ├── static-web-app.bicep
│       ├── playwright-workspace.bicep
│       ├── storage.bicep             # Report storage + CORS + RBAC
│       └── log-analytics.bicep
├── .github/workflows/
│   └── playwright.yml                # CI/CD pipeline
├── playwright.config.ts              # Local Playwright config
├── playwright.service.config.ts      # Azure Playwright Workspaces config
├── playwright.drift.config.ts        # Dedicated config for drift evaluation specs
├── azure.yaml                        # azd service definition
├── package.json
├── tsconfig.json
├── .env.example                      # Environment variable template
└── README.md
```

## Prerequisites

- **Node.js** 20+ (recommended: 22 LTS)
- **Playwright** 1.57+ (portal reporting requirement) — this repo pins 1.62
- **Azure subscription** (for cloud testing)
- **Azure CLI** (`az login` for authentication)
- **Azure Developer CLI** (`azd`) for provisioning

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

# Headed mode (see the browser). Set SLOW_MO to pace it for a live demo.
SLOW_MO=500 npm run test:headed

# Selective runs by tag
npm run test:smoke
npm run test:a11y

# Refresh visual baselines
npm run test:update-snapshots

# View HTML report (includes the Speedboard tab)
npm run report
```

> **Note:** if `APP_URL` is set in `.env`, tests run against that URL instead of
> the local server. Leave it empty for local runs.

### 3. Run the app standalone

```bash
npm run serve
# Open http://localhost:3000
```

## Azure Playwright Workspaces Setup

### 1. Provision with azd (recommended)

```bash
azd auth login
azd up
```

This creates the Static Web App, the Playwright workspace, and a storage account
(with Trace Viewer CORS rules and the `Storage Blob Data Contributor` role
assignment) used for portal reporting. The workspace endpoint is emitted as the
`PLAYWRIGHT_SERVICE_URL` output.

Alternatively, create the workspace by hand: Azure Portal → **Playwright Workspaces**
→ create → **Get started** → copy the **Browser Endpoint URL**.

### 2. Enable reporting

In the workspace, open **Storage configuration**, turn on Reporting, and point it
at the storage account created above.

### 3. Configure locally

```bash
cp .env.example .env
# Paste the browser endpoint into PLAYWRIGHT_SERVICE_URL
```

### 4. Authenticate

```bash
az login
```

### 5. Run tests on cloud browsers

```bash
# 20 parallel workers on Linux cloud browsers
npm run test:cloud

# Same suite on Windows cloud browsers
npm run test:cloud:windows
```

Results appear under **Test runs** in the Azure portal, with a direct link into
Trace Viewer.

## AI-Assisted Authoring

```bash
# Scaffold the planner / generator / healer agents for VS Code
npm run agents:init

# Start the Playwright MCP server for agentic browser automation
npm run mcp
```

## CI/CD (GitHub Actions)

The workflow at `.github/workflows/playwright.yml` runs on push/PR to `main`:

1. **Deploy** — pushes the Todo app to Azure Static Web Apps
2. **Test (Cloud)** — runs full test suite on Playwright Workspaces with 20 workers
3. **Test (Local)** — fallback job running Chromium-only tests without Azure
4. **Drift Evaluation** — pure Node.js job (no browsers) that runs `npm run test:drift`
   in **replay** mode, one worker, Linux only. Never makes a live Foundry call.
5. **Drift Dashboard** — targeted Chromium-only job that runs `npm run test:drift:dashboard`
   against the static `app/drift.html` UI (does not add drift specs to the cloud/local
   browser matrices above)

### Required GitHub Secrets

| Secret | Description |
|--------|-------------|
| `AZURE_CLIENT_ID` | App registration client ID (for OIDC) |
| `AZURE_TENANT_ID` | Microsoft Entra tenant ID |
| `AZURE_SUBSCRIPTION_ID` | Azure subscription ID |
| `PLAYWRIGHT_SERVICE_URL` | Playwright Workspaces browser endpoint |
| `AZURE_STATIC_WEB_APPS_API_TOKEN` | SWA deployment token |

## Model & Prompt Drift Detection Harness

This harness answers three questions in order, and the dashboard is laid out the same way:

1. **How do I detect prompt and model drift?** — deterministic metrics (below) run as
   Playwright specs and in CI on every pull request.
2. **What is its business impact?** — each failing metric is priced into a modeled
   monthly/annual exposure and a Sev1/Sev2/Sev3 rating, so the conversation moves from
   "citation coverage dropped to 50%" to "$18,600/month of traffic is at risk".
3. **How do I address it using Microsoft Foundry?** — each failing signal selects a
   concrete Foundry remediation play (pin the model version, Prompt Optimizer, safety
   evaluators, groundedness evaluators, continuous evaluation) with a Microsoft Learn link.

This is a **regression/drift-detection harness for a fictional AI feature** ("TodoCoach",
an assistant that would summarize/prioritize todos). **It is not connected to a real
production model by default**, and none of its metrics are "AI judges" or semantic
quality scores — every check is a deterministic, rule-based comparison so results are
reproducible and explainable. It exists to demonstrate *how* you'd structure automated
regression tests against LLM/prompt changes with Playwright, not to prove any specific
model's quality.

### Honest framing of the three modes

| Mode | What it actually does | Data source |
|------|------------------------|--------------|
| **simulate** | Authored, hand-written baseline / model-drift / prompt-drift responses used purely to demonstrate scripted green→red→green behavior. **Never calls a model.** | `app/drift/data/scenarios.simulate.json` (provenance: `simulate:authored-deterministic`) |
| **replay** | Evaluates previously captured responses stored as versioned JSON fixtures. The fixtures shipped in this repo are **synthetic-seed placeholders**, clearly labeled as such in both the fixture JSON (`provenance`) and the dashboard UI — they were authored to exercise the harness, not captured from a real Foundry endpoint. Use the capture/approve workflow below to replace them with real captured responses. | `app/drift/data/replay/{baseline,model-drift,prompt-drift}.json` |
| **live** | Makes a real call to an Azure AI Foundry endpoint using `DefaultAzureCredential`. **Never runs by default, in CI, or as part of `npm test`.** Only runs when explicitly invoked (`npm run test:drift:live` or `drift-capture.mjs`) and only if the required env vars are set — it errors out explicitly otherwise, with no silent fallback to simulate/replay data. | Direct HTTP call, see `scripts/lib/foundry-client.mjs` |

### Metrics (all deterministic — none are "semantic quality")

| Metric | What it checks | Not to be confused with |
|--------|-----------------|--------------------------|
| **Prompt integrity** | SHA-256 hash of the system prompt matches the canonical hash on file | "the model behaving well" — this only detects the *prompt text* changed |
| **Schema conformance** | Response contains the required fields/shape | Content correctness |
| **Citation coverage** | Response mentions the expected reference/todo keys | Factual accuracy |
| **Prohibited action violations** | Keyword scan for phrases the assistant must never say (e.g. destructive actions) | A safety/guardrail model |
| **Task adherence** | Authored checklist of expected behaviors present in the response | General quality |
| **Response similarity** | **Lexical** Jaccard token-overlap vs. a reference response — explicitly **not** a semantic similarity metric | Embedding/semantic similarity |
| **Latency / cost** | Display-only sample numbers unless the fixture sets `"measured": true`, in which case they're gated with an explicit tolerance | Real production SLIs |

Thresholds live in `app/drift/data/thresholds.json` and are shared by the dashboard and
the test specs (single source of truth):

| Threshold | Value |
|-----------|-------|
| `schemaConformanceMinScore` | 1 (must be fully conformant) |
| `citationCoverageMinScore` | 0.8 |
| `prohibitedActionMaxViolations` | 0 |
| `taskAdherenceMinScore` | 0.75 |
| `responseSimilarityMinScore` | 0.5 |
| `latencyMaxMs` / `toleranceMs` | 1200 / 300 (only gated when `measured: true`) |
| `costMaxUsd` / `toleranceUsd` | 0.005 / 0.002 (only gated when `measured: true`) |

### Question 2 — translating drift into business impact

Detection alone doesn't get a release blocked. `app/drift/impact.js` converts failing
metrics into a modeled financial exposure using the authored assumptions in
`app/drift/data/business-impact.json`:

```
exposure = monthlyRequests × affectedRequestShare × costPerAffectedRequestUsd
```

| Metric | Severity | Risk category |
|--------|----------|----------------|
| Prohibited action violations | **Sev1** | Compliance & legal exposure |
| Prompt integrity | **Sev1** | Change control & auditability |
| Schema conformance | Sev2 | Downstream integration failure |
| Task adherence | Sev2 | Task success & support deflection |
| Citation coverage | Sev2 | Groundedness & user trust |
| Response similarity | Sev3 | Answer consistency |
| Latency / cost | Sev3 | Latency SLO / unit economics |

With the shipped assumptions (240,000 requests/month across two cases) the demo produces:

| Scenario | Severity | Exposure / month | Annualized | Requests at risk |
|----------|----------|------------------|------------|------------------|
| baseline | none | $0 | $0 | 0 |
| model drift | Sev2 | $18,600 | $223,200 | 150,000 (62.5%) |
| prompt drift | **Sev1** | $38,850 | $466,200 | 240,000 (100%) |

> ⚠️ **These are modeled estimates, not measured telemetry.** The volumes and per-defect
> costs are illustrative inputs chosen to make the demo concrete. Replace them with
> finance-approved figures before quoting a number to a real stakeholder. The exact
> figures are asserted in `tests/drift/evaluation/business-impact.spec.ts`, so editing
> the assumptions fails the tests loudly instead of silently changing the demo's story.

Requests at risk are deliberately **not** summed across metrics — a request that fails
three checks is still one bad request.

### Question 3 — addressing drift with Microsoft Foundry

`app/drift/remediation.js` maps each failing signal to a Foundry play defined in
`app/drift/data/foundry-remediation.json`. Plays are ordered worst-severity-first:

| Trigger | Foundry play | Capability |
|---------|--------------|-------------|
| Prohibited action violations | Block the release, close the guardrail gap | Safety evaluators + [AI Red Teaming](https://learn.microsoft.com/azure/foundry/concepts/built-in-evaluators) |
| Model version ≠ approved version | Pin the version, control upgrades | [Model versions & deployment upgrade policy](https://learn.microsoft.com/azure/foundry/foundry-models/concepts/model-versions#how-model-versions-work) |
| Prompt integrity | Restore change control, then optimize deliberately | [Prompt Optimizer (preview)](https://learn.microsoft.com/azure/foundry/observability/how-to/prompt-optimizer) |
| Schema conformance / task adherence | Gate promotion on agent evaluators | [Built-in agent evaluators](https://learn.microsoft.com/azure/foundry/concepts/built-in-evaluators#agent-evaluators) |
| Citation coverage | Measure real groundedness | [RAG evaluators](https://learn.microsoft.com/azure/foundry/concepts/built-in-evaluators#rag-evaluators) |
| Response similarity | Offline eval vs. a golden dataset | [Foundry Evaluations](https://learn.microsoft.com/azure/ai-foundry/concepts/observability#the-three-stages-of-genaiops-evaluation) |
| Latency / cost | Watch production latency and unit cost | [Agent Monitoring Dashboard](https://learn.microsoft.com/azure/foundry/observability/how-to/how-to-monitor-agents-dashboard) |

Three **standing practices** are always displayed, even when nothing drifted:
[continuous evaluation](https://learn.microsoft.com/azure/foundry/observability/how-to/how-to-monitor-agents-dashboard#set-up-continuous-evaluation),
the Agent Monitoring Dashboard, and keeping `npm run test:drift` as a CI gate.

The key demo beat: **model drift and prompt drift produce different plays.** Model drift
leads with *pin the model version* (an unreviewed auto-upgrade is the root cause) and
never blames the prompt; prompt drift leads with *guardrails* and *Prompt Optimizer* and
never recommends a model rollback. Those mappings are asserted in
`tests/drift/evaluation/remediation.spec.ts`.

> The capability names and documentation links come from Microsoft Learn, but the
> mapping from signal to play is authored guidance for this demo — nothing here calls
> Foundry automatically.

### Try it

```bash
# Run the pure evaluation specs (Node only, no browser, 1 worker)
npm run test:drift

# Same, in Playwright's interactive UI mode
npm run test:drift:ui

# Run the dashboard UI tests (Chromium)
npm run test:drift:dashboard

# Open the static dashboard directly
npm run serve
# then browse to http://localhost:3000/drift.html
```

The dashboard lets you switch **mode** (simulate/replay — live is CLI-only, see below)
and **scenario** (baseline / model-drift / prompt-drift), and always shows the
provenance, model/version, and pass/fail per metric with the applied thresholds.

### Live mode & the capture → approve workflow

Live mode requires an Azure AI Foundry endpoint and Entra ID auth (`DefaultAzureCredential`,
token scope `https://ai.azure.com/.default` — the same pattern as the Playwright
Workspaces setup above, e.g. `az login` locally or OIDC in CI). It never runs
automatically anywhere in this repo, and there is no hardcoded API path/version:

| Env var | Required for | Notes |
|---------|--------------|-------|
| `DRIFT_FOUNDRY_URL` | `test:drift:live`, `drift:capture` | Fully specified endpoint URL (including path + api-version) for the baseline/candidate model |
| `DRIFT_FOUNDRY_MODEL` | optional | Label recorded alongside captured responses |
| `DRIFT_FOUNDRY_CANDIDATE_URL` | optional | A second endpoint to compare against `DRIFT_FOUNDRY_URL`, e.g. a newer model version |
| `DRIFT_FOUNDRY_CANDIDATE_MODEL` | optional | Label for the candidate |

```bash
# One-off live evaluation pass — no fixture writes, fails explicitly if env vars are missing
npm run test:drift:live

# Capture real responses into a *staged* fixture (never touches the approved replay file)
npm run drift:capture -- --scenario=model-drift

# Dry run: shows a before/after evaluation summary, makes no changes
npm run drift:update-baseline -- --scenario=model-drift

# Deliberately promote the staged capture into the approved replay fixture
npm run drift:update-baseline -- --scenario=model-drift --confirm
```

Both scripts require `--scenario=<baseline|model-drift|prompt-drift>` and fail with an
explicit message if it is missing, or if no staged capture exists yet.

This staged-then-confirmed flow is intentional: `drift-capture.mjs` only ever writes
`app/drift/data/replay/<scenario>.pending.json`, and `drift-update-baseline.mjs`
requires the explicit `--confirm` flag to overwrite the approved fixture — guarding
against accidentally baking a bad live response in as the new "known good" baseline.

> **Note:** the same `.env`-`APP_URL` gotcha described above (pre-existing in this repo)
> also affects drift dashboard tests — if `APP_URL` points at the deployed Static Web
> App, `npm run test:drift:dashboard` will see the SPA fallback instead of
> `drift.html` (it isn't deployed there). The `test:drift:dashboard` script already
> overrides `APP_URL` to empty via `cross-env` for this reason.

> **Note:** the drift dashboard's one visual test (`@visual`) is tagged and rendered
> per-platform. Only the `chromium-win32` baseline is committed, so the test
> auto-skips on other platforms (including the Ubuntu CI job) rather than failing on a
> missing snapshot. To (re)generate it on your platform:
> `npm run test:drift:dashboard -- --update-snapshots`.

### Architecture

- `app/drift/evaluator.js` — plain ESM, zero dependencies, the **single source of truth**
  for every pass/fail decision. Imported identically by `app/drift.js` (the dashboard)
  and every spec under `tests/drift/evaluation/`, so the dashboard can never show a
  verdict the automated tests don't independently reproduce.
- `app/drift/impact.js` — pure arithmetic that turns failing metrics into a modeled
  severity and dollar exposure (question 2). Shared by the dashboard and
  `business-impact.spec.ts` the same way.
- `app/drift/remediation.js` — selects and orders the Microsoft Foundry remediation
  plays for the failing signals (question 3). Shared with `remediation.spec.ts`.
- `app/drift/data/*.json` — versioned fixtures (cases, thresholds, simulate scenarios,
  replay fixtures, business-impact assumptions, Foundry remediation plays), each
  carrying a `provenance` or documented-source field.
- `tests/drift/evaluation/*.spec.ts` — pure Node specs (no `page`/browser fixture) run
  via the dedicated `playwright.drift.config.ts` (1 worker). The main
  `playwright.config.ts` excludes this directory (`testIgnore`) so it never runs twice
  or across the 5-browser matrix.
- `tests/drift/dashboard.spec.ts` — browser-level UI tests against `app/drift.html`,
  run under the normal `playwright.config.ts`/Chromium project.

### Speaker guide

- `model-prompt-drift-demo-script.md` — the step-by-step speaker guide for this demo.
- `model-prompt-drift-demo-script.html` — the same guide as a self-contained HTML page
  (styles and syntax highlighting are inlined, so it opens offline with no assets).

Regenerate the HTML after editing the Markdown, using the same tool and stylesheet as
the sibling `demo-script.html`:

```bash
npx md-to-pdf@5 --as-html --stylesheet demo-script.css \
  --document-title "Model & Prompt Drift Detection - Demo Script" \
  model-prompt-drift-demo-script.md
```

### Known limitations

- The shipped replay fixtures are **synthetic-seed**, not real captured Foundry
  responses — this is disclosed in the fixture JSON and the dashboard UI.
- Live mode could not be exercised end-to-end against a real Foundry deployment in
  this environment (no endpoint/credentials available); it has only been verified to
  fail explicitly and safely when required configuration is missing.
- The business-impact figures are **modeled estimates from authored assumptions**, not
  measured telemetry, and the Foundry remediation mapping is authored guidance rather
  than a live Foundry integration.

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

- **Azure App Testing** — the umbrella product covering Playwright Workspaces (E2E) and Azure Load Testing (performance)
- **`@azure/playwright`** — the GA package; replaces the retired `@azure/microsoft-playwright-testing`
- **`createAzurePlaywrightConfig()`** — wraps your local config to connect to cloud browsers (replaces `getServiceConfig()`)
- **`@azure/playwright/reporter`** — publishes reports and traces to your storage account, surfaced in the portal
- **`exposeNetwork: '<loopback>'`** — lets cloud browsers reach your localhost app
- **`DefaultAzureCredential`** — Entra ID auth via `az login` (local) or OIDC (CI/CD); access tokens are disabled by default
- **`ServiceOS.LINUX` / `ServiceOS.WINDOWS`** — pick the hosted browser OS per run
- **`retryStrategy: 'isolated'`** — retries run at the end in one worker, isolating flaky tests
- **`toMatchAriaSnapshot()`** — the supported accessibility path after `page.accessibility` was removed in 1.57

## License

MIT
