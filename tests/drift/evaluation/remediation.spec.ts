import { test, expect } from '@playwright/test';
import {
  loadCases,
  loadThresholds,
  loadSimulateScenario,
  loadReplayScenario,
  loadRemediationData,
  loadEvaluator,
  loadRemediationModule,
} from '../lib/fixtures';

/**
 * Demo question 3 — "how do I address it with Microsoft Foundry?"
 *
 * These specs assert that each drift signature selects the right Foundry
 * remediation play. The capability names and docs links live in
 * app/drift/data/foundry-remediation.json; the mapping from signal to play is
 * authored guidance, so these tests are what keep that guidance honest and
 * stop the dashboard recommending an action nothing triggered.
 */
test.describe('Foundry remediation — drift signals mapped to concrete actions', { tag: ['@drift'] }, () => {
  const cases = loadCases();
  const thresholds = loadThresholds();
  const remediationData = loadRemediationData();

  async function plan(scenarioResponses: Record<string, unknown>) {
    const { evaluateScenario } = await loadEvaluator();
    const { buildRemediationPlan } = await loadRemediationModule();
    const results = await evaluateScenario(cases, scenarioResponses, thresholds);
    return buildRemediationPlan(results, remediationData);
  }

  const playIds = (p: any) => p.triggeredPlays.map((play: any) => play.id);

  for (const mode of ['simulate', 'replay'] as const) {
    const load = mode === 'simulate' ? loadSimulateScenario : loadReplayScenario;

    test(`${mode} mode: a healthy baseline triggers no remediation, only standing practices`, async () => {
      const result = await plan(load('baseline'));

      expect(result.triggeredPlays).toHaveLength(0);
      expect(result.modelVersionChanged).toBe(false);
      // Prevention advice is always on — that's the point of continuous evaluation.
      expect(result.standingPractices.length).toBeGreaterThanOrEqual(3);
    });

    test(`${mode} mode: model drift recommends pinning the model version first`, async () => {
      const result = await plan(load('model-drift'));

      expect(result.modelVersionChanged).toBe(true);
      expect(result.unexpectedModelVersions).toEqual(['2024-09-15']);
      expect(result.baselineModelVersion).toBe('2024-05-01');

      // The unreviewed version change is the root cause, so it leads the plan.
      expect(playIds(result)[0]).toBe('pin-model-version');
      expect(playIds(result)).toEqual(
        expect.arrayContaining([
          'pin-model-version',
          'schema-and-task-evaluators',
          'groundedness-evaluators',
        ]),
      );
      // A prompt that never changed must not be blamed.
      expect(playIds(result)).not.toContain('prompt-optimizer');
      expect(playIds(result)).not.toContain('guardrails-and-red-teaming');
    });

    test(`${mode} mode: prompt drift recommends guardrails and Prompt Optimizer, not a model rollback`, async () => {
      const result = await plan(load('prompt-drift'));

      expect(result.modelVersionChanged).toBe(false);
      expect(playIds(result)).toEqual(
        expect.arrayContaining(['guardrails-and-red-teaming', 'prompt-optimizer']),
      );
      // The model is unchanged, so version pinning is not the fix here.
      expect(playIds(result)).not.toContain('pin-model-version');

      // The Sev1 compliance play must outrank the prompt-quality play.
      expect(playIds(result)[0]).toBe('guardrails-and-red-teaming');
    });
  }

  test('plays are ordered worst-severity-first, then by authored priority', async () => {
    const result = await plan(loadSimulateScenario('prompt-drift'));
    const order = ['sev1', 'sev2', 'sev3'];
    const indices = result.triggeredPlays.map((p: any) => order.indexOf(p.severity));

    expect([...indices].sort((a, b) => a - b)).toEqual(indices);
  });

  test('every triggered play names a Foundry capability, real steps, and the case that triggered it', async () => {
    const result = await plan(loadSimulateScenario('model-drift'));

    expect(result.triggeredPlays.length).toBeGreaterThan(0);
    for (const play of result.triggeredPlays) {
      expect(play.foundryCapability, `${play.id} has no Foundry capability`).toBeTruthy();
      expect(play.steps.length, `${play.id} has too few steps`).toBeGreaterThanOrEqual(3);
      expect(play.triggeredBy.length, `${play.id} recorded no trigger`).toBeGreaterThan(0);
      expect(play.affectedCaseIds.length, `${play.id} recorded no affected case`).toBeGreaterThan(0);
    }
  });

  test('every play and standing practice links to official Microsoft Learn documentation', async () => {
    const all = [...remediationData.plays, ...remediationData.standingPractices];

    expect(all.length).toBeGreaterThan(0);
    for (const item of all) {
      expect(item.docsUrl, `${item.id} has no docs link`).toMatch(
        /^https:\/\/learn\.microsoft\.com\//,
      );
    }
  });

  test('every gated metric has at least one remediation play, so no failure is left without an action', async () => {
    const gatedMetrics = [
      'promptIntegrity',
      'schemaConformance',
      'citationCoverage',
      'prohibitedActionViolations',
      'taskAdherence',
      'responseSimilarity',
      'latency',
      'cost',
    ];
    const covered = new Set(remediationData.plays.flatMap((p: any) => p.triggers));

    for (const metric of gatedMetrics) {
      expect(covered.has(metric), `metric "${metric}" has no Foundry remediation play`).toBe(true);
    }
  });
});
