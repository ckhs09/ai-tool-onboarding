const { buildNewApiLinks } = require('./ccswitch-link');
const { NewApiClient } = require('./client');

class NewApiAdapter {
  constructor({ baseUrl, providerName = 'New API', homepage = null, defaultModels = {}, modelsPath = '/v1/models', fetchImpl = globalThis.fetch, timeoutMs = 15_000 }) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.providerName = providerName;
    this.homepage = homepage;
    this.defaultModels = defaultModels;
    this.modelsPath = modelsPath;
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  describe() {
    return {
      type: 'new-api',
      baseUrl: this.baseUrl,
      modelsPath: this.modelsPath,
      status: 'not-connected',
      note: 'Binding and import endpoints are intentionally left for the New API compatibility spike.',
    };
  }

  async validateApiKey(apiKey) {
    const client = new NewApiClient({ baseUrl: this.baseUrl, apiKey, modelsPath: this.modelsPath, fetchImpl: this.fetch, timeoutMs: this.timeoutMs });
    return client.validateApiKey();
  }

  resolveModels(availableModels = []) {
    const fallback = availableModels[0] || '';
    return {
      codex: this.defaultModels.codex || fallback,
      claude: this.defaultModels.claude || fallback,
    };
  }

  buildCcswitchLinks({ apiKey, models = this.defaultModels, availableModels = [] }) {
    const resolvedModels = Object.keys(models || {}).some((key) => models[key])
      ? models
      : this.resolveModels(availableModels);
    return buildNewApiLinks({
      providerName: this.providerName,
      baseUrl: this.baseUrl,
      apiKey,
      models: resolvedModels,
      homepage: this.homepage,
    });
  }

  async createBindingRequest() {
    throw new Error('New API browser binding is not implemented yet. Use API Key validation in the MVP.');
  }

  async exchangeBindingCode() {
    throw new Error('New API browser binding is not implemented yet. Use API Key validation in the MVP.');
  }
}

module.exports = { NewApiAdapter };

