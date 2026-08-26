/**
 * Business-impact model for the Model & Prompt Drift demo.
 *
 * HONEST FRAMING: this module answers "so what?" by converting the
 * deterministic metric failures produced by ./evaluator.js into an estimated
 * monthly financial exposure. Every number it produces is a MODELED estimate
 * derived from the authored assumptions in data/business-impact.json — it is
 * arithmetic over illustrative inputs, not measured telemetry and not a
 * finance-approved forecast. The structure is the reusable part; the inputs
 * are meant to be replaced with your own.
 *
 * Like ./evaluator.js this module is imported by BOTH the browser dashboard
 * (app/drift.js) and the Playwright evaluation specs
 * (tests/drift/evaluation/business-impact.spec.ts), so the dashboard can
 * never display an impact figure the automated tests don't reproduce.
 */

/** Severity ranking, worst first. */
export const SEVERITY_ORDER = ['sev1', 'sev2', 'sev3'];

const SEVERITY_LABELS = {
  sev1: 'Sev1 — stop the release',
  sev2: 'Sev2 — block promotion, fix before rollout',
  sev3: 'Sev3 — track and schedule',
};

/** Round to cents so floating-point noise never reaches the UI or an assertion. */
function round2(value) {
  return Math.round(value * 100) / 100;
}

/** Return whichever severity is worse (sev1 beats sev2 beats sev3). */
export function worseSeverity(a, b) {
  if (!a) return b;
  if (!b) return a;
  return SEVERITY_ORDER.indexOf(a) <= SEVERITY_ORDER.indexOf(b) ? a : b;
}

export function severityLabel(severity) {
  return severity ? (SEVERITY_LABELS[severity] ?? severity) : 'None — no failing metrics';
}

/**
 * Assess the business impact of a set of evaluation results.
 *
 * Exposure for one failing metric on one case is:
 *   monthlyRequests x affectedRequestShare x costPerAffectedRequestUsd
 *
 * Requests at risk are NOT summed across metrics — that would double-count the
 * same request failing two checks. Per case we take the largest
 * affectedRequestShare among the failing metrics.
 *
 * @param {Array} results - output of evaluator.evaluateScenario()
 * @param {object} impactModel - parsed data/business-impact.json
 */
export function assessBusinessImpact(results, impactModel) {
  const byCase = results.map((result) => {
    const caseModel = impactModel.cases[result.caseId];
    if (!caseModel) {
      throw new Error(`No business-impact model found for case "${result.caseId}"`);
    }

    const failingMetrics = [];
    let caseExposureUsd = 0;
    let maxShare = 0;
    let caseSeverity = null;

    for (const [metricKey, metric] of Object.entries(result.metrics)) {
      if (metric.pass) continue;

      const impact = impactModel.metricImpacts[metricKey];
      if (!impact) {
        throw new Error(`No business-impact entry found for metric "${metricKey}"`);
      }

      const affectedRequests = caseModel.monthlyRequests * impact.affectedRequestShare;
      const exposureUsd = round2(affectedRequests * impact.costPerAffectedRequestUsd);

      caseExposureUsd += exposureUsd;
      maxShare = Math.max(maxShare, impact.affectedRequestShare);
      caseSeverity = worseSeverity(caseSeverity, impact.severity);

      failingMetrics.push({
        metricKey,
        metricLabel: metric.label ?? metricKey,
        severity: impact.severity,
        riskCategory: impact.riskCategory,
        affectedRequestsPerMonth: affectedRequests,
        exposureUsd,
        rationale: impact.rationale,
      });
    }

    // Worst severity first, then largest exposure — the order a reviewer should read.
    failingMetrics.sort(
      (a, b) =>
        SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
        b.exposureUsd - a.exposureUsd,
    );

    return {
      caseId: result.caseId,
      businessFunction: caseModel.businessFunction,
      monthlyRequests: caseModel.monthlyRequests,
      overallPass: result.overallPass,
      severity: caseSeverity,
      requestsAtRiskPerMonth: caseModel.monthlyRequests * maxShare,
      exposureUsd: round2(caseExposureUsd),
      failingMetrics,
    };
  });

  const totalExposureUsd = round2(byCase.reduce((sum, c) => sum + c.exposureUsd, 0));
  const totalRequestsAtRiskPerMonth = byCase.reduce((sum, c) => sum + c.requestsAtRiskPerMonth, 0);
  const worstSeverity = byCase.reduce((worst, c) => worseSeverity(worst, c.severity), null);
  const totalMonthlyRequests = byCase.reduce((sum, c) => sum + c.monthlyRequests, 0);

  return {
    modeled: true,
    provenance: impactModel.provenance,
    honestyNote: impactModel.honestyNote,
    currency: impactModel.currency,
    worstSeverity,
    worstSeverityLabel: severityLabel(worstSeverity),
    totalExposureUsd,
    annualizedExposureUsd: round2(totalExposureUsd * 12),
    totalRequestsAtRiskPerMonth,
    totalMonthlyRequests,
    requestsAtRiskSharePct:
      totalMonthlyRequests === 0
        ? 0
        : Math.round((totalRequestsAtRiskPerMonth / totalMonthlyRequests) * 1000) / 10,
    byCase,
  };
}
