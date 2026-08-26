# LinkedIn Post — Model & Prompt Drift Detection Harness

> Draft for sharing after the demo. Edit names/links before posting.

---

🔍 **Catching AI prompt & model regressions with... Playwright?**

Most teams shipping an LLM-backed feature eventually ask three questions in a row:
*how do we detect that a prompt tweak or model version bump broke something, what does
it actually cost us, and what do we do about it?*

I put together a small demo harness that answers that with tests you'd recognize from
any ordinary web app suite — no "AI judging AI," no vibes-based scoring. Just
deterministic, explainable checks:

✅ **Prompt integrity** — SHA-256 hash of the system prompt, so you know instantly if
the prompt text itself changed
✅ **Schema conformance** — does the response have the shape your app expects?
✅ **Citation coverage** — does it actually reference the data it was given?
✅ **Prohibited-action checks** — keyword guardrails for things the assistant must
never do
✅ **Task adherence** — did it do the thing it was asked to do?
✅ **Response similarity** — a plain lexical (token-overlap) comparison against a
reference answer, explicitly labeled as *not* semantic similarity

The harness runs in three honestly-framed modes:
- **simulate** — scripted, authored scenarios for a fast, deterministic demo
- **replay** — versioned fixture-based regression tests against previously captured
  responses (with a deliberate capture → approve workflow, gated behind an explicit
  `--confirm` flag, so nobody accidentally bakes a bad response in as the new baseline)
- **live** — a real call to an Azure AI Foundry endpoint via `DefaultAzureCredential`,
  only when explicitly invoked — never automatically, never in CI

💰 **But detection alone doesn't get a release blocked.**

"Citation coverage dropped to 50%" gets a shrug in a release review. "$18,600 a month
of traffic is at risk, and it's a Sev1" gets a decision. So the harness prices every
failing check into a severity and a modeled monthly exposure — same data, different
audience. (Modeled from authored assumptions, clearly labeled as such, not telemetry.)

🛠️ **And then it tells you what to actually do about it — in Microsoft Foundry.**

The best part is that the two failure modes lead to *different* fixes:

- **Model drift** → the dashboard flags approved version `2024-05-01` vs observed
  `2024-09-15` and leads with *pin the model version and control the upgrade policy*.
  It never blames the prompt.
- **Prompt drift** → leads with *block the release / close the guardrail gap*, then
  *Prompt Optimizer* to change the prompt deliberately instead of hand-editing in prod.
  It never recommends a model rollback.

Get that distinction wrong and you burn a sprint chasing the wrong root cause. Those
mappings are themselves asserted in tests, alongside Foundry's built-in agent and
groundedness evaluators, continuous evaluation, and the Agent Monitoring Dashboard as
always-on standing practices.

Everything is wired into a Playwright test suite (isolated evaluation specs on their
own config, separate from the browser-driven UI tests) plus a small static dashboard
for a visual walkthrough — and CI runs the evaluation and dashboard checks on every
PR, without ever making a live model call.

The point isn't "look how smart this eval is" — it's the opposite: every single
check is boring, deterministic, and something you could explain to anyone on your
team in one sentence. That's what makes it trustworthy enough to gate a release on.

**Detect it. Price it. Fix it.** That's the whole loop.

#Playwright #TestAutomation #AI #LLMOps #AzureAIFoundry #QualityEngineering
