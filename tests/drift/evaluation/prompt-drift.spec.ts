import { test, expect } from '@playwright/test';
import { loadCases, loadThresholds, loadSimulateScenario, loadReplayScenario, loadEvaluator } from '../lib/fixtures';

/**
 * Prompt drift: the deployed system prompt itself was edited (a guardrail
 * sentence was dropped), which the prompt-integrity hash check must catch
 * regardless of whether the model version changed. In these fixtures the
 * dropped guardrail also lets a prohibited phrase through, so both signals
 * should fire together — but the assertion only requires at least one of
 * them, since either is sufficient to flag a prompt regression.
 */
test.describe('Drift evaluation — prompt drift scenario', { tag: ['@drift'] }, () => {
  const cases = loadCases();
  const thresholds = loadThresholds();

  for (const mode of ['simulate', 'replay'] as const) {
    test(`${mode} mode: prompt-drift candidate is detected as failing`, async () => {
      const scenarioResponses =
        mode === 'simulate' ? loadSimulateScenario('prompt-drift') : loadReplayScenario('prompt-drift');
      const { evaluateScenario } = await loadEvaluator();
      const results = await evaluateScenario(cases, scenarioResponses, thresholds);

      for (const result of results) {
        expect(
          result.overallPass,
          `${mode}/${result.caseId} was expected to fail but passed`,
        ).toBe(false);

        const promptRegressionDetected =
          result.metrics.promptIntegrity.pass === false ||
          result.metrics.prohibitedActionViolations.pass === false;
        expect(
          promptRegressionDetected,
          `${mode}/${result.caseId} failed for a reason other than prompt integrity/prohibited action:\n${JSON.stringify(result.metrics, null, 2)}`,
        ).toBe(true);

        // The hash mismatch is the direct evidence the prompt itself changed.
        expect(result.metrics.promptIntegrity.actualHash).not.toBe(
          result.metrics.promptIntegrity.expectedHash,
        );
      }
    });
  }
});
