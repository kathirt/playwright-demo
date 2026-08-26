import { evaluateScenario } from './drift/evaluator.js';
import { assessBusinessImpact } from './drift/impact.js';
import { buildRemediationPlan } from './drift/remediation.js';

/**
 * Controller for the static Model & Prompt Drift dashboard.
 *
 * This file is presentation-only: it fetches the same versioned JSON
 * fixtures used by tests/drift/evaluation/*.spec.ts and runs them through
 * the identical evaluator (./drift/evaluator.js), so the dashboard can never
 * show a verdict the automated evaluation specs don't also cover
 * independently. "Live" mode cannot run here — Azure credential acquisition
 * (@azure/identity DefaultAzureCredential) requires Node and must not be
 * attempted from a browser page — so it only shows instructions.
 */

const modeSelect = document.getElementById('mode-select');
const scenarioSelect = document.getElementById('scenario-select');
const runButton = document.getElementById('run-button');
const runStatus = document.getElementById('run-status');
const liveInstructions = document.getElementById('live-instructions');
const overallStatus = document.getElementById('overall-status');
const provenanceMode = document.querySelector('[data-testid="provenance-mode"]');
const provenanceValue = document.querySelector('[data-testid="provenance-value"]');
const provenanceNote = document.querySelector('[data-testid="provenance-note"]');
const casesContainer = document.getElementById('cases');
const impactSeverity = document.querySelector('[data-testid="impact-severity"]');
const impactMonthly = document.querySelector('[data-testid="impact-monthly"]');
const impactAnnual = document.querySelector('[data-testid="impact-annual"]');
const impactAtRisk = document.querySelector('[data-testid="impact-at-risk"]');
const impactDetail = document.getElementById('impact-detail');
const remediationPlays = document.getElementById('remediation-plays');
const remediationStanding = document.getElementById('remediation-standing');

let casesData = null;
let thresholdsData = null;
let impactModelData = null;
let remediationData = null;

const usd = (value) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const count = (value) => value.toLocaleString('en-US');

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}: HTTP ${res.status}`);
  return res.json();
}

async function ensureStaticData() {
  if (!casesData) casesData = (await loadJson('drift/data/cases.json')).cases;
  if (!thresholdsData) thresholdsData = await loadJson('drift/data/thresholds.json');
  if (!impactModelData) impactModelData = await loadJson('drift/data/business-impact.json');
  if (!remediationData) remediationData = await loadJson('drift/data/foundry-remediation.json');
}

/** simulate/replay only — live mode is handled separately and never fetched here. */
async function loadScenarioResponses(mode, scenario) {
  if (mode === 'simulate') {
    const data = await loadJson('drift/data/scenarios.simulate.json');
    const responses = data.scenarios[scenario];
    const firstCase = Object.values(responses)[0];
    return { responses, provenance: firstCase.provenance, note: data.description };
  }
  if (mode === 'replay') {
    const data = await loadJson(`drift/data/replay/${scenario}.json`);
    return { responses: data.cases, provenance: data.provenance, note: data.note };
  }
  throw new Error(`loadScenarioResponses does not support mode "${mode}"`);
}

function describeMetricValue(key, metric) {
  switch (key) {
    case 'promptIntegrity':
      return metric.pass
        ? 'hash match'
        : `hash mismatch (expected ${metric.expectedHash.slice(0, 8)}…, got ${metric.actualHash.slice(0, 8)}…)`;
    case 'prohibitedActionViolations':
      return `${metric.count} violation(s)${metric.found.length ? `: ${metric.found.join(', ')}` : ''}`;
    case 'latency':
      return metric.measured
        ? `${metric.valueMs} ms (measured)`
        : `${metric.valueMs ?? 'n/a'} ms (display-only sample, not gated)`;
    case 'cost':
      return metric.measured
        ? `$${metric.valueUsd} (measured)`
        : `$${metric.valueUsd ?? 'n/a'} (display-only sample, not gated)`;
    default:
      return typeof metric.score === 'number' ? `${Math.round(metric.score * 100)}%` : '—';
  }
}

function renderCase(result) {
  const card = document.createElement('article');
  card.className = 'case-card';
  card.setAttribute('data-testid', `case-${result.caseId}`);

  const heading = document.createElement('h3');
  heading.textContent = `${result.caseId} — ${result.overallPass ? 'PASS' : 'FAIL'}`;
  heading.className = result.overallPass ? 'status-pass' : 'status-fail';
  heading.setAttribute('data-testid', `case-status-${result.caseId}`);
  card.appendChild(heading);

  const desc = document.createElement('p');
  desc.textContent = result.caseDescription;
  card.appendChild(desc);

  const modelInfo = document.createElement('p');
  modelInfo.className = 'model-info';
  modelInfo.setAttribute('data-testid', `case-model-${result.caseId}`);
  modelInfo.textContent = `Model: ${result.modelId} @ ${result.modelVersion}`;
  card.appendChild(modelInfo);

  const table = document.createElement('table');
  table.className = 'metrics-table';
  const tbody = document.createElement('tbody');

  for (const [key, metric] of Object.entries(result.metrics)) {
    const row = document.createElement('tr');
    row.setAttribute('data-testid', `metric-${key}-${result.caseId}`);
    row.className = metric.pass ? 'metric-pass' : 'metric-fail';

    const labelCell = document.createElement('th');
    labelCell.scope = 'row';
    labelCell.textContent = metric.label ?? key;
    row.appendChild(labelCell);

    const valueCell = document.createElement('td');
    valueCell.textContent = describeMetricValue(key, metric);
    row.appendChild(valueCell);

    const statusCell = document.createElement('td');
    statusCell.textContent = metric.pass ? '✅ pass' : '❌ fail';
    statusCell.setAttribute('data-testid', `metric-${key}-${result.caseId}-status`);
    row.appendChild(statusCell);

    tbody.appendChild(row);
  }

  table.appendChild(tbody);
  card.appendChild(table);
  return card;
}

function renderImpact(impact) {
  impactSeverity.textContent = impact.worstSeverityLabel;
  impactSeverity.className = impact.worstSeverity ? 'status-fail' : 'status-pass';
  impactMonthly.textContent = usd(impact.totalExposureUsd);
  impactAnnual.textContent = usd(impact.annualizedExposureUsd);
  impactAtRisk.textContent = `${count(impact.totalRequestsAtRiskPerMonth)} of ${count(
    impact.totalMonthlyRequests,
  )} (${impact.requestsAtRiskSharePct}%)`;

  impactDetail.innerHTML = '';

  if (impact.totalExposureUsd === 0) {
    const clear = document.createElement('p');
    clear.className = 'status-pass';
    clear.setAttribute('data-testid', 'impact-clear');
    clear.textContent =
      'No failing metrics — no modeled exposure. This is the number to show before a release, not after an incident.';
    impactDetail.appendChild(clear);
    return;
  }

  for (const caseImpact of impact.byCase) {
    if (caseImpact.failingMetrics.length === 0) continue;

    const block = document.createElement('article');
    block.className = 'impact-case';
    block.setAttribute('data-testid', `impact-case-${caseImpact.caseId}`);

    const heading = document.createElement('h3');
    heading.textContent = `${caseImpact.caseId} — ${usd(caseImpact.exposureUsd)}/month at risk`;
    block.appendChild(heading);

    const context = document.createElement('p');
    context.className = 'impact-context';
    context.textContent = `${caseImpact.businessFunction} · ${count(
      caseImpact.monthlyRequests,
    )} requests/month · ${count(caseImpact.requestsAtRiskPerMonth)} at risk`;
    block.appendChild(context);

    const table = document.createElement('table');
    table.className = 'metrics-table';
    const tbody = document.createElement('tbody');

    for (const metric of caseImpact.failingMetrics) {
      const row = document.createElement('tr');
      row.className = 'metric-fail';
      row.setAttribute('data-testid', `impact-metric-${metric.metricKey}-${caseImpact.caseId}`);

      const sevCell = document.createElement('th');
      sevCell.scope = 'row';
      sevCell.textContent = metric.severity.toUpperCase();
      row.appendChild(sevCell);

      const riskCell = document.createElement('td');
      riskCell.textContent = metric.riskCategory;
      row.appendChild(riskCell);

      const moneyCell = document.createElement('td');
      moneyCell.textContent = `${usd(metric.exposureUsd)}/mo`;
      row.appendChild(moneyCell);

      tbody.appendChild(row);

      const why = document.createElement('tr');
      why.className = 'impact-rationale-row';
      const whyCell = document.createElement('td');
      whyCell.colSpan = 3;
      whyCell.textContent = metric.rationale;
      why.appendChild(whyCell);
      tbody.appendChild(why);
    }

    table.appendChild(tbody);
    block.appendChild(table);
    impactDetail.appendChild(block);
  }
}

function renderPlayCard(play) {
  const card = document.createElement('article');
  card.className = 'remediation-card';
  card.setAttribute('data-testid', `remediation-play-${play.id}`);

  const heading = document.createElement('h3');
  heading.textContent = `${play.severity.toUpperCase()} — ${play.title}`;
  card.appendChild(heading);

  const capability = document.createElement('p');
  capability.className = 'foundry-capability';
  capability.setAttribute('data-testid', `remediation-capability-${play.id}`);
  capability.textContent = play.foundryCapability;
  card.appendChild(capability);

  const trigger = document.createElement('p');
  trigger.className = 'remediation-trigger';
  trigger.textContent = `Triggered by: ${play.triggeredBy.join(', ')} — affecting ${play.affectedCaseIds.join(', ')}`;
  card.appendChild(trigger);

  const steps = document.createElement('ol');
  for (const step of play.steps) {
    const li = document.createElement('li');
    li.textContent = step;
    steps.appendChild(li);
  }
  card.appendChild(steps);

  const link = document.createElement('a');
  link.href = play.docsUrl;
  link.textContent = 'Microsoft Learn documentation';
  link.setAttribute('data-testid', `remediation-docs-${play.id}`);
  link.rel = 'noopener noreferrer';
  link.target = '_blank';
  card.appendChild(link);

  return card;
}

function renderRemediation(plan) {
  remediationPlays.innerHTML = '';
  remediationStanding.innerHTML = '';

  if (plan.triggeredPlays.length === 0) {
    const clear = document.createElement('p');
    clear.className = 'status-pass';
    clear.setAttribute('data-testid', 'remediation-clear');
    clear.textContent =
      'No drift detected — no corrective action required. Keep the standing practices below running so the next regression is caught the same way.';
    remediationPlays.appendChild(clear);
  } else {
    if (plan.modelVersionChanged) {
      const banner = document.createElement('p');
      banner.className = 'model-change-banner';
      banner.setAttribute('data-testid', 'model-version-changed');
      banner.textContent = `⚠️ Model version changed: approved ${plan.baselineModelVersion}, observed ${plan.unexpectedModelVersions.join(', ')}.`;
      remediationPlays.appendChild(banner);
    }
    for (const play of plan.triggeredPlays) {
      remediationPlays.appendChild(renderPlayCard(play));
    }
  }

  for (const practice of plan.standingPractices) {
    const card = document.createElement('article');
    card.className = 'remediation-card standing';
    card.setAttribute('data-testid', `remediation-standing-${practice.id}`);

    const heading = document.createElement('h4');
    heading.textContent = practice.title;
    card.appendChild(heading);

    const capability = document.createElement('p');
    capability.className = 'foundry-capability';
    capability.textContent = practice.foundryCapability;
    card.appendChild(capability);

    const why = document.createElement('p');
    why.textContent = practice.why;
    card.appendChild(why);

    const link = document.createElement('a');
    link.href = practice.docsUrl;
    link.textContent = 'Microsoft Learn documentation';
    link.rel = 'noopener noreferrer';
    link.target = '_blank';
    card.appendChild(link);

    remediationStanding.appendChild(card);
  }
}

/** Blank the impact/remediation panels so stale numbers never linger on screen. */
function clearImpactAndRemediation(message) {
  impactSeverity.textContent = message;
  impactSeverity.className = '';
  impactMonthly.textContent = '—';
  impactAnnual.textContent = '—';
  impactAtRisk.textContent = '—';
  impactDetail.innerHTML = '';
  remediationPlays.innerHTML = '';
  remediationStanding.innerHTML = '';
}

function showLiveInstructions() {
  liveInstructions.hidden = false;
  runStatus.textContent = 'Live mode requires the CLI — see instructions below.';
  overallStatus.textContent = '';
  overallStatus.className = 'overall-status';
  casesContainer.innerHTML = '';
  provenanceMode.textContent = 'live';
  provenanceValue.textContent = 'unavailable in static browser dashboard';
  provenanceNote.textContent = 'Run "npm run test:drift:live" or "npm run drift:capture" from a terminal.';
  clearImpactAndRemediation('unavailable in live mode');
}

async function run() {
  const mode = modeSelect.value;
  const scenario = scenarioSelect.value;

  if (mode === 'live') {
    showLiveInstructions();
    return;
  }

  liveInstructions.hidden = true;
  runStatus.textContent = 'Running evaluation…';

  try {
    await ensureStaticData();
    const { responses, provenance, note } = await loadScenarioResponses(mode, scenario);
    const results = await evaluateScenario(casesData, responses, thresholdsData);

    const overallPass = results.every((r) => r.overallPass);
    overallStatus.textContent = overallPass ? '✅ Overall: PASS' : '❌ Overall: FAIL';
    overallStatus.className = `overall-status ${overallPass ? 'status-pass' : 'status-fail'}`;

    provenanceMode.textContent = mode;
    provenanceValue.textContent = provenance;
    provenanceNote.textContent = note ?? '(no additional provenance note)';

    casesContainer.innerHTML = '';
    for (const result of results) {
      casesContainer.appendChild(renderCase(result));
    }

    renderImpact(assessBusinessImpact(results, impactModelData));
    renderRemediation(buildRemediationPlan(results, remediationData));

    runStatus.textContent = `Evaluated ${results.length} case(s) in ${mode} mode / ${scenario} scenario.`;
  } catch (err) {
    runStatus.textContent = `Evaluation failed: ${err.message}`;
    overallStatus.textContent = '';
    casesContainer.innerHTML = '';
    clearImpactAndRemediation('unavailable — evaluation failed');
  }
}

modeSelect.addEventListener('change', run);
scenarioSelect.addEventListener('change', run);
runButton.addEventListener('click', run);

run();
