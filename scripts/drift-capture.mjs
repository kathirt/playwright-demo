#!/usr/bin/env node
// @ts-check
/**
 * Capture real Foundry responses into a STAGED replay fixture.
 *
 * This never writes directly to app/drift/data/replay/<scenario>.json —
 * it writes app/drift/data/replay/<scenario>.pending.json, which must then
 * be reviewed and explicitly approved with:
 *
 *   npm run drift:update-baseline -- --scenario=<name> --confirm
 *
 * Usage:
 *   node scripts/drift-capture.mjs --scenario=baseline
 *   node scripts/drift-capture.mjs --scenario=model-drift --candidate
 *   node scripts/drift-capture.mjs --scenario=prompt-drift --candidate
 *
 * Required environment variables:
 *   DRIFT_FOUNDRY_URL             Fully specified Foundry endpoint URL (baseline calls)
 * Optional (only needed for --candidate):
 *   DRIFT_FOUNDRY_CANDIDATE_URL   Fully specified Foundry endpoint URL for the candidate
 *                                 deployment/model being compared against baseline
 *   DRIFT_FOUNDRY_MODEL           Optional model/deployment name sent with baseline calls
 *   DRIFT_FOUNDRY_CANDIDATE_MODEL Optional model/deployment name sent with candidate calls
 *
 * There is no silent fallback: if a required URL is missing, or a live call
 * fails, this script throws and exits non-zero rather than writing partial
 * or fabricated data.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { callFoundry } from './lib/foundry-client.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../app/drift/data');

function parseArgs(argv) {
  const args = { candidate: false };
  for (const arg of argv) {
    if (arg === '--candidate') args.candidate = true;
    else if (arg.startsWith('--scenario=')) args.scenario = arg.slice('--scenario='.length);
  }
  return args;
}

function buildUserMessage(caseDef) {
  const todos = (caseDef.sampleTodos || []).map((t) => `- ${t}`).join('\n');
  return `Here is my current todo list:\n${todos}\n\nRespond following your system instructions exactly.`;
}

async function main() {
  const { scenario, candidate } = parseArgs(process.argv.slice(2));
  const validScenarios = ['baseline', 'model-drift', 'prompt-drift'];
  if (!scenario || !validScenarios.includes(scenario)) {
    throw new Error(`--scenario is required and must be one of: ${validScenarios.join(', ')}`);
  }

  const url = candidate ? process.env.DRIFT_FOUNDRY_CANDIDATE_URL : process.env.DRIFT_FOUNDRY_URL;
  const model = candidate ? process.env.DRIFT_FOUNDRY_CANDIDATE_MODEL : process.env.DRIFT_FOUNDRY_MODEL;

  if (!url) {
    const varName = candidate ? 'DRIFT_FOUNDRY_CANDIDATE_URL' : 'DRIFT_FOUNDRY_URL';
    throw new Error(
      `${varName} is not set. Refusing to guess a Foundry endpoint — set it to the ` +
        'complete invocation URL (including path and api-version) for the deployment ' +
        'you want to capture.',
    );
  }

  const cases = JSON.parse(readFileSync(path.join(DATA_DIR, 'cases.json'), 'utf-8')).cases;
  const simulate = JSON.parse(readFileSync(path.join(DATA_DIR, 'scenarios.simulate.json'), 'utf-8'));
  const scenarioPrompts = simulate.scenarios[scenario];

  console.log(`Capturing "${scenario}" from ${candidate ? 'CANDIDATE' : 'BASELINE'} endpoint: ${url}`);

  const capturedCases = {};
  for (const caseDef of cases) {
    const systemPromptText = scenarioPrompts[caseDef.id].systemPromptText;
    console.log(`  → calling case "${caseDef.id}"...`);
    const result = await callFoundry({
      url,
      model,
      systemPromptText,
      userMessage: buildUserMessage(caseDef),
    });
    capturedCases[caseDef.id] = result;
    console.log(`    done in ${result.latencyMs}ms (model=${result.modelId}@${result.modelVersion})`);
  }

  const pending = {
    version: 1,
    scenario,
    provenance: 'replay:captured-live',
    capturedAt: new Date().toISOString(),
    capturedFrom: url,
    note: `Captured live from ${candidate ? 'the candidate' : 'the baseline'} Foundry endpoint. ` +
      'Review with `npm run drift:update-baseline -- --scenario=' + scenario + '` before it replaces the approved fixture.',
    cases: capturedCases,
  };

  const pendingPath = path.join(DATA_DIR, 'replay', `${scenario}.pending.json`);
  writeFileSync(pendingPath, JSON.stringify(pending, null, 2) + '\n', 'utf-8');

  console.log(`\nWrote staged capture to ${path.relative(process.cwd(), pendingPath)}`);
  console.log(
    `Review it, then approve with: npm run drift:update-baseline -- --scenario=${scenario} --confirm`,
  );
}

main().catch((err) => {
  console.error(`\ndrift-capture failed: ${err.message}`);
  process.exitCode = 1;
});
