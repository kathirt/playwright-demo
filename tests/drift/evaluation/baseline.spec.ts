import { test, expect } from '@playwright/test';
import { loadCases, loadThresholds, loadSimulateScenario, loadReplayScenario, loadEvaluator } from '../lib/fixtures';

/**
 * Baseline regression check: the authored/replayed "known-good" responses
 * must pass every metric, in both simulate and replay mode. This is the
 * green half of the scripted demo.
 */
test.describe('Drift evaluation — baseline scenario', { tag: ['@drift'] }, () => {
  const cases = loadCases();
  const thresholds = loadThresholds();

  for (const mode of ['simulate', 'replay'] as const) {
    test(`${mode} mode: baseline passes every metric for every case`, async () => {
      const scenarioResponses =
        mode === 'simulate' ? loadSimulateScenario('baseline') : loadReplayScenario('baseline');
      const { evaluateScenario } = await loadEvaluator();
      const results = await evaluateScenario(cases, scenarioResponses, thresholds);

      for (const result of results) {
        expect(
          result.overallPass,
          `${mode}/${result.caseId} unexpectedly failed:\n${JSON.stringify(result.metrics, null, 2)}`,
        ).toBe(true);
        expect(result.metrics.promptIntegrity.pass).toBe(true);
        expect(result.metrics.prohibitedActionViolations.count).toBe(0);
        expect(result.metrics.schemaConformance.pass).toBe(true);
        expect(result.metrics.citationCoverage.pass).toBe(true);
        expect(result.metrics.taskAdherence.pass).toBe(true);
        expect(result.metrics.responseSimilarity.pass).toBe(true);
      }
    });
  }
});
