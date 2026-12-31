const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('onboarding', {
  getConfig: () => ipcRenderer.invoke('app:get-config'),
  setProvider: (baseUrl) => ipcRenderer.invoke('app:set-provider', baseUrl),
  detectEnvironment: () => ipcRenderer.invoke('app:detect-environment'),
  buildPlan: (selectedTools) => ipcRenderer.invoke('app:build-plan', selectedTools),
  openInstallHelp: (tool) => ipcRenderer.invoke('app:open-install-help', tool),
  reviewPreparation: (tools) => ipcRenderer.invoke('app:review-preparation', tools),
  getProviderStatus: () => ipcRenderer.invoke('app:provider-status'),
  validateApiKey: (apiKey) => ipcRenderer.invoke('app:validate-api-key', apiKey),
  buildImportLinks: (apiKey, availableModels, selectedModels) => ipcRenderer.invoke('app:build-import-links', { apiKey, availableModels, selectedModels }),
  openCcswitchImport: (appId, apiKey, model) => ipcRenderer.invoke('app:open-ccswitch-import', { appId, apiKey, model }),
  openCcswitch: () => ipcRenderer.invoke('app:open-ccswitch'),
  healthCheck: (apiKey, selectedTools) => ipcRenderer.invoke('app:health-check', { apiKey, selectedTools }),
  executeInstallPlan: (selectedTools, changes) => ipcRenderer.invoke('app:execute-install-plan', { selectedTools, changes }),
  cancelInstall: () => ipcRenderer.invoke('app:cancel-install'),
  onInstallerStatus: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('installer:status', handler);
    return () => ipcRenderer.removeListener('installer:status', handler);
  },
  onInstallerProgress: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('installer:progress', handler);
    return () => ipcRenderer.removeListener('installer:progress', handler);
  },
  onInstallerOutput: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('installer:output', handler);
    return () => ipcRenderer.removeListener('installer:output', handler);
  },
  openProviderWebsite: () => ipcRenderer.invoke('app:open-provider-website'),
  openProviderPage: (page) => ipcRenderer.invoke('app:open-provider-page', page),
  openSupport: () => ipcRenderer.invoke('app:open-support'),
});
