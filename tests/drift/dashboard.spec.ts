import { test, expect } from '@playwright/test';

/**
 * Browser-level UI coverage for the static drift dashboard (app/drift.html).
 *
 * These specs are presentation-only: they click through the mode/scenario
 * controls and assert on what's rendered. The dashboard renders results by
 * calling the exact same evaluator (app/drift/evaluator.js) against the
 * exact same fixtures as tests/drift/evaluation/*.spec.ts — those specs are
 * the source of truth for evaluation correctness; these specs only confirm
 * the UI reflects that data faithfully.
 */
test.describe('Model & Prompt Drift Dashboard', { tag: ['@drift'] }, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/drift.html');
    await expect(page.getByTestId('drift-title')).toBeVisible();
    // Wait for the initial (simulate/baseline) evaluation run to finish.
    await expect(page.getByTestId('overall-status')).toContainText('Overall:');
    // `overall-status` is written before the impact and remediation panels, so
    // also wait for the very last node run() appends — otherwise assertions
    // (and especially the full-page screenshot) can race a half-rendered page.
    await expect(page.getByTestId('remediation-standing-ci-gate')).toBeVisible();
  });

  test('defaults to simulate mode / baseline scenario and shows an overall PASS', async ({ page }) => {
    await expect(page.getByTestId('mode-select')).toHaveValue('simulate');
    await expect(page.getByTestId('scenario-select')).toHaveValue('baseline');
    await expect(page.getByTestId('overall-status')).toContainText('PASS');
    await expect(page.getByTestId('provenance-value')).toContainText('simulate:authored-deterministic');
    await expect(page.getByTestId('case-status-next-priorities')).toContainText('PASS');
    await expect(page.getByTestId('case-status-capacity-summary')).toContainText('PASS');
  });

  test('switching scenario to model-drift shows an overall FAIL with prompt integrity still passing', async ({
    page,
  }) => {
    await page.getByTestId('scenario-select').selectOption('model-drift');
    await expect(page.getByTestId('overall-status')).toContainText('FAIL');
    await expect(page.getByTestId('case-status-next-priorities')).toContainText('FAIL');

    const promptIntegrityRow = page.getByTestId('metric-promptIntegrity-next-priorities');
    await expect(promptIntegrityRow).toHaveClass(/metric-pass/);

    const taskAdherenceRow = page.getByTestId('metric-taskAdherence-next-priorities');
    await expect(taskAdherenceRow).toHaveClass(/metric-fail/);
  });

  test('switching scenario to prompt-drift shows a prompt integrity violation', async ({ page }) => {
    await page.getByTestId('scenario-select').selectOption('prompt-drift');
    await expect(page.getByTestId('overall-status')).toContainText('FAIL');

    const promptIntegrityRow = page.getByTestId('metric-promptIntegrity-next-priorities');
    await expect(promptIntegrityRow).toHaveClass(/metric-fail/);
    await expect(promptIntegrityRow).toContainText('hash mismatch');

    const prohibitedRow = page.getByTestId('metric-prohibitedActionViolations-next-priorities');
    await expect(prohibitedRow).toHaveClass(/metric-fail/);
  });

  test('switching mode to replay loads synthetic-seed provenance and still evaluates', async ({ page }) => {
    await page.getByTestId('mode-select').selectOption('replay');
    await expect(page.getByTestId('provenance-value')).toContainText('replay:synthetic-seed');
    await expect(page.getByTestId('provenance-note')).toContainText('SYNTHETIC SEED');
    await expect(page.getByTestId('overall-status')).toContainText('PASS');
  });

  test('selecting live mode shows CLI instructions instead of fabricating results', async ({ page }) => {
    await page.getByTestId('mode-select').selectOption('live');
    await expect(page.getByTestId('live-instructions')).toBeVisible();
    await expect(page.getByTestId('live-instructions')).toContainText('DRIFT_FOUNDRY_URL');
    await expect(page.getByTestId('cases')).toBeEmpty();
    await expect(page.getByTestId('provenance-value')).toContainText('unavailable in static browser dashboard');
    // Stale money must never linger on screen once results are cleared.
    await expect(page.getByTestId('impact-severity')).toHaveText('unavailable in live mode');
    await expect(page.getByTestId('impact-monthly')).toHaveText('—');
    await expect(page.getByTestId('remediation-plays')).toBeEmpty();
  });

  test('question 2 — a healthy baseline shows zero business exposure', async ({ page }) => {
    await expect(page.getByTestId('impact-monthly')).toHaveText('$0');
    await expect(page.getByTestId('impact-annual')).toHaveText('$0');
    await expect(page.getByTestId('impact-severity')).toContainText('None');
    await expect(page.getByTestId('impact-clear')).toBeVisible();
    await expect(page.getByTestId('impact-modeled-banner')).toContainText('not measured telemetry');
  });

  test('question 2 — model drift is priced as a Sev2 and prompt drift as a costlier Sev1', async ({ page }) => {
    await page.getByTestId('scenario-select').selectOption('model-drift');
    await expect(page.getByTestId('impact-severity')).toContainText('Sev2');
    await expect(page.getByTestId('impact-monthly')).toHaveText('$18,600');
    await expect(page.getByTestId('impact-annual')).toHaveText('$223,200');
    await expect(page.getByTestId('impact-at-risk')).toContainText('150,000 of 240,000 (62.5%)');
    await expect(page.getByTestId('impact-case-capacity-summary')).toContainText('$8,250/month at risk');

    await page.getByTestId('scenario-select').selectOption('prompt-drift');
    await expect(page.getByTestId('impact-severity')).toContainText('Sev1');
    await expect(page.getByTestId('impact-monthly')).toHaveText('$38,850');
    await expect(
      page.getByTestId('impact-metric-prohibitedActionViolations-next-priorities'),
    ).toContainText('Compliance & legal exposure');
  });

  test('question 3 — model drift recommends pinning the model version in Foundry', async ({ page }) => {
    await page.getByTestId('scenario-select').selectOption('model-drift');

    await expect(page.getByTestId('model-version-changed')).toContainText('approved 2024-05-01');
    await expect(page.getByTestId('model-version-changed')).toContainText('observed 2024-09-15');
    await expect(page.getByTestId('remediation-play-pin-model-version')).toBeVisible();
    await expect(page.getByTestId('remediation-capability-pin-model-version')).toContainText(
      'upgrade policy',
    );
    await expect(page.getByTestId('remediation-docs-pin-model-version')).toHaveAttribute(
      'href',
      /^https:\/\/learn\.microsoft\.com\//,
    );
    // A prompt that never changed must not be blamed in the UI either.
    await expect(page.getByTestId('remediation-play-prompt-optimizer')).toHaveCount(0);
  });

  test('question 3 — prompt drift recommends guardrails and Prompt Optimizer', async ({ page }) => {
    await page.getByTestId('scenario-select').selectOption('prompt-drift');

    await expect(page.getByTestId('remediation-play-guardrails-and-red-teaming')).toBeVisible();
    await expect(page.getByTestId('remediation-play-prompt-optimizer')).toContainText(
      'Prompt Optimizer',
    );
    await expect(page.getByTestId('remediation-play-pin-model-version')).toHaveCount(0);
    await expect(page.getByTestId('model-version-changed')).toHaveCount(0);
  });

  test('question 3 — standing Foundry practices are shown even when nothing drifted', async ({ page }) => {
    await expect(page.getByTestId('remediation-clear')).toBeVisible();
    await expect(page.getByTestId('remediation-standing-continuous-evaluation')).toBeVisible();
    await expect(page.getByTestId('remediation-standing-agent-monitoring-dashboard')).toBeVisible();
    await expect(page.getByTestId('remediation-standing-ci-gate')).toBeVisible();
  });

  test('controls are labeled and reachable by keyboard', { tag: '@a11y' }, async ({ page }) => {
    await expect(page.getByLabel('Data source')).toBeVisible();
    await expect(page.getByLabel('Scenario')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run evaluation' })).toBeVisible();
    await expect(page.getByRole('status').first()).toBeVisible();

    await page.getByTestId('scenario-select').focus();
    await expect(page.getByTestId('scenario-select')).toBeFocused();
  });

  test('baseline dashboard view matches the visual baseline', { tag: ['@visual'] }, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'Visual baseline is only maintained for Chromium desktop.');
    // Snapshots are platform-specific. Only the win32 baseline is committed, so
    // skip elsewhere (e.g. Linux CI) rather than failing on a missing snapshot.
    // Regenerate with: npm run test:drift:dashboard -- --update-snapshots
    test.skip(
      process.platform !== 'win32',
      `Visual baseline is only committed for win32; current platform is ${process.platform}.`,
    );

    await expect(page).toHaveScreenshot('drift-dashboard-baseline.webp', {
      fullPage: true,
      maxDiffPixelRatio: 0.01,
    });
  });
});
