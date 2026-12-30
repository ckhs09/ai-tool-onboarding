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
const { NewApiAdapter } = require('../../packages/providers/new-api/adapter');

let mainWindow;
const projectRoot = path.resolve(__dirname, '../..');

function getSiteConfig() {
  const userConfigPath = path.join(app.getPath('userData'), 'site.json');
  return loadSiteConfig(projectRoot, { userConfigPath, requireRealSite: app.isPackaged });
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
  return value.filter((item) => typeof item === 'string').map((item) => item.trim()).filter(Boolean).slice(0, 100);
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
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

ipcMain.handle('app:get-config', () => {
  const config = getSiteConfig();
  return {
    brand: config.brand,
    provider: { type: config.provider.type, baseUrl: config.provider.baseUrl, modelsPath: config.provider.modelsPath },
    features: config.features,
  };
});

ipcMain.handle('app:detect-environment', async () => detectEnvironment());

ipcMain.handle('app:build-plan', (_event, selectedTools) => {
  const config = getSiteConfig();
  return buildPlan({ selectedTools: normalizeSelectedTools(selectedTools), features: config.features });
});

ipcMain.handle('app:provider-status', () => getAdapter().adapter.describe());

ipcMain.handle('app:validate-api-key', async (_event, apiKey) => {
  const { adapter } = getAdapter();
  const result = await adapter.validateApiKey(normalizeApiKey(apiKey));
  return { ok: result.ok, modelCount: result.models.length, models: result.models.slice(0, 100) };
});

ipcMain.handle('app:build-import-links', (_event, { apiKey, availableModels = [] }) => {
  return getAdapter().adapter.buildCcswitchLinks({ apiKey: normalizeApiKey(apiKey), availableModels: normalizeModels(availableModels) });
});

ipcMain.handle('app:execute-install-plan', async (event, { selectedTools = [] }) => {
  const config = getSiteConfig();
  const destinationDir = path.join(app.getPath('temp'), 'ai-tool-onboarding');
  const outcome = await executeInstallSequence({
    selectedTools: normalizeSelectedTools(selectedTools),
    config,
    destinationDir,
    onStatus: (payload) => event.sender.send('installer:status', payload),
    onProgress: (payload) => event.sender.send('installer:progress', payload),
    onOutput: (payload) => event.sender.send('installer:output', payload),
  });
  return outcome.results;
});

ipcMain.handle('app:open-ccswitch', async () => {
  const environment = await detectEnvironment();
  const detection = environment.tools?.ccswitch;
  if (!detection?.found || !detection.path) throw new Error('还没有检测到 CC Switch，请先完成安装。');
  if (detection.protocolRegistered === false) throw new Error('CC Switch 的 ccswitch:// 协议未注册，请重新安装 CC Switch。');
  const error = await shell.openPath(detection.path);
  if (error) throw new Error(`无法打开 CC Switch：${error}`);
  return { opened: true, path: detection.path };
});

ipcMain.handle('app:open-ccswitch-import', async (_event, { appId, apiKey, availableModels = [] }) => {
  if (!['codex', 'claude'].includes(appId)) throw new Error('不支持的工具导入类型。');
  const environment = await detectEnvironment();
  if (!environment.tools?.ccswitch?.found) throw new Error('还没有检测到 CC Switch，请先完成安装。');
  if (environment.tools.ccswitch.protocolRegistered === false) throw new Error('CC Switch 的 ccswitch:// 协议未注册，请重新安装 CC Switch。');
  const links = getAdapter().adapter.buildCcswitchLinks({ apiKey: normalizeApiKey(apiKey), availableModels: normalizeModels(availableModels) });
  const link = links[appId];
  if (!link) throw new Error(`没有可用于 ${appId} 的模型配置，请先在中转站启用对应模型。`);
  await shell.openExternal(link);
  return { opened: true, appId, requiresUserConfirmation: true };
});

ipcMain.handle('app:health-check', async (_event, { apiKey, selectedTools = [] }) => {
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
  return {
    ok: provider.ok && Object.values(tools).every((item) => item.ok),
    configurationVerified: false,
    requiresCcswitchConfirmation: config.features.ccswitch !== false,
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

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

process.on('uncaughtException', (error) => {
  console.error(JSON.stringify(redactObject({ message: error.message, stack: error.stack })));
});
