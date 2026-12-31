const path = require('node:path');
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const {
  loadSiteConfig,
  detectEnvironment,
  verifyTool,
  buildPlan,
  executeInstallSequence,
  redactObject,
} = require('../../packages/core/src');
const { getPlatformCheck, checkInstallPrerequisites, reviewPreparation } = require('../../packages/core/src/preparation');
const { NewApiAdapter } = require('../../packages/providers/new-api/adapter');

let mainWindow;
let runtimeSiteConfig = null;
const installControllers = new Map();
const projectRoot = path.resolve(__dirname, '../..');

function getSiteConfig() {
  const userConfigPath = path.join(app.getPath('userData'), 'site.json');
  const baseConfig = loadSiteConfig(projectRoot, { userConfigPath, requireRealSite: app.isPackaged, requireSecureTransport: app.isPackaged });
  if (!runtimeSiteConfig) return baseConfig;
  return {
    ...baseConfig,
    ...runtimeSiteConfig,
    brand: { ...baseConfig.brand, ...runtimeSiteConfig.brand },
    provider: { ...baseConfig.provider, ...runtimeSiteConfig.provider },
    onboarding: { ...baseConfig.onboarding, ...runtimeSiteConfig.onboarding },
  };
}

function normalizeProviderUrl(value) {
  if (typeof value !== 'string' || value.trim().length === 0) throw new Error('请填写 AI 服务网站地址。');
  let url;
  try { url = new URL(value.trim()); } catch { throw new Error('网址格式不对，请填写完整网址，例如 https://api.example.com'); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) throw new Error('只支持 http:// 或 https:// 开头的网址。');
  const loopback = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if (app.isPackaged && url.protocol !== 'https:' && !loopback) throw new Error('正式版本只接受 HTTPS 网址。');
  url.search = '';
  url.hash = '';
  return url.toString().replace(/\/$/, '');
}

function buildRuntimeSiteConfig(rawUrl) {
  const baseUrl = normalizeProviderUrl(rawUrl);
  const parsed = new URL(baseUrl);
  const name = parsed.hostname;
  const pathFor = (suffix) => `${baseUrl}${suffix}`;
  const baseConfig = getSiteConfig();
  return {
    brand: { name, website: baseUrl, support: baseUrl },
    provider: { type: 'new-api', baseUrl, modelsPath: '/v1/models', defaultModels: baseConfig.provider.defaultModels || {} },
    onboarding: { registerUrl: pathFor('/sign-up'), loginUrl: pathFor('/sign-in'), keysUrl: pathFor('/keys'), tutorialUrl: '' },
  };
}

function normalizeSelectedTools(value) {
  if (!Array.isArray(value)) throw new Error('工具选择无效。');
  const allowed = new Set(['codex', 'claude-code']);
  const tools = [...new Set(value.map((item) => String(item).trim()))];
  if (tools.some((tool) => !allowed.has(tool))) throw new Error('包含不支持的工具。');
  return tools;
}

function normalizeModels(value) {
  if (!Array.isArray(value)) throw new Error('模型列表无效。');
  if (value.some((item) => typeof item !== 'string')) throw new Error('模型列表格式无效。');
  return value.map((item) => item.trim()).filter(Boolean).slice(0, 100);
}

function normalizeSelectedModels(value) {
  if (value == null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('工具模型选择无效。');
  const allowed = new Set(['codex', 'claude']);
  const result = {};
  for (const [appId, model] of Object.entries(value)) {
    if (!allowed.has(appId)) throw new Error('包含不支持的模型配置。');
    if (model == null || model === '') continue;
    if (typeof model !== 'string' || model.trim().length > 200) throw new Error('模型名称无效。');
    result[appId] = model.trim();
  }
  return result;
}

function normalizeIpcPayload(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('请求参数无效。');
  return value;
}

function sendInstallerEvent(sender, channel, payload) {
  if (!sender.isDestroyed()) sender.send(channel, payload);
}

function normalizeApiKey(value) {
  if (typeof value !== 'string' || value.trim().length < 8) throw new Error('API Key 太短或为空。');
  return value.trim();
}

function getAdapter() {
  const config = getSiteConfig();
  return {
    config,
    adapter: new NewApiAdapter({
      baseUrl: config.provider.baseUrl,
      providerName: config.brand.name,
      homepage: config.brand.website,
      defaultModels: config.provider.defaultModels,
      modelsPath: config.provider.modelsPath,
      allowInsecureLocalhost: !app.isPackaged,
    }),
  };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 780,
    minHeight: 600,
    backgroundColor: '#f6f7fb',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

ipcMain.handle('app:set-provider', (_event, rawUrl) => {
  runtimeSiteConfig = buildRuntimeSiteConfig(rawUrl);
  const config = getSiteConfig();
  return {
    brand: config.brand,
    provider: { type: config.provider.type, baseUrl: config.provider.baseUrl, modelsPath: config.provider.modelsPath, defaultModels: config.provider.defaultModels },
    onboarding: config.onboarding,
  };
});

ipcMain.handle('app:get-config', () => {
  const config = getSiteConfig();
  return {
    brand: config.brand,
    provider: { type: config.provider.type, baseUrl: config.provider.baseUrl, modelsPath: config.provider.modelsPath, defaultModels: config.provider.defaultModels },
    onboarding: config.onboarding,
    features: config.features,
    platform: { name: process.platform, arch: process.arch, supported: getPlatformCheck().state === 'ready' },
  };
});

ipcMain.handle('app:detect-environment', async () => detectEnvironment());

ipcMain.handle('app:build-plan', (_event, selectedTools) => {
  const config = getSiteConfig();
  return buildPlan({ selectedTools: normalizeSelectedTools(selectedTools), features: config.features });
});

const installDestination = () => path.join(app.getPath('temp'), 'ai-tool-onboarding');

ipcMain.handle('app:review-preparation', (_event, tools) => reviewPreparation({
  selectedTools: normalizeSelectedTools(tools), config: getSiteConfig(), destinationDir: installDestination(),
}));

ipcMain.handle('app:open-install-help', async (_event, toolId) => {
  const urls = new Map([
    ['ccswitch', 'https://github.com/farion1231/cc-switch/releases'],
    ['codex', 'https://developers.openai.com/codex/cli/'],
    ['claude-code', 'https://code.claude.com/docs/en/setup'],
  ]);
  if (!urls.has(toolId)) throw new Error('未知的工具说明。');
  await shell.openExternal(urls.get(toolId));
});

ipcMain.handle('app:provider-status', () => getAdapter().adapter.describe());

function assertManualApiKeyFallbackEnabled() {
  if (getSiteConfig().features?.manualApiKeyFallback === false) {
    throw new Error('当前站点未开放备用密钥方式，请使用中转站页面的官方 CC Switch 导入。');
  }
}

ipcMain.handle('app:validate-api-key', async (_event, apiKey) => {
  assertManualApiKeyFallbackEnabled();
  const { adapter } = getAdapter();
  const result = await adapter.validateApiKey(normalizeApiKey(apiKey));
  return { ok: result.ok, modelCount: result.models.length, models: result.models.slice(0, 100) };
});

ipcMain.handle('app:build-import-links', (_event, rawPayload) => {
  assertManualApiKeyFallbackEnabled();
  const { apiKey, availableModels = [], selectedModels = {} } = normalizeIpcPayload(rawPayload);
  return getAdapter().adapter.buildCcswitchLinks({
    apiKey: normalizeApiKey(apiKey),
    availableModels: normalizeModels(availableModels),
    selectedModels: normalizeSelectedModels(selectedModels),
  });
});

ipcMain.handle('app:execute-install-plan', async (event, rawPayload) => {
  const { selectedTools = [], changes } = normalizeIpcPayload(rawPayload);
  const tools = normalizeSelectedTools(selectedTools);
  const allowed = new Set(['ccswitch', ...tools]);
  if (!Array.isArray(changes) || changes.length === 0 || changes.some((item) => !allowed.has(item?.toolId) || !['missing', 'repair'].includes(item?.state))) {
    throw new Error('没有明确授权的安装或修复项目，请重新检查。');
  }
  const senderId = event.sender.id;
  if (installControllers.has(senderId)) throw new Error('安装任务已经在运行，请等待当前任务结束。');
  const config = getSiteConfig();
  const controller = new AbortController();
  const sender = event.sender;
  const abortOnDestroy = () => controller.abort();
  installControllers.set(senderId, controller);
  sender.once('destroyed', abortOnDestroy);
  const destinationDir = installDestination();
  try {
    const outcome = await executeInstallSequence({
      selectedTools: tools,
      approvedChanges: new Map(changes.map(({ toolId, state }) => [toolId, state])),
      checkBeforeInstall: async (toolId) => {
        const check = await checkInstallPrerequisites([toolId], { destinationDir });
        if (check.state !== 'ready') throw new Error(check.detail);
      },
      signal: controller.signal,
      config,
      destinationDir,
      onStatus: (payload) => sendInstallerEvent(sender, 'installer:status', payload),
      onProgress: (payload) => sendInstallerEvent(sender, 'installer:progress', payload),
      onOutput: (payload) => sendInstallerEvent(sender, 'installer:output', payload),
    });
    return outcome.results;
  } finally {
    sender.removeListener('destroyed', abortOnDestroy);
    installControllers.delete(senderId);
  }
});

ipcMain.handle('app:cancel-install', (event) => {
  const controller = installControllers.get(event.sender.id);
  if (!controller) return false;
  controller.abort();
  return true;
});

ipcMain.handle('app:open-ccswitch', async () => {
  const environment = await detectEnvironment();
  const detection = environment.tools?.ccswitch;
  if (!detection?.found || !detection.path) throw new Error('还没有检测到 CC Switch，请先完成安装。');
  if (detection.protocolRegistered === false || detection.protocolMatches === false) throw new Error('CC Switch 的 ccswitch:// 协议未正确注册，请重新安装 CC Switch。');
  const error = await shell.openPath(detection.path);
  if (error) throw new Error(`无法打开 CC Switch：${error}`);
  return { opened: true, path: detection.path };
});

ipcMain.handle('app:open-ccswitch-import', async (_event, rawPayload) => {
  assertManualApiKeyFallbackEnabled();
  const { appId, apiKey, model } = normalizeIpcPayload(rawPayload);
  if (!['codex', 'claude'].includes(appId)) throw new Error('不支持的工具导入类型。');
  const environment = await detectEnvironment();
  if (!environment.tools?.ccswitch?.found) throw new Error('还没有检测到 CC Switch，请先完成安装。');
  if (environment.tools.ccswitch.protocolRegistered === false || environment.tools.ccswitch.protocolMatches === false) throw new Error('CC Switch 的 ccswitch:// 协议未正确注册，请重新安装 CC Switch。');
  if (appId === 'codex' && (typeof model !== 'string' || !model.trim())) throw new Error('请先为 Codex 选择模型。');
  const links = getAdapter().adapter.buildCcswitchLinks({ apiKey: normalizeApiKey(apiKey), models: { [appId]: typeof model === 'string' ? model.trim() : undefined } });
  const link = links[appId];
  if (!link) throw new Error(`没有可用于 ${appId} 的模型配置，请先在中转站启用对应模型。`);
  await shell.openExternal(link);
  return { opened: true, appId, requiresUserConfirmation: true };
});

ipcMain.handle('app:health-check', async (_event, rawPayload) => {
  const { apiKey, selectedTools = [] } = normalizeIpcPayload(rawPayload);
  const config = getSiteConfig();
  const { adapter } = getAdapter();
  const provider = await adapter.validateApiKey(normalizeApiKey(apiKey));
  const environment = await detectEnvironment();
  const requiredTools = [
    ...(config.features.ccswitch !== false ? ['ccswitch'] : []),
    ...normalizeSelectedTools(selectedTools),
  ];
  const tools = {};
  for (const toolId of [...new Set(requiredTools)]) tools[toolId] = await verifyTool(toolId, environment);
  const environmentOk = provider.ok && Object.values(tools).every((item) => item.ok);
  const requiresCcswitchConfirmation = config.features.ccswitch !== false;
  return {
    ok: environmentOk && !requiresCcswitchConfirmation,
    environmentOk,
    configurationVerified: false,
    requiresCcswitchConfirmation,
    provider: { ok: provider.ok, modelCount: provider.models.length },
    tools,
  };
});

ipcMain.handle('app:open-provider-website', async () => {
  const config = getSiteConfig();
  const url = config.brand.website || config.provider.baseUrl;
  if (!url) return false;
  await shell.openExternal(url);
  return true;
});

ipcMain.handle('app:open-provider-page', async (_event, page) => {
  const config = getSiteConfig();
  const allowedPages = new Set(['registerUrl', 'loginUrl', 'keysUrl', 'tutorialUrl']);
  if (!allowedPages.has(page)) throw new Error('站点引导页面无效。');
  const url = config.onboarding?.[page];
  if (!url) throw new Error('站点还没有配置这个引导页面，请联系站长。');
  await shell.openExternal(url);
  return { opened: true, page };
});

ipcMain.handle('app:open-support', async () => {
  const config = getSiteConfig();
  if (config.brand.support) await shell.openExternal(config.brand.support);
  return Boolean(config.brand.support);
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  for (const controller of installControllers.values()) controller.abort();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

process.on('uncaughtException', (error) => {
  console.error(JSON.stringify(redactObject({ message: error.message, stack: error.stack })));
});
