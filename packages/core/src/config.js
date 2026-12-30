const fs = require('node:fs');
const path = require('node:path');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function isExampleSite(config) {
  const baseUrl = String(config?.provider?.baseUrl || '').trim().toLowerCase();
  return !baseUrl || baseUrl.includes('example.com');
}

function resolveSitePage(baseUrl, configuredUrl, fallbackPath) {
  const raw = String(configuredUrl || '').trim();
  try {
    const url = new URL(raw || fallbackPath, baseUrl);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('unsupported protocol');
    return url.toString();
  } catch {
    throw new Error(`站点引导地址无效：${raw || fallbackPath}`);
  }
}

function loadSiteConfig(projectRoot, options = {}) {
  const userConfigPath = options.userConfigPath || process.env.AI_TOOL_ONBOARDING_SITE_CONFIG;
  const candidates = [
    userConfigPath,
    process.resourcesPath ? path.join(process.resourcesPath, 'site.json') : null,
    process.resourcesPath ? path.join(process.resourcesPath, 'site.local.json') : null,
    path.join(projectRoot, 'config', 'site.local.json'),
    path.join(projectRoot, 'config', 'site.example.json'),
  ].filter(Boolean);
  const selectedPath = candidates.find((candidate) => fs.existsSync(candidate));
  if (!selectedPath) throw new Error('未找到站点配置。请提供 site.json 或 config/site.local.json。');
  const config = readJson(selectedPath);

  if (!config?.provider?.baseUrl) {
    throw new Error(`Missing provider.baseUrl in ${selectedPath}`);
  }
  if (options.requireRealSite && isExampleSite(config)) {
    throw new Error('当前发布包还没有配置真实中转站地址，请联系站长。');
  }
  if (options.requireSecureTransport) {
    let providerUrl;
    try { providerUrl = new URL(config.provider.baseUrl); } catch { throw new Error('中转站地址无效，请联系站长检查配置。'); }
    const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(providerUrl.hostname.toLowerCase());
    if (providerUrl.protocol !== 'https:' && !(providerUrl.protocol === 'http:' && local)) {
      throw new Error('发布配置中的中转站地址必须使用 HTTPS。');
    }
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
    onboarding: {
      registerUrl: resolveSitePage(config.provider.baseUrl, config.onboarding?.registerUrl, '/sign-up'),
      loginUrl: resolveSitePage(config.provider.baseUrl, config.onboarding?.loginUrl, '/sign-in'),
      keysUrl: resolveSitePage(config.provider.baseUrl, config.onboarding?.keysUrl, '/keys'),
      tutorialUrl: resolveSitePage(config.provider.baseUrl, config.onboarding?.tutorialUrl, '/tutorial/connect/'),
    },
    features: {
      ccswitch: config.features?.ccswitch !== false,
      codex: config.features?.codex !== false,
      claudeCode: config.features?.claudeCode !== false,
      manualApiKeyFallback: config.features?.manualApiKeyFallback !== false,
    },
    downloads: config.downloads || {},
  };
}

module.exports = { loadSiteConfig, isExampleSite, resolveSitePage };
