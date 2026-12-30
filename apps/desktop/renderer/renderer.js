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

function renderEnvironment(environment) {
  const safe = environment || {};
  const runtime = safe.runtime || {};
  const tools = safe.tools || {};
  const rows = [
    ['系统', `${safe.platformName || '未知系统'} · ${safe.arch || '未知架构'}`],
    ['Node.js', runtime.nodeCommand?.found ? `已检测到 (${runtime.nodeCommand.path})` : '本流程不是必需项'],
    ['CC Switch', tools.ccswitch?.found ? `已检测到 (${tools.ccswitch.path})` : '未检测到'],
    ['Codex', tools.codex?.found ? `已检测到 (${tools.codex.path})` : '未检测到'],
    ['Claude Code', tools['claude-code']?.found ? `已检测到 (${tools['claude-code'].path})` : '未检测到'],
  ];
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
  const complete = officialChecklist.size > 0 && [...officialChecklist.values()].every(Boolean);
  button.disabled = !providerPageOpened || !complete;
}

function renderOfficialChecklist() {
  const container = document.getElementById('official-checklist');
  const confirmButton = document.getElementById('confirm-import-button');
  if (!container || !confirmButton) return;
  container.replaceChildren();
  officialChecklist = new Map(selectedTools.map((tool) => [appIdForTool(tool), false]));
  for (const tool of selectedTools) {
    const appId = appIdForTool(tool);
    const label = document.createElement('label');
    label.className = 'official-check-item';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.dataset.appId = appId;
    const text = document.createElement('span');
    text.textContent = `${tool === 'codex' ? 'Codex' : 'Claude Code'} 已在 CC Switch 中确认导入`;
    checkbox.addEventListener('change', () => {
      officialChecklist.set(appId, checkbox.checked);
      updateOfficialConfirmButton();
    });
    label.append(checkbox, text);
    container.appendChild(label);
  }
  updateOfficialConfirmButton();
}

function renderImportActions() {
  const container = document.getElementById('import-actions');
  container.replaceChildren();
  const notice = document.createElement('p');
  notice.className = 'import-note';
  notice.textContent = 'CC Switch 一次只处理一个导入请求。接入密钥只交给本机 CC Switch 处理，请使用可撤销的密钥。';
  container.appendChild(notice);

  for (const tool of selectedTools) {
    const appId = appIdForTool(tool);
    const label = tool === 'codex' ? '配置 Codex' : '配置 Claude Code';
    const button = document.createElement('button');
    button.className = 'secondary import-button';
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', async () => {
      const status = document.getElementById('import-status');
      if (importStates.get(appId) === 'opened') {
        importStates.set(appId, 'confirmed');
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
    status.textContent = '官方导入流程不会读取密钥。请在 CC Switch 和所选工具中发送一条消息，完成最终验证。';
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
  if (config.features.manualApiKeyFallback === false) {
    const hint = document.querySelector('.key-panel .field-hint');
    if (hint) hint.textContent = '请联系站长开通站点绑定';
  }

  window.onboarding.onInstallerStatus(updatePlanStatus);
  window.onboarding.onInstallerProgress((progress) => {
    const status = document.getElementById('installation-status');
    if (progress.percent != null) status.textContent = `正在下载 ${progress.toolId}：${progress.percent}%`;
  });

  document.getElementById('start-button').addEventListener('click', () => showStep('tools'));
  document.getElementById('back-to-welcome').addEventListener('click', () => showStep('welcome'));
  document.getElementById('back-to-checking').addEventListener('click', () => showStep('checking'));
  document.getElementById('back-to-plan').addEventListener('click', () => showStep('plan'));
  document.getElementById('continue-button').addEventListener('click', async () => {
    selectedTools = [...document.querySelectorAll('.tool-option input:checked')].map((input) => input.value);
    if (selectedTools.length === 0) {
      alert('请至少选择一个工具。');
      return;
    }
    manualCredentialMode = false;
    showStep('checking');
    document.getElementById('environment').textContent = '正在检查，请稍候…';
    renderEnvironment(await window.onboarding.detectEnvironment());
    document.getElementById('model-selection').textContent = '模型由 New API 官方导入页面选择，暂时不需要在这里填写。';
  });

  const connectionStatus = document.getElementById('connection-status');
  document.getElementById('official-import-button').addEventListener('click', async () => {
    const opened = await openProviderPage('keysUrl', connectionStatus, '令牌页面已打开。创建密钥后，点击密钥右侧的“CC Switch”，选择工具并在 CC Switch 中确认。');
    providerPageOpened = opened;
    updateOfficialConfirmButton();
  });
  document.getElementById('confirm-import-button').addEventListener('click', () => {
    if (!providerPageOpened) {
      connectionStatus.textContent = '请先点击“打开中转站令牌页面”，完成 New API 官方导入后再回来。';
      connectionStatus.className = 'status-line error';
      return;
    }
    officialImportConfirmed = true;
    document.getElementById('health-button').textContent = '我已发送测试消息';
    document.getElementById('import-status').textContent = '已记录你的确认。助手不会读取 CC Switch 内部配置，请在工具里发送一条消息完成最终验证。';
    document.getElementById('import-status').className = 'status-line success';
    showStep('done');
  });
  document.getElementById('register-button').addEventListener('click', async () => {
    providerPageOpened = await openProviderPage('registerUrl', connectionStatus, '注册页面已打开。注册完成后，请进入“密钥 / API Keys”页面创建接入密钥。');
    updateOfficialConfirmButton();
  });
  document.getElementById('login-button').addEventListener('click', async () => {
    providerPageOpened = await openProviderPage('loginUrl', connectionStatus, '登录页面已打开。登录后请进入“密钥 / API Keys”页面创建接入密钥。');
    updateOfficialConfirmButton();
  });
  document.getElementById('tutorial-button').addEventListener('click', () => openProviderPage('tutorialUrl', connectionStatus, '图文教程已打开。看完后按教程在 New API 页面使用官方 CC Switch 导入。'));

  document.getElementById('connect-button').addEventListener('click', async () => {
    manualCredentialMode = true;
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
      status.textContent = `验证成功，当前账号可以使用 ${connectionResult.modelCount} 个模型。`;
      status.className = 'status-line success';
      showStep('checking');
      document.getElementById('environment').textContent = '正在检查，请稍候…';
      renderEnvironment(await window.onboarding.detectEnvironment());
      selectedModels = {};
      renderModelSelection();
    } catch (error) {
      status.textContent = explainCredentialError(error);
      status.className = 'status-line error';
    }
  });

  document.getElementById('next-to-plan').addEventListener('click', async () => {
    if (manualCredentialMode && !validateSelectedModels()) return;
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
      if (manualCredentialMode) {
        renderImportActions();
        showStep('done');
      } else {
        renderSelectedToolsSummary();
        renderOfficialChecklist();
        connectionStatus.textContent = '电脑已经准备好。请打开 New API 官方令牌页面，使用页面里的 CC Switch 按钮导入。';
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
    document.getElementById('official-checklist').replaceChildren();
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
