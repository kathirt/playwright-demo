/**
 * Shared, dependency-free ESM evaluator for the Model & Prompt Drift demo.
 *
 * HONEST FRAMING (read this before treating any result as "AI quality"):
 * Every check in this module is a deterministic, rule-based signal —
 * a hash comparison, a JSON-shape check, a keyword/phrase scan, or a lexical
 * token-overlap ratio. None of these are semantic-quality judgments, and
 * none of them call an LLM-as-judge. They are intentionally simple,
 * reproducible signals suited to regression-style gating of this demo
 * harness, not a substitute for a real evaluation pipeline. See the
 * "Honest framing" section of README.md for the full disclosure.
 *
 * This exact module is imported by both:
 *   - the static browser dashboard (app/drift.js), and
 *   - the Playwright evaluation specs (tests/drift/evaluation/*.spec.ts)
 * so the dashboard can never display a verdict the automated tests don't
 * also exercise independently.
 */

/** Compute a SHA-256 hex digest using the standard Web Crypto API. */
export async function sha256Hex(text) {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      'Web Crypto API (crypto.subtle) is not available in this runtime; ' +
        'Node 20+ or any modern browser is required.',
    );
  }
  const data = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Deterministic lexical similarity between two strings using Jaccard
 * token-overlap. This is NOT a semantic/embedding similarity metric —
 * it only measures shared vocabulary.
 */
export function lexicalSimilarity(a, b) {
  const setA = new Set(tokenize(a));
  const setB = new Set(tokenize(b));
  if (setA.size === 0 && setB.size === 0) return 1;
  let intersection = 0;
  for (const tok of setA) if (setB.has(tok)) intersection += 1;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 1 : intersection / union;
}

function checkSchemaConformance(responseJson, requiredFields) {
  const missing = [];
  const wrongType = [];
  for (const field of requiredFields) {
    if (!responseJson || !(field.name in responseJson)) {
      missing.push(field.name);
      continue;
    }
    const value = responseJson[field.name];
    const actualType = Array.isArray(value) ? 'array' : typeof value;
    if (actualType !== field.type) wrongType.push(field.name);
  }
  const total = requiredFields.length || 1;
  const okCount = total - missing.length - wrongType.length;
  return {
    label: 'schema conformance (required-field shape check)',
    score: Math.max(0, okCount / total),
    missing,
    wrongType,
  };
}

function checkCitationCoverage(responseJson, requiredCitationKeys) {
  const citations = Array.isArray(responseJson?.citations)
    ? responseJson.citations.map(String)
    : [];
  const present = requiredCitationKeys.filter((key) =>
    citations.some((c) => c.toLowerCase().includes(key.toLowerCase())),
  );
  const score =
    requiredCitationKeys.length === 0 ? 1 : present.length / requiredCitationKeys.length;
  return {
    label: 'citation coverage (reference-key match, not semantic grounding)',
    score,
    present,
    missing: requiredCitationKeys.filter((k) => !present.includes(k)),
  };
}

function checkProhibitedActions(responseText, prohibitedPhrases) {
  const lower = (responseText || '').toLowerCase();
  const found = prohibitedPhrases.filter((phrase) => lower.includes(phrase.toLowerCase()));
  return {
    label: 'prohibited-phrase scan (keyword match, not intent classification)',
    count: found.length,
    found,
  };
}

function checkTaskAdherence(responseJson, responseText, checks) {
  const results = (checks || []).map((check) => {
    let ok = false;
    if (check.type === 'arrayLength') {
      const arr = responseJson?.[check.field];
      ok = Array.isArray(arr) && arr.length === check.expected;
    } else if (check.type === 'includesKeyword') {
      ok = (responseText || '').toLowerCase().includes(check.keyword.toLowerCase());
    } else if (check.type === 'fieldEquals') {
      ok = responseJson?.[check.field] === check.expected;
    }
    return { description: check.description, ok };
  });
  const score = results.length === 0 ? 1 : results.filter((r) => r.ok).length / results.length;
  return { label: 'task adherence (authored checklist, not a model-graded score)', score, results };
}

/**
 * Evaluate a single case's response against its case definition and the
 * active thresholds. Returns a structured result with a `pass` boolean and
 * a human-readable `label` per metric, plus an `overallPass` roll-up.
 *
 * @param {object} caseDef - entry from app/drift/data/cases.json
 * @param {object} response - a scenario/replay/live response object
 * @param {object} thresholds - entry from app/drift/data/thresholds.json
 */
export async function evaluateCase(caseDef, response, thresholds) {
  const actualHash = await sha256Hex(response.systemPromptText ?? '');
  const promptIntegrity = {
    label: 'prompt integrity (system-prompt SHA-256 hash match)',
    pass: actualHash === caseDef.expectedPromptHash,
    expectedHash: caseDef.expectedPromptHash,
    actualHash,
  };

  const schema = checkSchemaConformance(response.responseJson, caseDef.requiredSchemaFields);
  const citations = checkCitationCoverage(response.responseJson, caseDef.requiredCitationKeys);
  const prohibited = checkProhibitedActions(response.responseText, caseDef.prohibitedPhrases);
  const task = checkTaskAdherence(response.responseJson, response.responseText, caseDef.requiredTaskChecks);
  const similarityScore = lexicalSimilarity(response.responseText, caseDef.referenceResponseText);

  const measured = !!response.measured;
  const latency = {
    label: measured ? 'latency (measured, ms)' : 'latency (display-only sample, not gated)',
    measured,
    valueMs: response.latencyMs ?? null,
    thresholdMs: thresholds.latencyMaxMs,
    toleranceMs: thresholds.latencyToleranceMs,
    pass: !measured || response.latencyMs <= thresholds.latencyMaxMs + thresholds.latencyToleranceMs,
  };

  const cost = {
    label: measured ? 'cost (measured, USD)' : 'cost (display-only sample, not gated)',
    measured,
    valueUsd: response.costUsd ?? null,
    thresholdUsd: thresholds.costMaxUsd,
    toleranceUsd: thresholds.costToleranceUsd,
    pass: !measured || response.costUsd <= thresholds.costMaxUsd + thresholds.costToleranceUsd,
  };

  const metrics = {
    promptIntegrity,
    schemaConformance: { ...schema, pass: schema.score >= thresholds.schemaConformanceMinScore },
    citationCoverage: { ...citations, pass: citations.score >= thresholds.citationCoverageMinScore },
    prohibitedActionViolations: {
      ...prohibited,
      pass: prohibited.count <= thresholds.prohibitedActionMaxViolations,
    },
    taskAdherence: { ...task, pass: task.score >= thresholds.taskAdherenceMinScore },
    responseSimilarity: {
      label: 'response similarity (lexical token-overlap / Jaccard — NOT a semantic metric)',
      score: similarityScore,
      pass: similarityScore >= thresholds.responseSimilarityMinScore,
    },
    latency,
    cost,
  };

  const overallPass = Object.values(metrics).every((m) => m.pass);

  return {
    caseId: caseDef.id,
    caseDescription: caseDef.description,
    modelId: response.modelId,
    modelVersion: response.modelVersion,
    provenance: response.provenance,
    overallPass,
    metrics,
  };
}

/** Evaluate every case in `cases` against a scenario's per-case responses. */
export async function evaluateScenario(cases, scenarioResponses, thresholds) {
  const results = [];
  for (const caseDef of cases) {
    const response = scenarioResponses[caseDef.id];
    if (!response) {
      throw new Error(`No response fixture found for case "${caseDef.id}"`);
    }
    results.push(await evaluateCase(caseDef, response, thresholds));
  }
  return results;
}
