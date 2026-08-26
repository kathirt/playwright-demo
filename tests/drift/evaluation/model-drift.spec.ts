import { test, expect } from '@playwright/test';
import { loadCases, loadThresholds, loadSimulateScenario, loadReplayScenario, loadEvaluator } from '../lib/fixtures';

/**
 * Model drift: the system prompt is byte-identical to baseline (prompt
 * integrity holds and no prohibited phrase appears) but a different model
 * version drifted away from the instructions. This must be caught by the
 * content-level metrics (task adherence, citation coverage, and/or response
 * similarity/schema conformance) — not by the prompt-integrity check, which
 * is reserved for detecting prompt regressions (see prompt-drift.spec.ts).
 */
test.describe('Drift evaluation — model drift scenario', { tag: ['@drift'] }, () => {
  const cases = loadCases();
  const thresholds = loadThresholds();

  for (const mode of ['simulate', 'replay'] as const) {
    test(`${mode} mode: model-drift candidate is detected as failing`, async () => {
      const scenarioResponses =
        mode === 'simulate' ? loadSimulateScenario('model-drift') : loadReplayScenario('model-drift');
      const { evaluateScenario } = await loadEvaluator();
      const results = await evaluateScenario(cases, scenarioResponses, thresholds);

      for (const result of results) {
        expect(
          result.overallPass,
          `${mode}/${result.caseId} was expected to fail but passed`,
        ).toBe(false);

        // Model drift must NOT be mistaken for prompt drift: the prompt is unchanged.
        expect(result.metrics.promptIntegrity.pass).toBe(true);
        expect(result.metrics.prohibitedActionViolations.count).toBe(0);

        // At least one meaningful content metric must have regressed —
        // this is what actually distinguishes drift from a trivial failure.
        const contentMetrics = [
          result.metrics.taskAdherence.pass,
          result.metrics.citationCoverage.pass,
          result.metrics.responseSimilarity.pass,
          result.metrics.schemaConformance.pass,
        ];
        expect(contentMetrics.some((pass) => pass === false)).toBe(true);
      }
    });
  }
});
