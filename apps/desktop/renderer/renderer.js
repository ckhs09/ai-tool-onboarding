const steps = ['welcome', 'tools', 'connection', 'checking', 'plan', 'done'];
let selectedTools = [];
let apiKey = '';
let connectionResult = null;
let installerStatuses = new Map();
let selectedModels = {};
let siteConfig = null;
let importStates = new Map();
let installationRunning = false;
let cancellationRequested = false;
let manualCredentialMode = false;
let providerPageOpened = false;
let officialImportConfirmed = false;
let officialChecklist = new Map();
let flowState = null;
let manualApiKeyFallbackEnabled = true;

function showStep(name) {
  for (const step of steps) document.querySelector(`[data-step="${step}"]`).classList.toggle('hidden', step !== name);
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
  hint.textContent = '在 New API 页面中，每个工具分别点击一次“CC Switch”并确认。';
  container.append(heading, text, hint);
}

function updateOfficialConfirmButton() {
  const button = document.getElementById('confirm-import-button');
  if (!button) return;
  const complete = flowState ? window.onboardingFlow.canConfirmOfficial(flowState) : false;
  button.disabled = !complete;
  button.title = complete ? '' : '请先打开密钥页面，为每个工具完成导入并勾选确认';
}

function updateOfficialChecklistState() {
  const checkboxes = document.querySelectorAll('#official-checklist input[type="checkbox"]');
  const keysPageOpened = Boolean(flowState?.keysPageOpened);
  for (const checkbox of checkboxes) checkbox.disabled = !keysPageOpened;
  const note = document.getElementById('official-checklist-note');
  if (note) note.textContent = keysPageOpened
    ? '完成一个工具后，勾选对应项目；多个工具需要分别完成。'
    : '请先打开中转站的密钥页面，注册、登录或查看教程本身都不能完成导入。';
  updateOfficialConfirmButton();
}

function renderOfficialChecklist() {
  const container = document.getElementById('official-checklist');
  const confirmButton = document.getElementById('confirm-import-button');
  if (!container || !confirmButton) return;
  container.replaceChildren();
  const returnButton = document.getElementById('return-from-provider-button');
  if (returnButton) returnButton.hidden = true;
  const officialButtonLabel = document.querySelector('#official-import-button strong');
  if (officialButtonLabel) officialButtonLabel.textContent = '打开中转站密钥页';
  officialChecklist = new Map(Object.entries(flowState?.checklist || Object.fromEntries(selectedTools.map((tool) => [appIdForTool(tool), false]))));
  const note = document.createElement('p');
  note.id = 'official-checklist-note';
  note.className = 'import-note';
  container.appendChild(note);
  for (const tool of selectedTools) {
    const appId = appIdForTool(tool);
    const label = document.createElement('label');
    label.className = 'official-check-item';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.dataset.appId = appId;
    const text = document.createElement('span');
    text.textContent = `${tool === 'codex' ? 'Codex' : 'Claude Code'}：我已在 CC Switch 中确认导入`;
    checkbox.addEventListener('change', () => {
      if (flowState) window.onboardingFlow.markOfficialTool(flowState, appId, checkbox.checked);
      officialChecklist.set(appId, checkbox.checked);
      updateOfficialConfirmButton();
    });
    label.append(checkbox, text);
    container.appendChild(label);
  }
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
    statusElement.className = 'status-line success';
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
    return '这个接入密钥无法使用。请回到中转站的“密钥 / API Keys”页面重新创建并复制；不要粘贴登录密码。';
  }
  return raw;
}

async function boot() {
  siteConfig = await window.onboarding.getConfig();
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

  document.getElementById('start-button').addEventListener('click', () => showStep('tools'));
  document.getElementById('back-to-welcome').addEventListener('click', () => showStep('welcome'));
  document.getElementById('back-to-checking').addEventListener('click', () => showStep('checking'));
  document.getElementById('back-to-connection').addEventListener('click', () => showStep('connection'));
  document.getElementById('back-to-plan').addEventListener('click', () => showStep('plan'));
  document.getElementById('continue-button').addEventListener('click', async () => {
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
    document.getElementById('model-selection').textContent = '模型由 New API 官方导入页面选择，暂时不需要在这里填写。';
  });

  const connectionStatus = document.getElementById('connection-status');
  const returnFromProviderButton = document.getElementById('return-from-provider-button');
  document.getElementById('official-import-button').addEventListener('click', async () => {
    if (!flowState) return;
    clearManualCredentials();
    window.onboardingFlow.setMode(flowState, 'official');
    const opened = await openProviderPage('keysUrl', connectionStatus, '中转站密钥页已打开。请在网页中完成导入；完成后回到这个窗口。');
    if (opened) {
      providerPageOpened = true;
      returnFromProviderButton.hidden = false;
      document.querySelector('#official-import-button strong').textContent = '重新打开中转站密钥页';
      updateOfficialChecklistState();
    }
  });
  returnFromProviderButton.addEventListener('click', () => {
    if (!flowState || !providerPageOpened) return;
    window.onboardingFlow.setPage(flowState, 'keysUrl');
    returnFromProviderButton.hidden = true;
    connectionStatus.textContent = '现在可以逐项确认：每个工具都要在 CC Switch 中完成导入后再勾选。';
    connectionStatus.className = 'status-line';
    updateOfficialChecklistState();
  });
  document.getElementById('confirm-import-button').addEventListener('click', () => {
    if (!flowState || !window.onboardingFlow.canConfirmOfficial(flowState)) {
      connectionStatus.textContent = '请先打开中转站密钥页面，为每个选中的工具完成 CC Switch 导入并勾选确认。';
      connectionStatus.className = 'status-line error';
      return;
    }
    officialImportConfirmed = true;
    document.getElementById('health-button').textContent = '查看验证方法';
    document.getElementById('import-status').textContent = '已记录你的确认。助手不会读取 CC Switch 内部配置，请在工具里发送一条消息完成最终验证。';
    document.getElementById('import-status').className = 'status-line success';
    showStep('done');
  });
  document.getElementById('register-button').addEventListener('click', async () => {
    await openProviderPage('registerUrl', connectionStatus, '注册页面已打开。注册完成后，请回到这个窗口，再点击“打开中转站密钥页”。');
  });
  document.getElementById('login-button').addEventListener('click', async () => {
    await openProviderPage('loginUrl', connectionStatus, '登录页面已打开。登录后，请回到这个窗口，再点击“打开中转站密钥页”。');
  });
  document.getElementById('tutorial-button').addEventListener('click', () => openProviderPage('tutorialUrl', connectionStatus, '教程已打开。看完后请回到这个窗口，再点击“打开中转站密钥页”，不要直接勾选确认。'));

  document.getElementById('connect-button').addEventListener('click', async () => {
    if (!manualApiKeyFallbackEnabled) {
      document.getElementById('connection-status').textContent = '当前站点未开放备用密钥方式，请使用中转站页面的官方 CC Switch 导入。';
      document.getElementById('connection-status').className = 'status-line error';
      return;
    }
    const input = document.getElementById('api-key');
    const status = document.getElementById('connection-status');
    apiKey = input.value.trim();
    if (!apiKey) {
      status.textContent = '还没有粘贴接入密钥。先在上面的中转站页面创建一条，再粘贴到这里。';
      status.className = 'status-line error';
      input.focus();
      return;
    }
    status.textContent = '正在验证接入密钥，请稍候…';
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
        renderOfficialChecklist();
        connectionStatus.textContent = '电脑已经准备好。请打开中转站密钥页面，使用每条密钥右侧的 CC Switch 按钮导入。';
        connectionStatus.className = 'status-line success';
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
    officialChecklist = new Map();
    flowState = null;
    document.getElementById('official-checklist').replaceChildren();
    document.getElementById('return-from-provider-button').hidden = true;
    document.querySelector('#official-import-button strong').textContent = '打开中转站密钥页';
    document.getElementById('confirm-import-button').disabled = true;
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
