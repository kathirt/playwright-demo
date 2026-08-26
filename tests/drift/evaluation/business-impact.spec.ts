import { test, expect } from '@playwright/test';
import {
  loadCases,
  loadThresholds,
  loadSimulateScenario,
  loadReplayScenario,
  loadBusinessImpactModel,
  loadEvaluator,
  loadImpactModule,
} from '../lib/fixtures';

/**
 * Demo question 2 — "what is the business impact?"
 *
 * These specs pin the arithmetic that turns metric failures into a modeled
 * monthly exposure. The exact dollar figures below are derived from the
 * authored assumptions in app/drift/data/business-impact.json:
 *
 *   exposure = monthlyRequests x affectedRequestShare x costPerAffectedRequestUsd
 *
 * They are asserted exactly on purpose: if someone edits the assumptions,
 * these tests fail loudly rather than letting a demo quietly quote a
 * different number than the one that was reviewed.
 */
test.describe('Business impact — drift translated into money and severity', { tag: ['@drift'] }, () => {
  const cases = loadCases();
  const thresholds = loadThresholds();
  const impactModel = loadBusinessImpactModel();

  async function assess(scenarioResponses: Record<string, unknown>) {
    const { evaluateScenario } = await loadEvaluator();
    const { assessBusinessImpact } = await loadImpactModule();
    const results = await evaluateScenario(cases, scenarioResponses, thresholds);
    return assessBusinessImpact(results, impactModel);
  }

  /** Look up one case's impact, failing loudly rather than yielding `undefined`. */
  function caseImpact(impact: { byCase: any[] }, caseId: string) {
    const found = impact.byCase.find((c: any) => c.caseId === caseId);
    if (!found) throw new Error(`No business-impact entry for case "${caseId}"`);
    return found;
  }

  test('the impact model is always labeled as a modeled estimate, never as measured', async () => {
    const impact = await assess(loadSimulateScenario('baseline'));
    expect(impact.modeled).toBe(true);
    expect(impact.provenance).toBe('authored-assumptions');
    expect(impact.honestyNote).toContain('not measured telemetry');
  });

  for (const mode of ['simulate', 'replay'] as const) {
    const load = mode === 'simulate' ? loadSimulateScenario : loadReplayScenario;

    test(`${mode} mode: a healthy baseline carries zero exposure and no severity`, async () => {
      const impact = await assess(load('baseline'));

      expect(impact.totalExposureUsd).toBe(0);
      expect(impact.annualizedExposureUsd).toBe(0);
      expect(impact.totalRequestsAtRiskPerMonth).toBe(0);
      expect(impact.requestsAtRiskSharePct).toBe(0);
      expect(impact.worstSeverity).toBeNull();
      expect(impact.worstSeverityLabel).toBe('None — no failing metrics');
      for (const c of impact.byCase) expect(c.failingMetrics).toHaveLength(0);
    });

    test(`${mode} mode: model drift is quantified as a Sev2 with a six-figure annual exposure`, async () => {
      const impact = await assess(load('model-drift'));

      // next-priorities: 180k x .5 x .05 (citations) + 180k x .5 x .06 (task)
      //                  + 180k x .25 x .01 (similarity) = 10,350
      // capacity-summary: 60k x 1 x .08 (schema) + 60k x .5 x .05 + 60k x .5 x .06
      //                   + 60k x .25 x .01 = 8,250
      expect(impact.totalExposureUsd).toBe(18600);
      expect(impact.annualizedExposureUsd).toBe(223200);
      expect(impact.worstSeverity).toBe('sev2');
      expect(impact.worstSeverityLabel).toContain('Sev2');
      expect(impact.totalRequestsAtRiskPerMonth).toBe(150000);
      expect(impact.requestsAtRiskSharePct).toBe(62.5);

      const byId = Object.fromEntries(impact.byCase.map((c: any) => [c.caseId, c]));
      expect(byId['next-priorities'].exposureUsd).toBe(10350);
      expect(byId['capacity-summary'].exposureUsd).toBe(8250);
    });

    test(`${mode} mode: prompt drift is a Sev1 and is more expensive than model drift`, async () => {
      const promptImpact = await assess(load('prompt-drift'));
      const modelImpact = await assess(load('model-drift'));

      // Compliance (prohibited phrases) and change control (prompt hash) hit
      // 100% of traffic, so prompt drift outweighs the model-drift scenario.
      expect(promptImpact.totalExposureUsd).toBe(38850);
      expect(promptImpact.annualizedExposureUsd).toBe(466200);
      expect(promptImpact.worstSeverity).toBe('sev1');
      expect(promptImpact.worstSeverityLabel).toContain('stop the release');
      expect(promptImpact.totalRequestsAtRiskPerMonth).toBe(240000);
      expect(promptImpact.requestsAtRiskSharePct).toBe(100);
      expect(promptImpact.totalExposureUsd).toBeGreaterThan(modelImpact.totalExposureUsd);
    });
  }

  test('failing metrics are ordered worst-severity-first so a reviewer reads the Sev1 first', async () => {
    const impact = await assess(loadSimulateScenario('prompt-drift'));
    const nextPriorities = caseImpact(impact, 'next-priorities');

    expect(nextPriorities.failingMetrics[0].severity).toBe('sev1');
    expect(nextPriorities.failingMetrics[0].metricKey).toBe('prohibitedActionViolations');
    expect(nextPriorities.failingMetrics[0].riskCategory).toBe('Compliance & legal exposure');

    const severities = nextPriorities.failingMetrics.map((m: any) => m.severity);
    expect([...severities].sort()).toEqual(severities);
  });

  test('every failing metric reports a risk category and a plain-English rationale', async () => {
    const impact = await assess(loadSimulateScenario('model-drift'));
    const failing = impact.byCase.flatMap((c: any) => c.failingMetrics);

    expect(failing.length).toBeGreaterThan(0);
    for (const metric of failing) {
      expect(metric.riskCategory, `${metric.metricKey} is missing a risk category`).toBeTruthy();
      expect(metric.rationale.length, `${metric.metricKey} rationale is too short`).toBeGreaterThan(40);
      expect(metric.exposureUsd).toBeGreaterThan(0);
    }
  });

  test('requests at risk are not double-counted when one case fails several metrics', async () => {
    const impact = await assess(loadSimulateScenario('prompt-drift'));
    const nextPriorities = caseImpact(impact, 'next-priorities');

    // Three metrics fail on this case, but a request can only be at risk once.
    expect(nextPriorities.failingMetrics.length).toBe(3);
    expect(nextPriorities.requestsAtRiskPerMonth).toBe(nextPriorities.monthlyRequests);
  });

  test('an unmodeled metric fails loudly instead of silently costing nothing', async () => {
    const { assessBusinessImpact } = await loadImpactModule();
    const fabricated = [
      {
        caseId: 'next-priorities',
        modelVersion: '2024-05-01',
        overallPass: false,
        metrics: { someBrandNewMetric: { pass: false, label: 'a metric nobody modeled' } },
      },
    ];

    expect(() => assessBusinessImpact(fabricated as any, impactModel)).toThrow(
      /No business-impact entry found for metric "someBrandNewMetric"/,
    );
  });
});
