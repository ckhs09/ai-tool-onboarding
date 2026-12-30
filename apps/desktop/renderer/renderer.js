const steps = ['welcome', 'tools', 'connection', 'checking', 'plan', 'done'];
let selectedTools = [];
let apiKey = '';
let connectionResult = null;
let planItems = [];
let installerStatuses = new Map();

function showStep(name) {
  for (const step of steps) {
    document.querySelector(`[data-step="${step}"]`).classList.toggle('hidden', step !== name);
  }
}

function statusLabel(status) {
  return ({ running: '进行中', succeeded: '已完成', skipped: '已安装', failed: '失败' }[status] || '等待');
}

function renderPlan(plan) {
  planItems = plan;
  document.getElementById('plan').innerHTML = plan.map((item, index) => {
    const status = installerStatuses.get(item.toolId || item.id);
    return `<div class="plan-row" data-plan-id="${item.toolId || item.id}">
      <span class="plan-index">${index + 1}</span><span>${item.label}</span>
      <span class="pill ${status?.status || ''}">${statusLabel(status?.status)}</span>
    </div>`;
  }).join('');
}

function updatePlanStatus(payload) {
  installerStatuses.set(payload.toolId, payload);
  const row = document.querySelector(`[data-plan-id="${payload.toolId}"]`);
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
    ['Node.js', runtime.nodeCommand?.found ? `已检测到 (${runtime.nodeCommand.path})` : '未检测到（安装 Codex 时会自动准备）'],
    ['CC Switch', tools.ccswitch?.found ? `已检测到 (${tools.ccswitch.path})` : '未检测到'],
    ['Codex', tools.codex?.found ? `已检测到 (${tools.codex.path})` : '未检测到'],
    ['Claude Code', tools['claude-code']?.found ? `已检测到 (${tools['claude-code'].path})` : '未检测到'],
  ];
  document.getElementById('environment').innerHTML = rows.map(([label, value]) => `
    <div class="env-row"><span>${label}</span><strong>${value}</strong></div>
  `).join('');
}

function appIdForTool(tool) {
  return tool === 'claude-code' ? 'claude' : tool;
}

function renderImportActions() {
  const container = document.getElementById('import-actions');
  container.innerHTML = '';
  const notice = document.createElement('p');
  notice.className = 'import-note';
  notice.textContent = 'CC Switch 一次只处理一个导入请求，请确认完成后再点击下一个工具。';
  container.appendChild(notice);

  for (const tool of selectedTools) {
    const label = tool === 'codex' ? '只导入 Codex' : '只导入 Claude Code';
    const button = document.createElement('button');
    button.className = 'secondary import-button';
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', async () => {
      const status = document.getElementById('import-status');
      status.textContent = '正在唤起 CC Switch…';
      status.className = 'status-line';
      try {
        await window.onboarding.openCcswitchImport(appIdForTool(tool), apiKey, connectionResult?.models || []);
        status.textContent = '已打开导入请求，请在 CC Switch 中确认。';
        status.className = 'status-line success';
      } catch (error) {
        status.textContent = error.message || '无法打开导入请求。';
        status.className = 'status-line error';
      }
    });
    container.appendChild(button);
  }
}

async function runHealthCheck() {
  const status = document.getElementById('health-status');
  status.textContent = '正在检查中转站和本机工具…';
  status.className = 'status-line';
  try {
    const result = await window.onboarding.healthCheck(apiKey, selectedTools);
    const failedTools = Object.values(result.tools).filter((item) => !item.ok);
    if (result.ok) {
      status.textContent = `检查通过：中转站、CC Switch 和所选工具均已就绪。请在工具内发起第一次请求。`;
      status.className = 'status-line success';
    } else {
      const reason = failedTools[0]?.reason || '请先在 CC Switch 中确认导入。';
      status.textContent = `还差一步：${reason}`;
      status.className = 'status-line error';
    }
  } catch (error) {
    status.textContent = error.message || '检查失败，请重试。';
    status.className = 'status-line error';
  }
}

async function boot() {
  const config = await window.onboarding.getConfig();
  document.getElementById('brand-name').textContent = config.brand.name || 'AI 工具接入助手';
  document.getElementById('support-button').addEventListener('click', () => window.onboarding.openSupport());
  document.getElementById('open-provider-button').addEventListener('click', () => window.onboarding.openProviderWebsite());
  if (config.features.codex === false) document.querySelector('input[value="codex"]')?.closest('.tool-option')?.remove();
  if (config.features.claudeCode === false) document.querySelector('input[value="claude-code"]')?.closest('.tool-option')?.remove();

  window.onboarding.onInstallerStatus(updatePlanStatus);
  window.onboarding.onInstallerProgress((progress) => {
    const status = document.getElementById('installation-status');
    if (progress.percent != null) status.textContent = `正在下载 ${progress.toolId}：${progress.percent}%`;
  });

  document.getElementById('start-button').addEventListener('click', () => showStep('tools'));
  document.getElementById('continue-button').addEventListener('click', () => {
    selectedTools = [...document.querySelectorAll('.tool-option input:checked')].map((input) => input.value);
    if (selectedTools.length === 0) {
      alert('请至少选择一个工具。');
      return;
    }
    showStep('connection');
  });
  document.getElementById('connect-button').addEventListener('click', async () => {
    const input = document.getElementById('api-key');
    const status = document.getElementById('connection-status');
    apiKey = input.value.trim();
    if (!apiKey) {
      status.textContent = '请输入 API Key。';
      status.className = 'status-line error';
      return;
    }
    status.textContent = '正在验证中转站配置…';
    status.className = 'status-line';
    try {
      connectionResult = await window.onboarding.validateApiKey(apiKey);
      status.textContent = `连接成功，可用模型 ${connectionResult.modelCount} 个。`;
      status.className = 'status-line success';
      showStep('checking');
      document.getElementById('environment').innerHTML = '<div class="env-row"><span>正在检查</span><strong>请稍候…</strong></div>';
      renderEnvironment(await window.onboarding.detectEnvironment());
    } catch (error) {
      status.textContent = error.message || '验证失败，请检查 API Key。';
      status.className = 'status-line error';
    }
  });

  document.getElementById('next-to-plan').addEventListener('click', async () => {
    showStep('plan');
    installerStatuses = new Map();
    renderPlan(await window.onboarding.buildPlan(selectedTools));
  });
  document.getElementById('install-button').addEventListener('click', async () => {
    const button = document.getElementById('install-button');
    const status = document.getElementById('installation-status');
    button.disabled = true;
    status.textContent = '正在安装，请不要关闭窗口…';
    status.className = 'status-line';
    try {
      const results = await window.onboarding.executeInstallPlan(selectedTools);
      const failed = results.find((item) => !item.ok);
      if (failed) throw new Error(`${failed.toolId} 安装失败：${failed.error}`);
      status.textContent = '安装和检查已完成，已安装的组件已自动跳过。';
      status.className = 'status-line success';
      renderImportActions();
      showStep('done');
    } catch (error) {
      status.textContent = error.message || '安装失败，请重试。';
      status.className = 'status-line error';
      button.disabled = false;
    }
  });
  document.getElementById('open-ccswitch-button').addEventListener('click', async () => {
    const status = document.getElementById('import-status');
    status.textContent = '正在打开 CC Switch…';
    status.className = 'status-line';
    try {
      await window.onboarding.openCcswitch();
      status.textContent = 'CC Switch 已打开。';
      status.className = 'status-line success';
    } catch (error) {
      status.textContent = error.message || '无法打开 CC Switch。';
      status.className = 'status-line error';
    }
  });  document.getElementById('health-button').addEventListener('click', runHealthCheck);
  document.getElementById('restart-button').addEventListener('click', () => {
    document.querySelectorAll('.tool-option input').forEach((input) => { input.checked = false; });
    document.getElementById('api-key').value = '';
    document.getElementById('connection-status').textContent = '';
    document.getElementById('health-status').textContent = '';
    apiKey = '';
    connectionResult = null;
    showStep('welcome');
  });
}

boot().catch((error) => {
  document.body.innerHTML = `<main class="shell"><section class="card"><h2>启动失败</h2><p class="muted">${error.message}</p></section></main>`;
});



