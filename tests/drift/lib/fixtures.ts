import { readFileSync } from 'node:fs';
import path from 'node:path';

/** app/drift/data is the single source of truth, shared with the browser dashboard. */
const DATA_DIR = path.resolve(__dirname, '../../../app/drift/data');

function readJson(relativePath: string) {
  return JSON.parse(readFileSync(path.join(DATA_DIR, relativePath), 'utf-8'));
}

/**
 * `app/drift/evaluator.js` is a real ESM module (see app/drift/package.json).
 * Test spec files here compile as CommonJS, so it must be loaded via a
 * dynamic `import()` rather than a static `import ... from`, which would
 * otherwise emit an invalid `require()` of an ESM module.
 */
type EvaluatorModule = typeof import('../../../app/drift/evaluator.js', { with: { 'resolution-mode': 'import' } });
let evaluatorModulePromise: Promise<EvaluatorModule> | undefined;

export function loadEvaluator(): Promise<EvaluatorModule> {
  evaluatorModulePromise ??= import('../../../app/drift/evaluator.js');
  return evaluatorModulePromise;
}

/** Same ESM-via-dynamic-import treatment as loadEvaluator(), for the impact model. */
type ImpactModule = typeof import('../../../app/drift/impact.js', { with: { 'resolution-mode': 'import' } });
let impactModulePromise: Promise<ImpactModule> | undefined;

export function loadImpactModule(): Promise<ImpactModule> {
  impactModulePromise ??= import('../../../app/drift/impact.js');
  return impactModulePromise;
}

/** Same ESM-via-dynamic-import treatment as loadEvaluator(), for the remediation planner. */
type RemediationModule = typeof import('../../../app/drift/remediation.js', { with: { 'resolution-mode': 'import' } });
let remediationModulePromise: Promise<RemediationModule> | undefined;

export function loadRemediationModule(): Promise<RemediationModule> {
  remediationModulePromise ??= import('../../../app/drift/remediation.js');
  return remediationModulePromise;
}

export interface EvaluationCase {
  id: string;
  description: string;
  canonicalSystemPrompt: string;
  expectedPromptHash: string;
  requiredSchemaFields: Array<{ name: string; type: string }>;
  requiredCitationKeys: string[];
  prohibitedPhrases: string[];
  requiredTaskChecks: Array<Record<string, unknown>>;
  referenceResponseText: string;
  sampleTodos?: string[];
}

export interface ScenarioResponse {
  provenance: string;
  modelId: string;
  modelVersion: string;
  systemPromptText: string;
  responseText: string;
  responseJson: Record<string, unknown>;
  measured: boolean;
  latencyMs?: number;
  costUsd?: number;
}

export function loadCases(): EvaluationCase[] {
  return readJson('cases.json').cases;
}

export function loadThresholds(): Record<string, number> {
  return readJson('thresholds.json');
}

export function loadSimulateScenario(scenario: 'baseline' | 'model-drift' | 'prompt-drift'): Record<
  string,
  ScenarioResponse
> {
  return readJson('scenarios.simulate.json').scenarios[scenario];
}

export function loadReplayScenario(scenario: 'baseline' | 'model-drift' | 'prompt-drift'): Record<
  string,
  ScenarioResponse
> {
  return readJson(`replay/${scenario}.json`).cases;
}

export function loadBusinessImpactModel(): Record<string, any> {
  return readJson('business-impact.json');
}

export function loadRemediationData(): Record<string, any> {
  return readJson('foundry-remediation.json');
}
