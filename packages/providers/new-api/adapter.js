const { buildNewApiLinks } = require('./ccswitch-link');
const { NewApiClient } = require('./client');

class NewApiAdapter {
  constructor({ baseUrl, providerName = 'New API', homepage = null, defaultModels = {}, modelsPath = '/v1/models', fetchImpl = globalThis.fetch, timeoutMs = 15_000, allowInsecureLocalhost = true }) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.providerName = providerName;
    this.homepage = homepage;
    this.defaultModels = defaultModels;
    this.modelsPath = modelsPath;
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.allowInsecureLocalhost = allowInsecureLocalhost;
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
    const client = new NewApiClient({
      baseUrl: this.baseUrl,
      apiKey,
      modelsPath: this.modelsPath,
      fetchImpl: this.fetch,
      timeoutMs: this.timeoutMs,
      allowInsecureLocalhost: this.allowInsecureLocalhost,
    });
    return client.validateApiKey();
  }

  resolveModels(availableModels = [], selectedModels = {}) {
    return {
      codex: selectedModels.codex || this.defaultModels.codex || (availableModels.length === 1 ? availableModels[0] : ''),
      claude: selectedModels.claude || this.defaultModels.claude || '',
    };
  }

  buildCcswitchLinks({ apiKey, models = {}, availableModels = [], selectedModels = {} }) {
    const resolvedModels = Object.keys(models || {}).some((key) => models[key])
      ? models
      : this.resolveModels(availableModels, selectedModels);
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
