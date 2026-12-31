const steps = ['welcome', 'connection', 'checking', 'plan', 'done'];
let selectedTools = [];
let apiKey = '';
let connectionResult = null;
let installerStatuses = new Map();
let selectedModels = {};
let siteConfig = null;
let activeSiteConfig = null;
let importStates = new Map();
let installationRunning = false;
let cancellationRequested = false;
let manualCredentialMode = false;
let providerPageOpened = false;
let officialImportConfirmed = false;
let flowState = null;
let manualApiKeyFallbackEnabled = true;

function showStep(name) {
  for (const step of steps) document.querySelector(`[data-step="${step}"]`).classList.toggle('hidden', step !== name);
}

function showConnectionStage(stage) {
  for (const name of ['provider', 'account', 'key', 'import']) {
    document.getElementById(`${name}-stage`)?.classList.toggle('hidden', name !== stage);
  }
}

function resetConnectionGuide() {
  showConnectionStage('provider');
  document.getElementById('provider-stage')?.classList.remove('hidden');
  document.getElementById('account-stage')?.classList.add('hidden');
  const readyButton = document.getElementById('account-ready-button');
  if (readyButton) {
    readyButton.hidden = true;
    readyButton.textContent = '我已注册或登录，下一步';
  }
  const returnButton = document.getElementById('return-from-provider-button');
  if (returnButton) returnButton.hidden = true;
  const keyReadyButton = document.getElementById('key-ready-button');
  if (keyReadyButton) keyReadyButton.hidden = true;
}

function providerDisplayName() {
  return activeSiteConfig?.brand?.name || siteConfig?.brand?.name || 'AI 服务网站';
}

function providerBaseUrl() {
  return activeSiteConfig?.provider?.baseUrl || siteConfig?.provider?.baseUrl || '';
}

function renderProviderPreview() {
  const input = document.getElementById('provider-url');
  const preview = document.getElementById('provider-preview');
  if (!input || !preview) return;
  try {
    const url = new URL(input.value.trim());
    preview.textContent = `将使用：${url.hostname}`;
    preview.className = 'provider-preview valid';
  } catch {
    preview.textContent = '请输入以 http:// 或 https:// 开头的网址';
    preview.className = 'provider-preview invalid';
  }
}

async function useProviderSite() {
  const input = document.getElementById('provider-url');
  const status = document.getElementById('connection-status');
  const raw = input?.value.trim() || '';
  let url;
  try {
    url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) throw new Error();
  } catch {
    status.textContent = '网址格式不对，请填写完整网址，例如 https://api.example.com';
    status.className = 'status-line error';
    input?.focus();
    return false;
  }
  try {
    const selected = await window.onboarding.setProvider(raw);
    activeSiteConfig = { ...siteConfig, ...selected, brand: { ...siteConfig.brand, ...selected.brand }, provider: { ...siteConfig.provider, ...selected.provider }, onboarding: { ...siteConfig.onboarding, ...selected.onboarding } };
    document.getElementById('provider-stage')?.classList.add('hidden');
    document.getElementById('account-stage')?.classList.remove('hidden');
    status.textContent = `已选择 ${providerDisplayName()}。现在先注册或登录。`;
    status.className = 'status-line';
    return true;
  } catch (error) {
    status.textContent = error.message || '这个网址无法使用，请检查后重试。';
    status.className = 'status-line error';
    return false;
  }
}

function statusLabel(status) {
  return ({ running: '进行中', succeeded: '已完成', skipped: '已安装', failed: '失败', cancelled: '已取消' }[status] || '等待');
}

function renderPlan(plan) {
  const container = document.getElementById('plan');
  container.replaceChildren();
  plan.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'plan-row';
    row.dataset.planId = item.toolId || item.id;
    const number = document.createElement('span');
    number.className = 'plan-index';
    number.textContent = String(index + 1);
    const label = document.createElement('span');
    label.textContent = item.label;
    const pill = document.createElement('span');
    const status = installerStatuses.get(item.toolId || item.id);
    pill.className = `pill ${status?.status || ''}`;
    pill.textContent = statusLabel(status?.status);
    row.append(number, label, pill);
    container.appendChild(row);
  });
}

function updatePlanStatus(payload) {
  installerStatuses.set(payload.toolId, payload);
  const row = document.querySelector(`[data-plan-id="${CSS.escape(payload.toolId)}"]`);
  if (!row) return;
  const pill = row.querySelector('.pill');
  pill.textContent = statusLabel(payload.status);
  pill.className = `pill ${payload.status || ''}`;
}

function clearManualCredentials() {
  apiKey = '';
  connectionResult = null;
  manualCredentialMode = false;
  selectedModels = {};
  const input = document.getElementById('api-key');
  if (input) input.value = '';
  document.getElementById('model-selection')?.replaceChildren();
}

function renderEnvironment(environment) {
  const safe = environment || {};
  const tools = safe.tools || {};
  const selected = ['ccswitch', ...selectedTools.filter((toolId) => toolId !== 'ccswitch')];
  const labels = { ccswitch: 'CC Switch', codex: 'Codex', 'claude-code': 'Claude Code' };
  const rows = selected.map((toolId) => [
    labels[toolId] || toolId,
    tools[toolId]?.found ? '已经安装，会自动跳过' : '需要准备',
  ]);
  const container = document.getElementById('environment');
  container.replaceChildren();
  for (const [labelText, valueText] of rows) {
    const row = document.createElement('div');
    row.className = 'env-row';
    const label = document.createElement('span');
    label.textContent = labelText;
    const value = document.createElement('strong');
    value.textContent = valueText;
    row.append(label, value);
    container.appendChild(row);
  }
}


function renderModelSelection() {
  const container = document.getElementById('model-selection');
  container.replaceChildren();
  const models = connectionResult?.models || [];
  if (models.length === 0) return;
  const heading = document.createElement('p');
  heading.className = 'muted';
  heading.textContent = '请选择每个工具实际使用的模型。不会再自动把模型列表第一个静默分配给所有工具。';
  container.appendChild(heading);
  for (const tool of selectedTools) {
    const appId = appIdForTool(tool);
    const row = document.createElement('label');
    row.className = 'model-row';
    const title = document.createElement('span');
    title.textContent = tool === 'codex' ? 'Codex 模型' : 'Claude Code 模型';
    const select = document.createElement('select');
    select.className = 'text-input model-select';
    select.dataset.appId = appId;
    const configured = siteConfig?.provider?.defaultModels?.[appId];
    const preferred = configured && models.includes(configured) ? configured : (appId === 'codex' && models.length === 1 ? models[0] : '');
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = appId === 'claude' ? '不指定（使用 Claude Code 默认模型）' : '请选择模型';
    select.appendChild(placeholder);
    for (const model of models) {
      const option = document.createElement('option');
      option.value = model;
      option.textContent = model;
      option.selected = model === preferred;
      select.appendChild(option);
    }
    selectedModels[appId] = preferred;
    select.addEventListener('change', () => { selectedModels[appId] = select.value; });
    row.append(title, select);
    container.appendChild(row);
  }
}

function validateSelectedModels() {
  const missing = selectedTools.find((tool) => appIdForTool(tool) === 'codex' && !selectedModels[appIdForTool(tool)]);
  if (missing) {
    const label = missing === 'codex' ? 'Codex' : 'Claude Code';
    alert(`请先为 ${label} 选择模型。`);
    return false;
  }
  return true;
}

function appIdForTool(tool) {
  return tool === 'claude-code' ? 'claude' : tool;
}

function renderSelectedToolsSummary() {
  const container = document.getElementById('selected-tools-summary');
  if (!container) return;
  container.replaceChildren();
  const heading = document.createElement('strong');
  heading.textContent = '本次要配置：';
  const names = selectedTools.map((tool) => tool === 'codex' ? 'Codex' : 'Claude Code');
  const text = document.createElement('span');
  text.textContent = names.join('、');
  const hint = document.createElement('small');
  hint.textContent = '稍后在 AI 服务网站中分别点击每个工具旁的“CC Switch”。';
  container.append(heading, text, hint);
}

function updateOfficialChecklistState() {
  const returnButton = document.getElementById('return-from-provider-button');
  if (!returnButton) return;
  returnButton.disabled = !providerPageOpened;
  returnButton.title = providerPageOpened ? '' : '先打开网站并完成创建与导入';
  const reopenButton = document.getElementById('reopen-keys-button');
  if (reopenButton) reopenButton.textContent = providerPageOpened ? '再次打开网站密钥页面' : '打开网站密钥页面';
}

function renderOfficialChecklist() {
  const status = document.getElementById('official-checklist-status');
  if (!status) return;
  const officialButton = document.getElementById('official-import-button');
  if (officialButton) {
    officialButton.textContent = '再次打开密钥页面';
    officialButton.classList.remove('primary');
    officialButton.classList.add('secondary');
  }
  const keyReadyButton = document.getElementById('key-ready-button');
  if (keyReadyButton && !keyReadyButton.hidden) {
    keyReadyButton.classList.remove('secondary');
    keyReadyButton.classList.add('primary');
  }
  status.textContent = `当前网站：${providerDisplayName()}。请按下面的 4 步完成；助手不会替你点击网站或确认 CC Switch。`;
  updateOfficialChecklistState();
}
function updateManualImportCompletion() {
  const complete = selectedTools.length > 0 && selectedTools.every((tool) => importStates.get(appIdForTool(tool)) === 'confirmed');
  const heading = document.querySelector('[data-step=\"done\"] h2');
  const message = document.querySelector('[data-step=\"done\"] .muted');
  if (!heading || !message) return complete;
  if (complete) {
    heading.textContent = '导入步骤已记录，请验证工具是否可用';
    message.textContent = '助手无法读取 CC Switch 内部配置。请在你选择的工具中发送一条消息；收到回复后，说明配置基本可用。';
  } else {
    heading.textContent = '把已有密钥导入 CC Switch';
    message.textContent = '电脑已经准备好。请为每个选中的工具点击下面的按钮，在 CC Switch 中确认导入；全部完成后再发送测试消息。';
  }
  return complete;
}

function renderImportActions() {
  const container = document.getElementById('import-actions');
  container.replaceChildren();
  updateManualImportCompletion();
  const notice = document.createElement('p');
  notice.className = 'import-note';
  notice.textContent = 'CC Switch 一次只处理一个导入请求。接入密钥只交给本机 CC Switch 处理，请使用可撤销的密钥。';
  container.appendChild(notice);

  for (const tool of selectedTools) {
    const appId = appIdForTool(tool);
    const label = tool === 'codex' ? '开始导入 Codex' : '开始导入 Claude Code';
    const button = document.createElement('button');
    button.className = 'secondary import-button';
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', async () => {
      const status = document.getElementById('import-status');
      if (importStates.get(appId) === 'opened') {
        importStates.set(appId, 'confirmed');
        updateManualImportCompletion();
        button.textContent = '已确认导入';
        status.textContent = `${label} 已由你确认在 CC Switch 中完成导入。程序仍无法读取 CC Switch 内部配置。`;
        status.className = 'status-line';
        return;
      }
      button.disabled = true;
      button.textContent = '正在打开 CC Switch…';
      status.textContent = '正在唤起 CC Switch…';
      status.className = 'status-line';
      try {
        await window.onboarding.openCcswitchImport(appId, apiKey, selectedModels[appId]);
        importStates.set(appId, 'opened');
        button.disabled = false;
        button.textContent = '我已在 CC Switch 确认';
        status.textContent = '导入请求已发送。请在 CC Switch 中点击确认，完成后再继续。';
        status.className = 'status-line success';
      } catch (error) {
        button.disabled = false;
        button.textContent = label;
        status.textContent = error.message || '无法打开导入请求。';
        status.className = 'status-line error';
      }
    });
    container.appendChild(button);
  }
}

async function runHealthCheck() {
  const status = document.getElementById('health-status');
  if (!apiKey) {
    status.textContent = '这是官方导入流程。请打开你选择的工具并发送一条消息；收到回复后，说明配置基本可用。助手无法代替工具完成真实请求。';
    status.className = 'status-line';
    return;
  }
  status.textContent = '正在检查中转站和本机工具…';
  status.className = 'status-line';
  try {
    const result = await window.onboarding.healthCheck(apiKey, selectedTools);
    const failedTools = Object.values(result.tools).filter((item) => !item.ok);
    const environmentOk = result.environmentOk ?? result.ok;
    const allConfirmed = officialImportConfirmed || selectedTools.every((tool) => importStates.get(appIdForTool(tool)) === 'confirmed');
    if (!environmentOk) {
      const reason = failedTools[0]?.reason || '请先完成环境检查。';
      status.textContent = `环境检查未完成：${reason}`;
      status.className = 'status-line error';
    } else if (!result.requiresCcswitchConfirmation) {
      status.textContent = '环境检查通过，中转站 Key 和本机工具已检测。真实 AI 请求尚未验证。';
      status.className = 'status-line success';
    } else if (allConfirmed) {
      status.textContent = '环境检查通过，你已确认导入请求。CC Switch 内部配置和真实 AI 请求仍未由助手自动验证。';
      status.className = 'status-line';
    } else {
      status.textContent = '环境检查通过，但还没有确认每个 CC Switch 导入请求。';
      status.className = 'status-line error';
    }
  } catch (error) {
    status.textContent = error.message || '检查失败，请重试。';
    status.className = 'status-line error';
  }
}

async function openProviderPage(page, statusElement, message) {
  try {
    await window.onboarding.openProviderPage(page);
    statusElement.textContent = message;
    statusElement.className = 'status-line';
    return true;
  } catch (error) {
    statusElement.textContent = error.message || '无法打开中转站页面。';
    statusElement.className = 'status-line error';
    return false;
  }
}

function explainCredentialError(error) {
  const raw = error?.message || '验证失败，请重试。';
  if (/401|403|unauthorized|forbidden|invalid|密钥|api key/i.test(raw)) {
    return '这个使用凭证无法使用。请回到 AI 服务网站的“密钥 / API Keys”页面重新创建；不要粘贴登录密码。';
  }
  return raw;
}

async function boot() {
  siteConfig = await window.onboarding.getConfig();
  activeSiteConfig = siteConfig;
  const config = siteConfig;
  manualApiKeyFallbackEnabled = config.features?.manualApiKeyFallback !== false;
  document.getElementById('brand-name').textContent = config.brand.name || 'AI 工具接入助手';
  if (config.platform && !config.platform.supported) {
    const startButton = document.getElementById('start-button');
    startButton.disabled = true;
    startButton.textContent = '当前系统不支持';
    const note = document.createElement('p');
    note.className = 'status-line error';
    note.textContent = '当前版本只支持 Windows 10/11 64 位系统。';
    startButton.parentElement.appendChild(note);
  }
  document.getElementById('support-button').addEventListener('click', () => window.onboarding.openSupport());
  if (config.features.codex === false) document.querySelector('input[value="codex"]')?.closest('.tool-option')?.remove();
  if (config.features.claudeCode === false) document.querySelector('input[value="claude-code"]')?.closest('.tool-option')?.remove();
  if (!manualApiKeyFallbackEnabled) {
    const fallback = document.querySelector('.manual-fallback');
    if (fallback) { fallback.hidden = true; fallback.open = false; }
  }

  window.onboarding.onInstallerStatus(updatePlanStatus);
  window.onboarding.onInstallerProgress((progress) => {
    const status = document.getElementById('installation-status');
    if (progress.percent != null) status.textContent = `正在下载 ${progress.toolId}：${progress.percent}%`;
  });
  document.getElementById('back-to-checking').addEventListener('click', () => showStep('checking'));
  document.getElementById('back-to-connection').addEventListener('click', () => showStep('connection'));
  document.getElementById('back-to-plan').addEventListener('click', () => showStep('plan'));
  document.getElementById('start-button').addEventListener('click', async () => {
    selectedTools = [...document.querySelectorAll('.tool-option input:checked')].map((input) => input.value);
    if (selectedTools.length === 0) {
      alert('请至少选择一个工具。');
      return;
    }
    flowState = window.onboardingFlow.createState(selectedTools);
    window.onboardingFlow.setMode(flowState, 'official');
    manualCredentialMode = false;
    providerPageOpened = false;
    officialImportConfirmed = false;
    showStep('checking');
    document.getElementById('environment').textContent = '正在检查，请稍候…';
    renderEnvironment(await window.onboarding.detectEnvironment());
    document.getElementById('model-selection').textContent = '模型由 AI 服务网站的官方导入页面选择，暂时不需要在这里填写。';
  });

  const connectionStatus = document.getElementById('connection-status');
  const returnFromProviderButton = document.getElementById('return-from-provider-button');
  const keyReadyButton = document.getElementById('key-ready-button');
  const accountReadyButton = document.getElementById('account-ready-button');
  resetConnectionGuide();

  async function openAccountPage(kind) {
    const label = kind === 'register' ? '注册' : '登录';
    const opened = await openProviderPage(`${kind}Url`, connectionStatus, `${label}页面已打开。完成后回到这个助手，点击“我已注册或登录，下一步”。`);
    if (opened) {
      accountReadyButton.hidden = false;
      accountReadyButton.textContent = `我已完成${label}，下一步创建使用凭证`;
    }
  }

  const providerInput = document.getElementById('provider-url');
  providerInput.value = config.brand.website || config.provider.baseUrl || '';
  providerInput.addEventListener('input', renderProviderPreview);
  document.getElementById('provider-use-button').addEventListener('click', useProviderSite);
  renderProviderPreview();
  document.getElementById('register-button').addEventListener('click', () => openAccountPage('register'));
  document.getElementById('login-button').addEventListener('click', () => openAccountPage('login'));
  accountReadyButton.addEventListener('click', () => {
    accountReadyButton.hidden = true;
    connectionStatus.textContent = '下一步：打开网站的“密钥 / API Keys”页面，创建一条使用凭证。';
    connectionStatus.className = 'status-line';
    showConnectionStage('key');
  });

  async function openKeysPage() {
    if (!flowState) return;
    clearManualCredentials();
    window.onboardingFlow.setMode(flowState, 'official');
    const wasImportStage = !document.getElementById('import-stage')?.classList.contains('hidden');
    const opened = await openProviderPage('keysUrl', connectionStatus, `已打开 ${providerDisplayName()}。请切换到浏览器，先检查余额，再创建 API Key，并点击这条 Key 旁边的 CC Switch。完成后回到这里。`);
    if (opened) {
      providerPageOpened = true;
      if (wasImportStage) {
        showConnectionStage('import');
        returnFromProviderButton.hidden = false;
      } else {
        showConnectionStage('key');
        keyReadyButton.hidden = false;
      }
      renderOfficialChecklist();
      updateOfficialChecklistState();
    }
  }

  document.getElementById('official-import-button').addEventListener('click', openKeysPage);
  document.getElementById('reopen-keys-button').addEventListener('click', openKeysPage);
  keyReadyButton.addEventListener('click', () => {
    if (!providerPageOpened) return;
    showConnectionStage('import');
    returnFromProviderButton.hidden = false;
    renderOfficialChecklist();
    updateOfficialChecklistState();
    connectionStatus.textContent = '现在请确认 CC Switch 中已经出现这条连接配置，然后回到这里。';
    connectionStatus.className = 'status-line';
  });
  returnFromProviderButton.addEventListener('click', () => {
    if (!flowState || !providerPageOpened || flowState.mode !== 'official') return;
    window.onboardingFlow.setPage(flowState, 'keysUrl');
    const returned = window.onboardingFlow.markReturnedFromProvider(flowState);
    const acknowledged = returned && window.onboardingFlow.acknowledgeOfficialImport(flowState);
    if (!acknowledged || !window.onboardingFlow.canConfirmOfficial(flowState)) {
      connectionStatus.textContent = '请先完成网站和 CC Switch 中的步骤，再回来点击确认。';
      connectionStatus.className = 'status-line error';
      return;
    }
    officialImportConfirmed = true;
    document.getElementById('import-status').textContent = '已记录你确认完成了网站和 CC Switch 中的操作。助手没有读取外部结果；下一步请在所选工具中发送一条消息。';
    document.getElementById('import-status').className = 'status-line';
    showStep('done');
  });
  document.getElementById('connect-button').addEventListener('click', async () => {
    if (!manualApiKeyFallbackEnabled) {
      document.getElementById('connection-status').textContent = '当前站点未开放备用方式，请使用 AI 服务网站里的官方 CC Switch 导入。';
      document.getElementById('connection-status').className = 'status-line error';
      return;
    }
    const input = document.getElementById('api-key');
    const status = document.getElementById('connection-status');
    if (flowState) window.onboardingFlow.setMode(flowState, 'manual');
    providerPageOpened = false;
    returnFromProviderButton.hidden = true;
    apiKey = input.value.trim();
    if (!apiKey) {
      status.textContent = '还没有粘贴使用凭证。先在 AI 服务网站创建一条，再粘贴到这里。';
      status.className = 'status-line error';
      input.focus();
      return;
    }
    status.textContent = '正在验证使用凭证，请稍候…';
    status.className = 'status-line';
    try {
      connectionResult = await window.onboarding.validateApiKey(apiKey);
      flowState = window.onboardingFlow.markManualValidation(flowState || window.onboardingFlow.createState(selectedTools), true);
      manualCredentialMode = true;
      status.textContent = `验证成功，当前账号可以使用 ${connectionResult.modelCount} 个模型。`;
      status.className = 'status-line success';
      showStep('checking');
      document.getElementById('environment').textContent = '正在检查，请稍候…';
      renderEnvironment(await window.onboarding.detectEnvironment());
      selectedModels = {};
      renderModelSelection();
    } catch (error) {
      apiKey = '';
      input.value = '';
      connectionResult = null;
      selectedModels = {};
      manualCredentialMode = false;
      if (flowState) window.onboardingFlow.markManualValidation(flowState, false);
      providerPageOpened = false;
      status.textContent = explainCredentialError(error);
      status.className = 'status-line error';
    }
  });

  document.getElementById('next-to-plan').addEventListener('click', async () => {
    if (flowState?.mode === 'manual' && !window.onboardingFlow.canUseManualImport(flowState)) {
      alert('请先检查接入密钥，验证成功后才能继续。');
      return;
    }
    if (flowState?.mode === 'manual' && !validateSelectedModels()) return;
    showStep('plan');
    installerStatuses = new Map();
    renderPlan(await window.onboarding.buildPlan(selectedTools));
  });
  document.getElementById('install-button').addEventListener('click', async () => {
    const button = document.getElementById('install-button');
    const status = document.getElementById('installation-status');
    const cancelButton = document.getElementById('cancel-install-button');
    installationRunning = true;
    cancellationRequested = false;
    button.disabled = true;
    cancelButton.disabled = false;
    status.textContent = '正在安装，请不要关闭窗口…';
    status.className = 'status-line';
    try {
      const results = await window.onboarding.executeInstallPlan(selectedTools);
      const failed = results.find((item) => !item.ok);
      if (failed?.cancelled) throw new Error('安装已取消。');
      if (failed) throw new Error(`${failed.toolId} 安装失败：${failed.error}`);
      status.textContent = '安装和环境检查已完成。接下来使用 New API 官方页面导入 CC Switch。';
      status.className = 'status-line success';
      cancelButton.disabled = true;
      installationRunning = false;
      cancellationRequested = false;
      if (flowState?.mode === 'manual' && window.onboardingFlow.canUseManualImport(flowState)) {
        renderImportActions();
        updateManualImportCompletion();
        showStep('done');
      } else {
        renderSelectedToolsSummary();
        resetConnectionGuide();
        connectionStatus.textContent = '电脑已经准备好。下一步先注册或登录 AI 服务网站。';
        connectionStatus.className = 'status-line';
        showStep('connection');
      }
    } catch (error) {
      status.textContent = error.message || '安装失败，请重试。';
      status.className = 'status-line error';
      button.disabled = false;
      cancelButton.disabled = true;
      installationRunning = false;
      cancellationRequested = false;
    }
  });
  document.getElementById('cancel-install-button').addEventListener('click', async () => {
    if (!installationRunning || cancellationRequested) return;
    const cancelButton = document.getElementById('cancel-install-button');
    const status = document.getElementById('installation-status');
    cancellationRequested = true;
    cancelButton.disabled = true;
    status.textContent = '正在取消安装，请稍候…';
    status.className = 'status-line';
    try {
      const accepted = await window.onboarding.cancelInstall();
      if (!accepted && installationRunning) {
        cancellationRequested = false;
        cancelButton.disabled = false;
        status.textContent = '当前安装任务无法取消，请等待它结束。';
        status.className = 'status-line error';
      }
    } catch (error) {
      cancellationRequested = false;
      cancelButton.disabled = false;
      status.textContent = error.message || '取消安装失败，请稍候重试。';
      status.className = 'status-line error';
    }
  });
  document.getElementById('open-ccswitch-button').addEventListener('click', async () => {
    const status = document.getElementById('import-status');
    status.textContent = '正在打开 CC Switch…';
    status.className = 'status-line';
    try {
      await window.onboarding.openCcswitch();
      status.textContent = 'CC Switch 已打开。请在其中检查配置或继续确认导入。';
      status.className = 'status-line success';
    } catch (error) {
      status.textContent = error.message || '无法打开 CC Switch。';
      status.className = 'status-line error';
    }
  });
  document.getElementById('health-button').addEventListener('click', runHealthCheck);
  document.getElementById('restart-button').addEventListener('click', () => {
    document.querySelectorAll('.tool-option input').forEach((input) => { input.checked = false; });
    document.getElementById('api-key').value = '';
    activeSiteConfig = siteConfig;
    providerInput.value = siteConfig.brand.website || siteConfig.provider.baseUrl || '';
    renderProviderPreview();
    document.getElementById('connection-status').textContent = '';
    document.getElementById('health-status').textContent = '';
    apiKey = '';
    connectionResult = null;
    selectedTools = [];
    manualCredentialMode = false;
    selectedModels = {};
    importStates = new Map();
    cancellationRequested = false;
    providerPageOpened = false;
    officialImportConfirmed = false;
    flowState = null;
    document.getElementById('official-checklist').replaceChildren();
    document.getElementById('return-from-provider-button').hidden = true;
    document.getElementById('key-ready-button').hidden = true;
    const officialImportButton = document.getElementById('official-import-button');
    officialImportButton.textContent = '打开密钥页面（手动创建）';
    officialImportButton.classList.remove('secondary');
    officialImportButton.classList.add('primary');
    const keyReadyButton = document.getElementById('key-ready-button');
    keyReadyButton.classList.remove('primary');
    keyReadyButton.classList.add('secondary');
    document.getElementById('reopen-keys-button').textContent = '打开网站密钥页面';
    resetConnectionGuide();
    document.getElementById('model-selection').replaceChildren();
    showStep('welcome');
  });
}

boot().catch((error) => {
  document.body.replaceChildren();
  const main = document.createElement('main');
  main.className = 'shell';
  const section = document.createElement('section');
  section.className = 'card';
  const heading = document.createElement('h2');
  heading.textContent = '启动失败';
  const message = document.createElement('p');
  message.className = 'muted';
  message.textContent = error.message || '未知错误';
  section.append(heading, message);
  main.appendChild(section);
  document.body.appendChild(main);
});
