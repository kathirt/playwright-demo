/**
 * Remediation planner for the Model & Prompt Drift demo.
 *
 * Answers the third demo question — "now what?" — by turning the failing
 * metrics from ./evaluator.js into an ordered set of concrete Microsoft
 * Foundry remediation plays defined in data/foundry-remediation.json.
 *
 * HONEST FRAMING: the Foundry capability names and documentation links are
 * from Microsoft Learn, but the mapping from a failing signal to a play is
 * authored guidance for this demo, not an automated Foundry integration.
 * Nothing in this module calls Foundry — it selects and orders advice.
 *
 * Shared by the browser dashboard (app/drift.js) and the evaluation specs
 * (tests/drift/evaluation/remediation.spec.ts).
 */

import { SEVERITY_ORDER } from './impact.js';

/** Pseudo-metric trigger for a play that fires on a model version change. */
export const MODEL_VERSION_TRIGGER = '__modelVersionChanged__';

/**
 * Build a remediation plan from evaluation results.
 *
 * @param {Array} results - output of evaluator.evaluateScenario()
 * @param {object} remediationData - parsed data/foundry-remediation.json
 */
export function buildRemediationPlan(results, remediationData) {
  const { baselineModel } = remediationData;

  // Which metrics failed, and on which cases.
  const failingCasesByMetric = new Map();
  for (const result of results) {
    for (const [metricKey, metric] of Object.entries(result.metrics)) {
      if (metric.pass) continue;
      if (!failingCasesByMetric.has(metricKey)) failingCasesByMetric.set(metricKey, []);
      failingCasesByMetric.get(metricKey).push(result.caseId);
    }
  }

  // An unreviewed model version change is a drift signal in its own right,
  // even on cases where every metric still happens to pass.
  const observedVersions = [...new Set(results.map((r) => r.modelVersion))];
  const unexpectedVersions = observedVersions.filter((v) => v !== baselineModel.modelVersion);
  const modelVersionChanged = unexpectedVersions.length > 0;
  if (modelVersionChanged) {
    failingCasesByMetric.set(
      MODEL_VERSION_TRIGGER,
      results.filter((r) => r.modelVersion !== baselineModel.modelVersion).map((r) => r.caseId),
    );
  }

  const triggeredPlays = remediationData.plays
    .filter((play) => play.triggers.some((t) => failingCasesByMetric.has(t)))
    .map((play) => {
      const triggeredBy = play.triggers.filter((t) => failingCasesByMetric.has(t));
      const affectedCaseIds = [
        ...new Set(triggeredBy.flatMap((t) => failingCasesByMetric.get(t))),
      ];
      return { ...play, triggeredBy, affectedCaseIds };
    })
    .sort(
      (a, b) =>
        SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
        a.priority - b.priority,
    );

  return {
    modelVersionChanged,
    baselineModelVersion: baselineModel.modelVersion,
    observedModelVersions: observedVersions,
    unexpectedModelVersions: unexpectedVersions,
    triggeredPlays,
    standingPractices: remediationData.standingPractices,
  };
}
