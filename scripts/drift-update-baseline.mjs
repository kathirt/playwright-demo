#!/usr/bin/env node
// @ts-check
/**
 * Review and deliberately approve a staged replay capture as the new
 * baseline fixture for a scenario. Requires --confirm to actually write —
 * without it, this is a safe dry run that only prints a before/after
 * evaluation summary.
 *
 * Usage:
 *   node scripts/drift-update-baseline.mjs --scenario=baseline              # dry run
 *   node scripts/drift-update-baseline.mjs --scenario=baseline --confirm    # writes the fixture
 *
 * Reads app/drift/data/replay/<scenario>.pending.json (written by
 * scripts/drift-capture.mjs) and, once approved, replaces
 * app/drift/data/replay/<scenario>.json with it.
 */
import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateScenario } from '../app/drift/evaluator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../app/drift/data');

function parseArgs(argv) {
  const args = { confirm: false };
  for (const arg of argv) {
    if (arg === '--confirm') args.confirm = true;
    else if (arg.startsWith('--scenario=')) args.scenario = arg.slice('--scenario='.length);
  }
  return args;
}

async function summarize(label, cases, thresholds, responses) {
  if (!responses) {
    console.log(`  ${label}: (none)`);
    return;
  }
  const results = await evaluateScenario(cases, responses, thresholds);
  for (const result of results) {
    console.log(`  ${label} / ${result.caseId}: ${result.overallPass ? 'PASS' : 'FAIL'} (model ${result.modelId}@${result.modelVersion})`);
  }
}

async function main() {
  const { scenario, confirm } = parseArgs(process.argv.slice(2));
  const validScenarios = ['baseline', 'model-drift', 'prompt-drift'];
  if (!scenario || !validScenarios.includes(scenario)) {
    throw new Error(`--scenario is required and must be one of: ${validScenarios.join(', ')}`);
  }

  const pendingPath = path.join(DATA_DIR, 'replay', `${scenario}.pending.json`);
  if (!existsSync(pendingPath)) {
    throw new Error(
      `No staged capture found at ${path.relative(process.cwd(), pendingPath)}. ` +
        `Run \`npm run drift:capture -- --scenario=${scenario}\` first.`,
    );
  }

  const cases = JSON.parse(readFileSync(path.join(DATA_DIR, 'cases.json'), 'utf-8')).cases;
  const thresholds = JSON.parse(readFileSync(path.join(DATA_DIR, 'thresholds.json'), 'utf-8'));
  const pending = JSON.parse(readFileSync(pendingPath, 'utf-8'));

  const approvedPath = path.join(DATA_DIR, 'replay', `${scenario}.json`);
  const current = existsSync(approvedPath) ? JSON.parse(readFileSync(approvedPath, 'utf-8')) : null;

  console.log(`Reviewing staged capture for scenario "${scenario}":`);
  console.log(`  provenance: ${pending.provenance}`);
  console.log(`  capturedAt: ${pending.capturedAt}`);
  console.log(`  capturedFrom: ${pending.capturedFrom}\n`);

  console.log('Evaluation summary (currently approved vs. staged capture):');
  await summarize('current ', cases, thresholds, current?.cases);
  await summarize('staged  ', cases, thresholds, pending.cases);

  if (!confirm) {
    console.log(
      `\nDRY RUN — no files were written. Re-run with --confirm to approve this as the new ` +
        `"${scenario}" replay fixture.`,
    );
    return;
  }

  writeFileSync(approvedPath, JSON.stringify(pending, null, 2) + '\n', 'utf-8');
  rmSync(pendingPath);

  console.log(`\nApproved. Wrote ${path.relative(process.cwd(), approvedPath)} and removed the staged capture.`);
}

main().catch((err) => {
  console.error(`\ndrift-update-baseline failed: ${err.message}`);
  process.exitCode = 1;
});
