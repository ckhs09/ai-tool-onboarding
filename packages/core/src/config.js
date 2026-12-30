const fs = require('node:fs');
const path = require('node:path');

function loadSiteConfig(projectRoot) {
  const localPath = path.join(projectRoot, 'config', 'site.local.json');
  const examplePath = path.join(projectRoot, 'config', 'site.example.json');
  const selectedPath = fs.existsSync(localPath) ? localPath : examplePath;
  const config = JSON.parse(fs.readFileSync(selectedPath, 'utf8'));

  if (!config?.provider?.baseUrl) {
    throw new Error(`Missing provider.baseUrl in ${selectedPath}`);
  }

  return {
    source: selectedPath,
    brand: {
      name: config.brand?.name || 'AI Tool Onboarding',
      logo: config.brand?.logo || null,
      website: config.brand?.website || null,
      support: config.brand?.support || null,
    },
    provider: {
      type: config.provider.type || 'new-api',
      baseUrl: config.provider.baseUrl,
      modelsPath: config.provider.modelsPath || '/v1/models',
      defaultModels: config.provider.defaultModels || {},
    },
    features: {
      ccswitch: config.features?.ccswitch !== false,
      codex: config.features?.codex !== false,
      claudeCode: config.features?.claudeCode !== false,
      manualApiKeyFallback: config.features?.manualApiKeyFallback === true,
    },
    downloads: config.downloads || {},
  };
}

module.exports = { loadSiteConfig };



