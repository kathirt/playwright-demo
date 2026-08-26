// @ts-check
import { DefaultAzureCredential } from '@azure/identity';

/**
 * Minimal, explicit client for calling an Azure AI Foundry model endpoint
 * directly, used only by the opt-in "live" workflows (scripts/drift-capture.mjs
 * and scripts/drift-live-check.mjs). This module is never imported by the
 * default test suite — live calls must never run automatically.
 *
 * Design choices (deliberate, not oversights):
 *   - The endpoint URL (DRIFT_FOUNDRY_URL / DRIFT_FOUNDRY_CANDIDATE_URL) must
 *     be FULLY specified by the caller, including path and api-version. This
 *     module does not assume or hardcode any Foundry API path/version.
 *   - Auth uses @azure/identity's DefaultAzureCredential with token scope
 *     "https://ai.azure.com/.default" — the standard Azure AI Foundry
 *     data-plane scope. Locally this resolves via `az login`; in CI it would
 *     use OIDC federation, same pattern as playwright.service.config.ts.
 *   - Every failure throws an explicit, descriptive Error. There is no
 *     silent fallback to simulated/replay data — if a live call fails, the
 *     caller (and the presenter) needs to know immediately.
 */

const TOKEN_SCOPE = 'https://ai.azure.com/.default';

/**
 * @param {object} options
 * @param {string} options.url - Fully specified Foundry endpoint URL (path + api-version included).
 * @param {string} [options.model] - Optional model/deployment name to include in the request body.
 * @param {string} options.systemPromptText
 * @param {string} options.userMessage
 * @returns {Promise<{modelId: string, modelVersion: string, systemPromptText: string, responseText: string, responseJson: object|null, latencyMs: number, measured: true, provenance: 'live:foundry'}>}
 */
export async function callFoundry({ url, model, systemPromptText, userMessage }) {
  if (!url) {
    throw new Error(
      'callFoundry requires a fully specified endpoint URL. Set DRIFT_FOUNDRY_URL ' +
        '(or DRIFT_FOUNDRY_CANDIDATE_URL) to your Foundry deployment\'s complete ' +
        'invocation URL, including path and api-version — this module refuses to ' +
        'guess or hardcode one.',
    );
  }

  const credential = new DefaultAzureCredential();
  const tokenResponse = await credential.getToken(TOKEN_SCOPE);
  if (!tokenResponse?.token) {
    throw new Error(
      `Failed to acquire an Entra ID token for scope "${TOKEN_SCOPE}" via DefaultAzureCredential. ` +
        'Run `az login` locally, or configure OIDC federation in CI.',
    );
  }

  const requestBody = {
    ...(model ? { model } : {}),
    messages: [
      { role: 'system', content: systemPromptText },
      { role: 'user', content: userMessage },
    ],
  };

  const start = Date.now();
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenResponse.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });
  } catch (err) {
    throw new Error(`Foundry request to ${url} failed before receiving a response: ${err.message}`);
  }
  const latencyMs = Date.now() - start;

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '<unreadable body>');
    throw new Error(`Foundry call to ${url} failed: HTTP ${response.status} ${response.statusText} — ${errorBody}`);
  }

  const payload = await response.json();

  // Best-effort extraction of a chat-completions-shaped response. Adjust this
  // block (only this block) if your Foundry deployment's response shape
  // differs — it is intentionally isolated from the evaluator, which stays
  // response-shape agnostic.
  const responseText = payload?.choices?.[0]?.message?.content ?? payload?.output_text ?? payload?.content;

  if (typeof responseText !== 'string') {
    throw new Error(
      `Could not extract response text from the Foundry payload (checked choices[0].message.content, ` +
        `output_text, content). Top-level keys were: ${Object.keys(payload ?? {}).join(', ') || '<empty>'}`,
    );
  }

  let responseJson = null;
  try {
    responseJson = JSON.parse(responseText);
  } catch {
    // Left null on purpose: an unparsable response is an honest failure the
    // schema-conformance check should surface, not something to paper over.
    responseJson = null;
  }

  return {
    modelId: payload?.model ?? model ?? 'unknown',
    modelVersion: payload?.model_version ?? payload?.system_fingerprint ?? 'unknown',
    systemPromptText,
    responseText,
    responseJson,
    latencyMs,
    measured: true,
    provenance: 'live:foundry',
  };
}
