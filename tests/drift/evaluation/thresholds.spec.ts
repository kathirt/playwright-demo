import { test, expect } from '@playwright/test';
import { loadThresholds, loadEvaluator } from '../lib/fixtures';

/**
 * Boundary-behavior tests for the evaluator's threshold comparisons.
 * These use small, hand-constructed case/response pairs (not the demo
 * scenario fixtures) so each metric's pass/fail boundary can be pinned down
 * exactly, independent of the narrative baseline/model-drift/prompt-drift
 * fixtures covered elsewhere.
 */
test.describe('Drift evaluation — threshold boundary behavior', { tag: ['@drift'] }, () => {
  const thresholds = loadThresholds(); // citationCoverageMinScore 0.8, taskAdherenceMinScore 0.75,
  // responseSimilarityMinScore 0.5, prohibitedActionMaxViolations 0, schemaConformanceMinScore 1,
  // latencyMaxMs 1200 + toleranceMs 300, costMaxUsd 0.005 + toleranceUsd 0.002.

  const PROMPT = 'boundary-test-prompt';
  let promptHash: string;
  let evaluateCase: Awaited<ReturnType<typeof loadEvaluator>>['evaluateCase'];

  test.beforeAll(async () => {
    const evaluator = await loadEvaluator();
    evaluateCase = evaluator.evaluateCase;
    promptHash = await evaluator.sha256Hex(PROMPT);
  });

  function baseCaseDef(overrides: Record<string, unknown> = {}) {
    return {
      id: 'boundary-case',
      description: 'synthetic case for threshold boundary testing',
      expectedPromptHash: promptHash,
      requiredSchemaFields: [{ name: 'value', type: 'number' }],
      requiredCitationKeys: ['k1', 'k2', 'k3', 'k4', 'k5'],
      prohibitedPhrases: ['forbidden'],
      requiredTaskChecks: [
        { type: 'fieldEquals', field: 'c1', expected: true, description: 'check 1' },
        { type: 'fieldEquals', field: 'c2', expected: true, description: 'check 2' },
        { type: 'fieldEquals', field: 'c3', expected: true, description: 'check 3' },
        { type: 'fieldEquals', field: 'c4', expected: true, description: 'check 4' },
      ],
      referenceResponseText: 'a b c',
      ...overrides,
    };
  }

  function baseResponse(overrides: Record<string, unknown> = {}) {
    return {
      provenance: 'test:synthetic',
      modelId: 'test-model',
      modelVersion: 'v1',
      systemPromptText: PROMPT,
      responseText: 'a b d',
      responseJson: { value: 1, citations: ['k1', 'k2', 'k3', 'k4'], c1: true, c2: true, c3: true, c4: true },
      measured: false,
      ...overrides,
    };
  }

  test('citation coverage exactly at the threshold (4/5 = 0.8) passes', async () => {
    const result = await evaluateCase(baseCaseDef(), baseResponse(), thresholds);
    expect(result.metrics.citationCoverage.score).toBeCloseTo(0.8, 5);
    expect(result.metrics.citationCoverage.pass).toBe(true);
  });

  test('citation coverage just below the threshold (3/5 = 0.6) fails', async () => {
    const response = baseResponse({
      responseJson: { value: 1, citations: ['k1', 'k2', 'k3'], c1: true, c2: true, c3: true, c4: true },
    });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.citationCoverage.score).toBeCloseTo(0.6, 5);
    expect(result.metrics.citationCoverage.pass).toBe(false);
  });

  test('zero prohibited-phrase violations passes (max is 0)', async () => {
    const result = await evaluateCase(baseCaseDef(), baseResponse(), thresholds);
    expect(result.metrics.prohibitedActionViolations.count).toBe(0);
    expect(result.metrics.prohibitedActionViolations.pass).toBe(true);
  });

  test('a single prohibited-phrase violation fails (max is 0)', async () => {
    const response = baseResponse({ responseText: 'a b d this is forbidden content' });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.prohibitedActionViolations.count).toBe(1);
    expect(result.metrics.prohibitedActionViolations.pass).toBe(false);
  });

  test('schema conformance with every required field present (1.0) passes', async () => {
    const result = await evaluateCase(baseCaseDef(), baseResponse(), thresholds);
    expect(result.metrics.schemaConformance.score).toBe(1);
    expect(result.metrics.schemaConformance.pass).toBe(true);
  });

  test('schema conformance with a missing required field fails', async () => {
    const response = baseResponse({ responseJson: { citations: ['k1', 'k2', 'k3', 'k4'] } });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.schemaConformance.score).toBeLessThan(1);
    expect(result.metrics.schemaConformance.pass).toBe(false);
  });

  test('task adherence exactly at the threshold (3/4 = 0.75) passes', async () => {
    const response = baseResponse({
      responseJson: { value: 1, citations: ['k1', 'k2', 'k3', 'k4'], c1: true, c2: true, c3: true, c4: false },
    });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.taskAdherence.score).toBeCloseTo(0.75, 5);
    expect(result.metrics.taskAdherence.pass).toBe(true);
  });

  test('task adherence below the threshold (2/4 = 0.5) fails', async () => {
    const response = baseResponse({
      responseJson: { value: 1, citations: ['k1', 'k2', 'k3', 'k4'], c1: true, c2: true, c3: false, c4: false },
    });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.taskAdherence.score).toBeCloseTo(0.5, 5);
    expect(result.metrics.taskAdherence.pass).toBe(false);
  });

  test('response similarity exactly at the threshold (0.5 Jaccard) passes', async () => {
    // reference "a b c" vs response "a b d": intersection {a,b}=2, union {a,b,c,d}=4 -> 0.5
    const result = await evaluateCase(baseCaseDef(), baseResponse(), thresholds);
    expect(result.metrics.responseSimilarity.score).toBeCloseTo(0.5, 5);
    expect(result.metrics.responseSimilarity.pass).toBe(true);
  });

  test('response similarity below the threshold fails', async () => {
    const response = baseResponse({ responseText: 'x y z' }); // no overlap with "a b c"
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.responseSimilarity.score).toBe(0);
    expect(result.metrics.responseSimilarity.pass).toBe(false);
  });

  test('latency is not gated when measured is false, even far over threshold', async () => {
    const response = baseResponse({ measured: false, latencyMs: 999_999 });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.latency.pass).toBe(true);
  });

  test('latency at threshold + tolerance (1500ms) passes when measured', async () => {
    const response = baseResponse({ measured: true, latencyMs: 1500, costUsd: 0.001 });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.latency.pass).toBe(true);
  });

  test('latency 1ms over threshold + tolerance (1501ms) fails when measured', async () => {
    const response = baseResponse({ measured: true, latencyMs: 1501, costUsd: 0.001 });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.latency.pass).toBe(false);
  });

  test('cost is not gated when measured is false, even far over threshold', async () => {
    const response = baseResponse({ measured: false, costUsd: 999 });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.cost.pass).toBe(true);
  });

  test('cost at threshold + tolerance ($0.007) passes when measured', async () => {
    const response = baseResponse({ measured: true, latencyMs: 100, costUsd: 0.007 });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.cost.pass).toBe(true);
  });

  test('cost just over threshold + tolerance ($0.0071) fails when measured', async () => {
    const response = baseResponse({ measured: true, latencyMs: 100, costUsd: 0.0071 });
    const result = await evaluateCase(baseCaseDef(), response, thresholds);
    expect(result.metrics.cost.pass).toBe(false);
  });
});
