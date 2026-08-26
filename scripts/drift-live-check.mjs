#!/usr/bin/env node
// @ts-check
/**
 * Run ONE live Foundry evaluation pass and print pass/fail immediately —
 * no fixture files are read or written. This is the "live" mode entry
 * point (`npm run test:drift:live`): useful during a live demo to prove the
 * harness really can call a real Foundry deployment, without touching the
 * versioned replay fixtures.
 *
 * This script is intentionally NOT part of `npm test`, `npm run test:drift`,
 * or the CI workflow — live calls must always be explicitly requested.
 *
 * Usage:
 *   node scripts/drift-live-check.mjs --scenario=baseline
 *   node scripts/drift-live-check.mjs --scenario=model-drift --candidate
 *
 * Required environment variables: see scripts/drift-capture.mjs.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { callFoundry } from './lib/foundry-client.mjs';
import { evaluateScenario } from '../app/drift/evaluator.js';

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
  const { scenario = 'baseline', candidate } = parseArgs(process.argv.slice(2));
  const url = candidate ? process.env.DRIFT_FOUNDRY_CANDIDATE_URL : process.env.DRIFT_FOUNDRY_URL;
  const model = candidate ? process.env.DRIFT_FOUNDRY_CANDIDATE_MODEL : process.env.DRIFT_FOUNDRY_MODEL;

  if (!url) {
    const varName = candidate ? 'DRIFT_FOUNDRY_CANDIDATE_URL' : 'DRIFT_FOUNDRY_URL';
    throw new Error(`${varName} is not set. Live mode requires a fully specified Foundry endpoint URL.`);
  }

  const cases = JSON.parse(readFileSync(path.join(DATA_DIR, 'cases.json'), 'utf-8')).cases;
  const thresholds = JSON.parse(readFileSync(path.join(DATA_DIR, 'thresholds.json'), 'utf-8'));
  const simulate = JSON.parse(readFileSync(path.join(DATA_DIR, 'scenarios.simulate.json'), 'utf-8'));
  const scenarioPrompts = simulate.scenarios[scenario];
  if (!scenarioPrompts) {
    throw new Error(`Unknown scenario "${scenario}". Expected one of: ${Object.keys(simulate.scenarios).join(', ')}`);
  }

  console.log(`LIVE MODE — calling real Foundry endpoint: ${url}\n`);

  const responses = {};
  for (const caseDef of cases) {
    const systemPromptText = scenarioPrompts[caseDef.id].systemPromptText;
    const result = await callFoundry({
      url,
      model,
      systemPromptText,
      userMessage: buildUserMessage(caseDef),
    });
    responses[caseDef.id] = result;
    console.log(`  called "${caseDef.id}" in ${result.latencyMs}ms → ${result.modelId}@${result.modelVersion}`);
  }

  const results = await evaluateScenario(cases, responses, thresholds);
  console.log('\nResults:');
  let overallPass = true;
  for (const result of results) {
    overallPass = overallPass && result.overallPass;
    console.log(`  ${result.caseId}: ${result.overallPass ? 'PASS' : 'FAIL'}`);
    for (const [key, metric] of Object.entries(result.metrics)) {
      console.log(`    - ${metric.label ?? key}: ${metric.pass ? 'pass' : 'FAIL'}`);
    }
  }

  console.log(`\nOverall: ${overallPass ? 'PASS' : 'FAIL'}`);
  process.exitCode = overallPass ? 0 : 1;
}

main().catch((err) => {
  console.error(`\ndrift-live-check failed: ${err.message}`);
  process.exitCode = 1;
});
