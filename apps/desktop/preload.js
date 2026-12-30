const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('onboarding', {
  getConfig: () => ipcRenderer.invoke('app:get-config'),
  detectEnvironment: () => ipcRenderer.invoke('app:detect-environment'),
  buildPlan: (selectedTools) => ipcRenderer.invoke('app:build-plan', selectedTools),
  getProviderStatus: () => ipcRenderer.invoke('app:provider-status'),
  validateApiKey: (apiKey) => ipcRenderer.invoke('app:validate-api-key', apiKey),
  buildImportLinks: (apiKey, availableModels) => ipcRenderer.invoke('app:build-import-links', { apiKey, availableModels }),
  openCcswitchImport: (appId, apiKey, availableModels) => ipcRenderer.invoke('app:open-ccswitch-import', { appId, apiKey, availableModels }),
  openCcswitch: () => ipcRenderer.invoke('app:open-ccswitch'),
  healthCheck: (apiKey, selectedTools) => ipcRenderer.invoke('app:health-check', { apiKey, selectedTools }),
  executeInstallPlan: (selectedTools) => ipcRenderer.invoke('app:execute-install-plan', { selectedTools }),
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
  openSupport: () => ipcRenderer.invoke('app:open-support'),
});

