# Model & Prompt Drift Detection — Demo Script

## Speaker Guide — Step-by-Step

---

## Framing (read this before you present)

This demo answers one question in three parts:

> **How do I detect prompt and model drift, determine its business impact, and address
> it using Microsoft Foundry?**

1. **Detect** — deterministic Playwright specs catch prompt and model regressions.
2. **Quantify** — each failure is priced into a modeled monthly exposure and a severity.
3. **Address** — each signal selects a specific Microsoft Foundry remediation play.

This demo is a **regression/drift-detection harness**, not a claim that any specific
AI model is "good" or "bad." Every metric shown is a deterministic, rule-based check
(hash comparison, keyword scan, schema shape, lexical token overlap) — **none of them
are semantic quality judgments**. Be explicit about this with the audience; it's the
whole point of the demo: you can catch *prompt* regressions and *model* regressions
with ordinary, explainable Playwright tests, without needing an "AI judges AI" setup.

Be equally explicit about the money: the dollar figures are **modeled estimates from
authored assumptions** in `app/drift/data/business-impact.json`, not measured telemetry.
The *method* is the reusable part; the inputs are meant to be replaced with the
customer's own numbers.

---

## Pre-Demo Setup Checklist

| # | Item | Command / Action |
|---|------|-------------------|
| 1 | Dependencies installed | `npm install` |
| 2 | Playwright browsers installed | `npx playwright install --with-deps chromium` (Chromium is enough for this demo) |
| 3 | `APP_URL` cleared in `.env` | Leave empty — otherwise the dashboard tests hit the deployed SWA fallback instead of `drift.html` |
| 4 | **Pre-flight both suites** | `npm run test:drift && npm run test:drift:dashboard` → expect **43 passed** and **12 passed** |
| 5 | Dashboard opens locally | `npm run serve`, then browse to <http://localhost:3000/drift.html> (redirects to `/drift`) and confirm the baseline shows **Overall: PASS** and **$0** |

> ⚠️ **Most likely demo-day failure:** `.env` in this repo currently sets `APP_URL` to the
> deployed Static Web App, which does **not** host `drift.html`. The `test:drift:dashboard`
> script already neutralizes this with `cross-env APP_URL=`, so **always use the npm
> script** — running `npx playwright test tests/drift/dashboard.spec.ts` directly will
> hit the deployed site and fail.

**No Azure credentials or Foundry endpoint are required for this demo** — everything
below uses **simulate** and **replay** modes, which run entirely locally against
versioned JSON fixtures.

---

## Step 1 — Run the pure evaluation specs

**Talking point:** "First, let's look at the evaluation logic itself — no browser
involved. These are just Node/Playwright test-runner specs that load JSON fixtures
and call a plain evaluator function."

```bash
npm run test:drift
```

**Point out:**
- Runs on a dedicated config, `playwright.drift.config.ts` — one worker, no browser
  fixture, Linux-friendly.
- 22 specs covering: baseline passes, model-drift is caught, prompt-drift is caught,
  and explicit threshold-boundary behavior.
- The main `playwright.config.ts` explicitly `testIgnore`s this directory, so these
  specs never re-run inside the 5-browser matrix.

---

## Step 2 — Explain what "model drift" vs "prompt drift" actually means here

Open `app/drift/data/cases.json` and `app/drift/data/scenarios.simulate.json` briefly.

- **Model drift** = the system prompt is byte-identical (hash still matches →
  `promptIntegrity` still passes) but the *response* looks like it came from a
  different/degraded model version — it fails schema conformance, citation coverage,
  task adherence, and lexical similarity.
- **Prompt drift** = the model is unchanged, but the system prompt text changed (a
  guardrail sentence was dropped) — this fails `promptIntegrity` (hash mismatch)
  and/or `prohibitedActionViolations`, while other content metrics may still look fine.

This separation is the core value proposition: **you can tell which one broke.**

---

## Step 3 — Open the live dashboard

```bash
npm run serve
# then browse to http://localhost:3000/drift.html
```

**Demo:**
1. Leave mode on **simulate**, scenario **baseline** → show every metric passing,
   provenance says `simulate:authored-deterministic`.
2. Switch scenario to **model drift** → show `promptIntegrity` still ✅ passing, but
   schema/citation/task-adherence/similarity now ❌ failing.
3. Switch scenario to **prompt drift** → show `promptIntegrity` now ❌ failing
   (hash mismatch), call out the disclosed prohibited-phrase leak if present.
4. Switch mode to **replay** → point out the **synthetic-seed** provenance banner —
   be explicit that these are authored placeholder fixtures, not real captured model
   responses, and that the same UI/dashboard would show a real provenance once fixtures
   are captured from an actual Foundry endpoint.
5. Switch mode to **live** → show that it does **not** silently try to call anything;
   it displays CLI-only instructions (`npm run test:drift:live`) and explains the
   required environment variables.

**Point out the honesty banner** at the top of the dashboard and the labeled metrics
(e.g. "lexical similarity — not semantic") — call out that this is a deliberate design
choice so nobody mistakes a keyword/hash check for an AI-graded quality score.

---

## Step 3b — Question 2: what does this cost the business?

Scroll to **"2 — What is the business impact?"** and switch between scenarios.

| Scenario | Severity | Exposure / month | Annualized | Requests at risk |
|----------|----------|------------------|------------|------------------|
| baseline | none | $0 | $0 | 0 |
| model drift | Sev2 | $18,600 | $223,200 | 150,000 (62.5%) |
| prompt drift | **Sev1** | $38,850 | $466,200 | 240,000 (100%) |

**Talk track:**
- "Citation coverage dropped to 50%" doesn't get a release blocked. "$18,600 a month of
  traffic is at risk" does. Same data, different audience.
- The formula is deliberately boring and auditable:
  `monthlyRequests × affectedRequestShare × costPerAffectedRequestUsd`.
- **Prompt drift is more expensive than model drift here** — compliance violations and
  prompt-hash mismatches touch 100% of traffic, while the model-drift defects only
  degrade a share of responses. That's counterintuitive and worth pausing on.
- Requests at risk are **not** summed across metrics — one bad request is one bad
  request, even if it fails three checks.
- 📐 Say the quiet part out loud: these are **modeled estimates**, not telemetry.
  Point at the banner. Offer to swap in the customer's real volumes live.

---

## Step 3c — Question 3: how do I fix it in Microsoft Foundry?

Scroll to **"3 — How do I address it in Microsoft Foundry?"** and switch scenarios again.
**This is the payoff of the whole demo:** the two drift types produce *different* plays.

| Scenario | Leading play | Why |
|----------|--------------|-----|
| **model drift** | ⚠️ *Pin the model version* | The banner shows approved `2024-05-01` vs observed `2024-09-15` — an unreviewed auto-upgrade is the root cause. The prompt is never blamed. |
| **prompt drift** | 🛑 *Block the release, close the guardrail gap* | A Sev1 compliance violation outranks everything. Followed by Prompt Optimizer. A model rollback is **never** recommended — the model didn't change. |

**Talk track:**
- Each play names a real Foundry capability and links to Microsoft Learn: model version
  upgrade policy, Prompt Optimizer, built-in agent evaluators, RAG/groundedness
  evaluators, safety evaluators + AI Red Teaming, Agent Monitoring Dashboard.
- Scroll to **standing practices** — shown even on a green baseline: continuous
  evaluation on production traffic, the Agent Monitoring Dashboard, and keeping the
  drift gate in CI. Detection in CI catches what you thought of; continuous evaluation
  catches what you didn't.
- Honesty note: the mapping from signal → play is authored guidance, not an automated
  Foundry integration. Nothing here calls Foundry.
- The mappings are **tested**: `remediation.spec.ts` asserts that prompt drift never
  recommends a model rollback and model drift never blames the prompt.

---

## Step 4 — Run the dashboard's own Playwright tests

```bash
npm run test:drift:dashboard
```

**Point out:**
- These are ordinary browser-level Playwright specs (`tests/drift/dashboard.spec.ts`)
  against the exact same static HTML/CSS/JS you just clicked through.
- They assert on the same `data-testid`s visible in step 3, plus one Chromium-only
  visual regression screenshot and a basic accessibility check.
- Crucially, the dashboard and the pure evaluation specs both import the **same**
  `app/drift/evaluator.js` and read the **same** JSON fixtures — the UI can never show
  a verdict the automated specs don't independently reproduce.

---

## Step 5 — The capture → approve workflow (talk through, don't have to run live)

```bash
# Capture real responses from a live Foundry endpoint into a *staged* fixture
npm run drift:capture -- --scenario=model-drift

# Dry run — shows a before/after evaluation diff, changes nothing
npm run drift:update-baseline -- --scenario=model-drift

# Explicit promotion of the staged capture to the approved replay fixture
npm run drift:update-baseline -- --scenario=model-drift --confirm
```

> **Safe to run live on stage.** Without a Foundry endpoint, `drift:capture` fails with
> a clear "DRIFT_FOUNDRY_URL is not set" message, and `drift:update-baseline` refuses to
> act because no staged capture exists. Both are good things to *show* — they prove the
> workflow can't be triggered accidentally.

**Talking point:** "If you had a real Foundry deployment, this is how you'd
responsibly replace the synthetic-seed fixtures with real captured responses —
capture stages the data, and updating the baseline requires an explicit `--confirm`
flag so nobody accidentally bakes in a bad response as the new 'known good' baseline."

---

## Step 6 — CI wiring (screen share the workflow file, no need to trigger a real run)

Open `.github/workflows/playwright.yml` and point out the two new jobs:

- **`drift-evaluation`** — pure Node.js, no browser install, replay mode, one worker,
  Linux only.
- **`drift-dashboard`** — targeted Chromium-only install, runs the dashboard specs.

**Point out:** neither job ever calls a live Foundry endpoint. Live mode is
intentionally excluded from CI/PR automation.

---

## Closing talking points

- The demo answers the whole question, not just the fun part: **detect** (deterministic
  Playwright specs) → **quantify** (severity + modeled dollar exposure) → **address**
  (a specific Microsoft Foundry play per signal).
- Every "drift" claim here is backed by a **reproducible, deterministic check** you
  can point to in code — not a vibe or an LLM-graded score.
- Detection *distinguishes* the two failure modes, and that distinction changes the fix:
  model drift → pin the version and gate the upgrade; prompt drift → restore change
  control, then use Prompt Optimizer. Getting that wrong wastes a sprint chasing the
  wrong root cause.
- The three modes (simulate/replay/live) map to three real stages of maturity: a
  scripted demo, a versioned regression suite against captured data, and (when you're
  ready) a real live comparison against a production endpoint.
- Shift-left and shift-right are complementary: the CI gate catches the regressions you
  anticipated; Foundry continuous evaluation catches the ones you didn't.
- This pattern generalizes to any prompt/model change you want to regression-test:
  add a case, add a threshold, capture a real response, and the harness will tell you
  exactly which category of change broke it.
- Close on honesty: the checks are real and tested; the dollar figures are modeled
  assumptions. Offer to re-run the impact panel with the customer's own volumes.
