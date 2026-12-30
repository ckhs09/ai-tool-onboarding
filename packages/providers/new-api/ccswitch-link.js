/**
 * Build a CC Switch provider deep link.
 *
 * This module deliberately accepts a short-lived/user-scoped API key only at
 * call time. Callers must never persist the returned URL in logs or publish it.
 */
function buildCcswitchImportLink({
  app,
  name,
  endpoint,
  apiKey,
  model,
  apiFormat,
  homepage,
  extra = {},
}) {
  if (!['claude', 'codex', 'gemini', 'opencode'].includes(app)) {
    throw new Error(`Unsupported CC Switch app: ${app}`);
  }
  if (!name || !endpoint || !apiKey) {
    throw new Error('name, endpoint and apiKey are required');
  }
  if ((app === 'codex' || app === 'opencode') && !model) {
    throw new Error(`${app} imports require a model`);
  }

  const params = new URLSearchParams({
    resource: 'provider',
    app,
    name,
    endpoint,
    apiKey,
  });
  if (model) params.set('model', model);
  if (apiFormat) params.set('apiFormat', apiFormat);
  if (homepage) params.set('homepage', homepage);
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  return `ccswitch://v1/import?${params.toString()}`;
}

function buildNewApiLinks({ providerName, baseUrl, apiKey, models = {}, homepage }) {
  const normalized = baseUrl.replace(/\/$/, '');
  const links = {};
  if (Object.prototype.hasOwnProperty.call(models, 'claude')) {
    links.claude = buildCcswitchImportLink({
      app: 'claude',
      name: providerName,
      endpoint: normalized,
      apiKey,
      model: models.claude || undefined,
      apiFormat: 'anthropic',
      homepage,
    });
  }
  if (models.codex) {
    links.codex = buildCcswitchImportLink({
      app: 'codex',
      name: providerName,
      endpoint: normalized.endsWith('/v1') ? normalized : `${normalized}/v1`,
      apiKey,
      model: models.codex,
      apiFormat: 'openai_responses',
      homepage,
    });
  }
  return links;
}

module.exports = { buildCcswitchImportLink, buildNewApiLinks };
