const steps = ['welcome', 'connection', 'checking', 'plan', 'done'];
let selectedTools = [];
let apiKey = '';
let connectionResult = null;
let installState = window.installFlow.createState();
let selectedModels = {};
let siteConfig = null;
let activeSiteConfig = null;
let importStates = new Map();
let manualCredentialMode = false;
let providerPageOpened = false;
let officialImportConfirmed = false;
let flowState = null;
let manualApiKeyFallbackEnabled = true;
let verificationPage = 'ccswitch';
let providerSelecting = false;
const verificationFields = ['active', 'reachable', 'reply', 'log'];
const verificationInput = (name) => document.getElementById(`evidence-${name}`);
const verificationStatus = () => window.onboardingFlow.verificationStatus(
  Object.fromEntries(verificationFields.map((name) => [name, verificationInput(name).checked]))
);

function resetVerification() {
  verificationPage = 'ccswitch';
  for (const name of verificationFields) verificationInput(name).checked = false;
  verificationInput('log').disabled = true;
  document.getElementById('verification-status').textContent = '';
}

function renderVerification(focus = false) {
  const status = verificationStatus();
  const page = verificationPage;
  const heading = document.querySelector('[data-step="done"] h2');
  heading.textContent = { ccswitch: '在 CC Switch 启用并检测', codex: '用 Codex 发一条真实请求', result: 'Codex 已接入 ChatNest' }[page];
  document.querySelector('.done-kicker').textContent = { ccswitch: '7 / 9 · CC Switch', codex: '8 / 9 · Windows 终端与浏览器', result: '9 / 9 · 接入结果' }[page];
  for (const [id, visible] of Object.entries({
    'site-test-panel': page === 'ccswitch', 'ccswitch-evidence': page === 'ccswitch',
    'codex-test-panel': page === 'codex', 'connection-result-panel': page === 'result',
  })) document.getElementById(id).classList.toggle('hidden', !visible);
  document.getElementById('verification-back').textContent = { ccswitch: '返回导入', codex: '返回 CC Switch', result: '重新测试 Codex' }[page];
  document.getElementById('verification-open-ccswitch').hidden = page !== 'ccswitch';
  const next = document.getElementById('verification-next');
  next.textContent = page === 'ccswitch' ? '下一步：测试 Codex' : '查看接入结果';
  next.hidden = page === 'result';
  next.disabled = page === 'ccswitch' ? status === 'ccswitch' : status !== 'complete';
  const feedback = document.getElementById('verification-status');
  if (page !== 'ccswitch' || focus) {
    feedback.className = 'status-line';
    feedback.textContent = page === 'codex' ? {
      ccswitch: '请先返回完成 CC Switch 核对。',
      codex: '未收到回复时，可返回核对当前供应商、模型、密钥和余额，再开新终端重试。',
      'log-pending': '已确认 Codex 能回复，但还不能确认请求走的是 ChatNest。',
      complete: '两项都已核对，可以查看接入结果。',
    }[status] : '';
  }
  if (focus) focusScreenTitle(heading);
}

let keysOpening = 'idle';

function showStep(name) {
  if (name === 'plan') renderInstallState({ rebuild: true });
  for (const step of steps) document.querySelector(`[data-step="${step}"]`).classList.toggle('hidden', step !== name);
  const verifying = name === 'done' && officialImportConfirmed;
  const done = document.querySelector('[data-step="done"]');
  done.classList.toggle('connection-wizard', verifying);
  done.classList.toggle('official-verification', verifying);
  document.getElementById('health-button').hidden = verifying;
  const siteVerification = verifying && Boolean(activeSiteGuide());
  for (const id of ['site-test-panel', 'ccswitch-evidence', 'codex-test-panel', 'connection-result-panel', 'verification-nav']) {
    document.getElementById(id).classList.toggle('hidden', !siteVerification);
  }
  done.classList.toggle('site-verification', siteVerification);
  document.getElementById('done-intro').hidden = siteVerification;
  document.getElementById('generic-done-actions').hidden = siteVerification;
  if (!siteVerification) {
    document.getElementById('verification-status').textContent = '';
    document.querySelector('.done-kicker').textContent = '最后一步';
  }
  if (siteVerification) {
    document.getElementById('official-test-instructions').classList.add('hidden');
    renderGuidePhotos('site-test-photos', window.onboardingFlow.chatNestClientPhotos.verify);
    renderVerification(true);
  }
  const openCcswitch = document.getElementById('open-ccswitch-button');
  openCcswitch.classList.toggle('primary', verifying);
  openCcswitch.classList.toggle('secondary', !verifying);
  document.body.classList.toggle('showing-connection', ['welcome', 'plan', 'connection'].includes(name) || verifying);
  focusScreenTitle(document.querySelector('[data-step="' + name + '"] h2'));
}

function focusScreenTitle(heading) {
  if (!heading?.getClientRects().length) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function renderConnectionHeading(stage, focus = false) {
  const guide = activeSiteGuide();
  const phases = document.getElementById('connection-phases');
  const phase = stage === 'import' && guide ? 1 : -1;
  document.getElementById('back-to-plan').hidden = stage !== 'provider';
  const heading = document.getElementById('connection-title');
  const tools = selectedTools.map((tool) => tool === 'codex' ? 'Codex' : 'Claude Code');
  const step = { provider: 3, account: 4, key: 5, import: 6 }[stage];
  document.getElementById('connection-context').textContent = `${step} / 9 · ${tools.join(' / ') || '连接服务'}`;
  heading.textContent = stage === 'key' && guide ? '创建或复用密钥，再打开 CC Switch' : ({ provider: '选择 AI 服务网站', account: '登录服务网站', key: '打开网站的密钥页', import: '在 CC Switch 导入连接' })[stage];
  document.getElementById('account-site-name').textContent = providerDisplayName();
  phases.classList.toggle('hidden', phase < 0);
  [...phases.children].forEach((item, index) => {
    if (phase === index) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  if (focus) focusScreenTitle(heading);
}

function showConnectionStage(stage) {
  const connection = document.querySelector('[data-step="connection"]');
  connection.dataset.stage = stage;
  for (const name of ['provider', 'account', 'key', 'import']) {
    document.getElementById(name + '-stage')?.classList.toggle('hidden', name !== stage);
  }
  renderConnectionHeading(stage, true);
}

function resetConnectionGuide() {
  document.getElementById('site-guide-card')?.classList.add('hidden');
  const openButton = document.getElementById('official-import-button');
  if (openButton) openButton.className = 'primary';
  keysOpening = 'idle';
  showConnectionStage('provider');
  document.getElementById('provider-stage')?.classList.remove('hidden');
  document.getElementById('account-stage')?.classList.add('hidden');
  const readyButton = document.getElementById('account-ready-button');
  if (readyButton) {
    readyButton.textContent = '我已登录，查看密钥指引';
  }
  const returnButton = document.getElementById('return-from-provider-button');
  if (returnButton) returnButton.hidden = true;
  document.getElementById('official-checklist-status').textContent = '';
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

async function useProviderSite(recommended = false) {
  if (providerSelecting) return false;
  const input = document.getElementById('provider-url');
  const status = document.getElementById('connection-status');
  const raw = recommended ? siteConfig.brand.website || siteConfig.provider.baseUrl : input.value.trim();
  let url;
  try {
    url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) throw new Error();
  } catch {
    status.textContent = '网址格式不对，请填写完整网址，例如 https://api.example.com';
    status.className = 'status-line error';
    if (!recommended) input.focus();
    return false;
  }
  const buttons = ['provider-use-button', 'provider-custom-button'].map((id) => document.getElementById(id));
  providerSelecting = true;
  for (const button of buttons) button.disabled = true;
  try {
    const selected = await window.onboarding.setProvider(raw);
    if (flowState) window.onboardingFlow.setMode(flowState, 'official');
    clearManualCredentials();
    providerPageOpened = false;
    officialImportConfirmed = false;
    resetVerification();
    keysOpening = 'idle';
    activeSiteConfig = { ...siteConfig, ...selected, brand: { ...siteConfig.brand, ...selected.brand }, provider: { ...siteConfig.provider, ...selected.provider }, onboarding: { ...siteConfig.onboarding, ...selected.onboarding } };
    showConnectionStage('account');
    status.textContent = '';
    status.className = 'status-line';
    return true;
  } catch (error) {
    status.textContent = error.message || '这个网址无法使用，请检查后重试。';
    status.className = 'status-line error';
    return false;
  } finally {
    providerSelecting = false;
    for (const button of buttons) button.disabled = false;
    if (document.querySelector('[data-step=connection]').dataset.stage === 'provider') buttons[recommended ? 0 : 1].focus({ preventScroll: true });
  }
}

function statusLabel(status) {
  return ({ running: '处理中', succeeded: '已完成', skipped: '已跳过（已可用）', failed: '失败', cancelled: '已取消' }[status] || '等待');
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
    const status = installState.rows.get(item.toolId || item.id);
    pill.className = `pill ${status || ''}`;
    pill.textContent = statusLabel(status);
    const detail = document.createElement('small');
    detail.className = 'plan-detail';
    row.append(number, label, pill, detail);
    container.appendChild(row);
  });
}

function renderInstallState({ rebuild = false } = {}) {
  const ui = window.installFlow.view(installState);
  if (rebuild) renderPlan(installState.plan);
  for (const row of document.querySelectorAll('#plan [data-plan-id]')) {
    const status = installState.rows.get(row.dataset.planId);
    const pill = row.querySelector('.pill');
    const review = installState.review;
    const item = row.dataset.planId === 'preflight' ? review?.computer : review?.tools[row.dataset.planId];
    const labels = { ready: '已安装，可使用', missing: '未安装', repair: '已安装，需修复', path: '命令路径有问题', blocked: '暂不能处理', unknown: '无法确认' };
    pill.textContent = status ? statusLabel(status) : installState.phase === 'loading' ? '检查中' : (labels[item?.state] || '未检查');
    pill.className = 'pill ' + (status || (item?.state === 'ready' ? 'succeeded' : item?.state === 'blocked' ? 'failed' : ''));
    row.querySelector('.plan-detail').textContent = installState.phase === 'loading' || status
      ? (status === 'failed' ? '参照下方提示处理后重新检查。' : '') : (item?.detail || '');
  }
  const status = document.getElementById('installation-status');
  status.textContent = ui.text;
  status.className = 'status-line ' + ui.tone;
  const action = window.installFlow.actionFor(installState.review);
  const summary = document.getElementById('preparation-summary');
  if (summary) {
    const summaryText = installState.phase === 'loading'
      ? '正在检查你的电脑，请稍候。检查期间不会安装或修改任何工具。'
      : installState.phase === 'ready' && action.kind === 'continue'
        ? '检查完成：所选工具已经可以使用，下面不会重复安装。'
        : installState.phase === 'ready' && action.kind === 'change'
          ? '检查完成：下面标出了需要处理的项目。你可以先看懂每一项，再开始处理。'
          : installState.phase === 'ready' && action.kind === 'check'
            ? '检查没有完成：请先按每一项下面的解决办法处理，再点击「重新检查」。'
            : installState.phase === 'complete'
              ? '处理完成：安装后的复核已经通过。'
              : installState.phase === 'failed' || installState.phase === 'loadFailed'
                ? '这次处理没有完成：请看下面的原因，按提示处理后重新检查。'
                : '';
    summary.textContent = summaryText;
    summary.className = `preparation-summary${(installState.phase === 'ready' && action.kind === 'check') || ['failed', 'loadFailed'].includes(installState.phase) ? ' is-warning' : ''}`;
    summary.hidden = !summaryText;
  }
  const primary = document.getElementById('install-button');
  const ready = installState.phase === 'ready';
  primary.textContent = ready ? action.label : ui.action;
  primary.disabled = !ui.canProceed;
  document.getElementById('recheck-install-button').hidden = !((ready && action.kind !== 'check') || installState.phase === 'complete');
  const note = document.getElementById('install-plan-note');
  note.textContent = ready && action.kind === 'change'
    ? `将${action.changes.map(({ toolId, state }) => (state === 'repair' ? '修复 ' : '安装 ') + ({ ccswitch: 'CC Switch', codex: 'Codex', 'claude-code': 'Claude Code' })[toolId]).join('、')}。已核验通过的工具不会重复安装。`
    : '检查不会安装或修改工具。';
  const cancel = document.getElementById('cancel-install-button');
  cancel.disabled = !ui.canCancel;
  cancel.hidden = !ui.showCancel;
  const back = document.getElementById('back-to-checking');
  back.disabled = !ui.canBack;
  back.textContent = flowState?.mode === 'manual' ? '返回模型选择' : '返回工具选择';
  note.hidden = ['complete', 'running', 'cancelling'].includes(installState.phase);
  for (const button of document.querySelectorAll('[data-install-help]')) {
    button.hidden = !installState.plan.some((item) => item.toolId === button.dataset.installHelp) && installState.plan.length > 0;
  }
}

function installEvent(event, state = installState) {
  if (state !== installState || !window.installFlow.transition(state, event)) return false;
  renderInstallState({ rebuild: event.type === 'loaded' });
  return true;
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
  const rows = selected.map((toolId) => {
    const item = tools[toolId];
    return [
      labels[toolId] || toolId,
      item?.found ? '已找到安装文件，正在核验是否真的可用' : '暂未找到安装文件，需要准备',
    ];
  });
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

function updateOfficialChecklistState() {
  const returnButton = document.getElementById('return-from-provider-button');
  if (!returnButton) return;
  returnButton.disabled = !providerPageOpened;
  returnButton.title = providerPageOpened ? '' : '先打开网站并完成创建与导入';
  const reopenButton = document.getElementById('reopen-keys-button');
  if (reopenButton) reopenButton.textContent = providerPageOpened ? '重新打开密钥页' : '打开网站密钥页面';
}

function activeSiteGuide() {
  return window.onboardingFlow.guidePagesForSite(activeSiteConfig?.onboarding?.keysUrl, selectedTools);
}

function renderGuidePhotos(id, photos) {
  const panel = document.getElementById(id);
  if (panel.guidePhotos === photos) return;
  panel.guidePhotos = photos;
  panel.hidden = true;
  const nav = document.createElement('div');
  nav.className = 'guide-photo-actions';
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', '实拍参考图');
  const note = document.createElement('p');
  note.className = 'guide-photo-note';
  note.textContent = '实拍参考 · 请在原窗口操作';
  const preview = document.createElement('img');
  preview.className = 'guide-photo-thumbnail';
  // Images are passive; all controls are outside the screenshot.
  panel.replaceChildren(note, preview, nav);
  function select(index, url) {
    for (const button of nav.querySelectorAll('[data-photo-index]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.photoIndex) === index));
    }
    preview.alt = photos[index][1];
    preview.src = url;
  }
  const zoom = document.createElement('button');
  zoom.type = 'button';
  zoom.className = 'link-button';
  zoom.textContent = '放大图';
  zoom.addEventListener('click', () => {
    const viewer = document.getElementById('guide-photo-viewer');
    viewer.querySelector('h2').textContent = preview.alt;
    viewer.querySelector('img').alt = preview.alt;
    viewer.querySelector('img').src = preview.src;
    viewer.showModal();
  });
  const checks = photos.map(([file]) => {
    const image = new Image();
    image.src = './guide-photos-local/' + file + '.png';
    return image.decode().then(() => image.src, () => null);
  });
  Promise.all(checks).then((urls) => {
    if (panel.guidePhotos !== photos) return;
    const first = urls.findIndex(Boolean);
    if (first === -1) return; // Public packages fall back to text.
    const multiple = urls.filter(Boolean).length > 1;
    for (const [index, [, title]] of photos.entries()) {
      if (!multiple || !urls[index]) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary guide-photo-number';
      button.textContent = String(index + 1);
      button.setAttribute('aria-label', title);
      button.dataset.photoIndex = String(index);
      button.addEventListener('click', () => select(index, urls[index]));
      nav.append(button);
    }
    nav.append(zoom);
    select(first, urls[first]);
    panel.hidden = false;
  });
}

function renderSiteGuide() {
  const guide = activeSiteGuide();
  const card = document.getElementById('site-guide-card');
  document.getElementById('generic-key-guide').classList.toggle('hidden', Boolean(guide));
  document.getElementById('generic-key-help').classList.toggle('hidden', Boolean(guide));
  const showingGuide = Boolean(guide);
  card.classList.toggle('hidden', !showingGuide);
  document.getElementById('keys-opening-panel').classList.toggle('hidden', showingGuide);
  const open = document.getElementById('official-import-button');
  open.disabled = keysOpening === 'opening';
  open.textContent = keysOpening === 'failed' ? '重试打开密钥页' : keysOpening === 'opened' ? '重新打开密钥页' : '打开密钥页';
  document.getElementById('keys-opening-title').textContent = ({ opening: '正在打开浏览器…', failed: '没能打开浏览器', opened: '切到浏览器，在网站继续' })[keysOpening] || '打开网站的密钥页';
  document.getElementById('keys-opening-detail').textContent = keysOpening === 'failed'
    ? '点下方按钮重试。'
    : '接下来在浏览器里操作，不用复制或粘贴密钥。';
  document.getElementById('key-ready-button').hidden = Boolean(guide) || !providerPageOpened;
  if (!showingGuide) return;
  const [prepare, handoff] = guide;
  if (keysOpening === 'idle') renderGuidePhotos('site-guide-photos', [...prepare.photos, ...handoff.photos]);
  const next = document.getElementById('site-guide-next');
  next.disabled = !providerPageOpened || keysOpening === 'opening';
  const reopen = document.getElementById('site-guide-reopen');
  reopen.textContent = open.textContent;
  reopen.className = providerPageOpened ? 'secondary' : 'primary';
  next.className = providerPageOpened ? 'primary' : 'secondary';
  document.getElementById('site-guide-checkpoint').textContent = handoff.checkpoint;
  document.getElementById('site-guide-hint').textContent = '这几步都在浏览器完成。不要复制或粘贴密钥。';
  const steps = [
    ['创建或复用密钥', '有可用密钥就直接用。否则点右上角「创建 API 密钥」，填名称、选分组并保存。'],
    ['从密钥行交接', '在对应密钥行点「⋯」→「CC Switch」。'],
    ['选 Codex 和模型', '先选 Codex，再填名称，选分组可用的主模型。'],
    ['打开 CC Switch', '点网页的「打开 CC Switch」。若浏览器弹出确认，再点「打开」。'],
  ];
  document.getElementById('site-guide-instructions').replaceChildren(...steps.map(([label, detail]) => {
    const item = document.createElement('li');
    const name = document.createElement('strong');
    const description = document.createElement('span');
    name.textContent = label;
    description.textContent = detail;
    item.append(name, description);
    return item;
  }));
}

function renderOfficialChecklist() {
  const status = document.getElementById('official-checklist-status');
  if (!status) return;
  const guided = Boolean(activeSiteGuide());
  document.getElementById('generic-import-checklist').classList.toggle('hidden', guided);
  document.getElementById('site-guide-revisit').hidden = !guided;
  document.getElementById('site-guide-import-preview').classList.toggle('hidden', !guided);
  if (guided) renderGuidePhotos('site-import-photos', window.onboardingFlow.chatNestClientPhotos.import);
  document.getElementById('generic-import-intro').classList.toggle('hidden', guided);
  document.getElementById('official-checklist').classList.toggle('hidden', guided);
  document.getElementById('generic-import-note').classList.toggle('hidden', guided);
  status.textContent = guided ? '' : '当前网站：' + providerDisplayName() + '。助手不会替你确认导入。';
  updateOfficialChecklistState();
}
function updateManualImportCompletion() {
  document.getElementById('official-test-instructions').classList.add('hidden');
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
    startButton.textContent = '查看准备建议';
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

  window.onboarding.onInstallerStatus((payload) => installEvent({ type: 'status', payload }));
  window.onboarding.onInstallerProgress((payload) => installEvent({ type: 'progress', payload }));
  document.getElementById('back-to-checking').addEventListener('click', () => {
    if (window.installFlow.view(installState).canBack) showStep(flowState?.mode === 'manual' ? 'checking' : 'welcome');
  });
  document.getElementById('back-to-connection').addEventListener('click', () => showStep('connection'));
  document.getElementById('back-to-plan').addEventListener('click', async () => {
    showStep('plan');
    if (['ready', 'complete', 'failed', 'cancelled', 'loadFailed'].includes(installState.phase)) await loadInstallPlan();
  });
  document.getElementById('start-button').addEventListener('click', async () => {
    selectedTools = [...document.querySelectorAll('.tool-option input:checked')].map((input) => input.value);
    if (selectedTools.length === 0) {
      document.getElementById('tool-selection-status').textContent = '请至少选择一个工具。';
      document.querySelector('.tool-option input')?.focus();
      return;
    }
    if (flowState?.mode === 'official' && installState.phase !== 'idle' && selectedTools.join() === flowState.selectedTools.join()) {
      showStep('plan');
      if (['ready', 'complete', 'failed', 'cancelled', 'loadFailed'].includes(installState.phase)) await loadInstallPlan();
      return;
    }
    installState = window.installFlow.createState();
    flowState = window.onboardingFlow.createState(selectedTools);
    window.onboardingFlow.setMode(flowState, 'official');
    manualCredentialMode = false;
    providerPageOpened = false;
    officialImportConfirmed = false;
    resetVerification();
    resetConnectionGuide();
    connectionStatus.textContent = '';
    showStep('plan');
    await loadInstallPlan();
  });

  for (const input of document.querySelectorAll('.tool-option input')) {
    input.addEventListener('change', () => { document.getElementById('tool-selection-status').textContent = ''; });
  }

  const connectionStatus = document.getElementById('connection-status');
  const returnFromProviderButton = document.getElementById('return-from-provider-button');
  const keyReadyButton = document.getElementById('key-ready-button');
  const accountReadyButton = document.getElementById('account-ready-button');
  resetConnectionGuide();

  async function openAccountPage(kind) {
    const label = kind === 'register' ? '注册' : '登录';
    const opened = await openProviderPage(`${kind}Url`, connectionStatus, `${label}页面已打开。成功登录后回到助手，点击「我已登录，查看密钥指引」。`);
    if (opened && document.querySelector('[data-step="connection"]').dataset.stage === 'account') {
      accountReadyButton.focus({ preventScroll: true });
    }
  }

  const providerInput = document.getElementById('provider-url');
  providerInput.value = config.brand.website || config.provider.baseUrl || '';
  providerInput.addEventListener('input', renderProviderPreview);
  document.getElementById('recommended-provider-name').textContent = (config.brand.name || '服务网站') + ' · 推荐';
  document.getElementById('recommended-provider-host').textContent = providerInput.value;
  document.getElementById('provider-use-button').addEventListener('click', () => useProviderSite(true));
  document.getElementById('provider-custom-button').addEventListener('click', () => useProviderSite());
  renderProviderPreview();
  document.getElementById('register-button').addEventListener('click', () => openAccountPage('register'));
  document.getElementById('login-button').addEventListener('click', () => openAccountPage('login'));
  accountReadyButton.addEventListener('click', () => {
    connectionStatus.textContent = '';
    connectionStatus.className = 'status-line';
    renderSiteGuide();
    showConnectionStage('key');
  });

  async function openKeysPage() {
    if (!flowState || keysOpening === 'opening') return;
    clearManualCredentials();
    window.onboardingFlow.setMode(flowState, 'official');
    const hadOpened = providerPageOpened;
    const trigger = document.activeElement;
    const checkpoint = activeSiteGuide()
      ? document.querySelector('.onboarding-stage:not(.hidden) .connection-checkpoint')
      : null;
    const feedback = checkpoint?.querySelector('[data-checkpoint-feedback]') || connectionStatus;
    keysOpening = 'opening';
    for (const id of ['site-guide-reopen', 'reopen-keys-button', 'key-back']) document.getElementById(id).disabled = true;
    connectionStatus.textContent = '';
    feedback.textContent = '';
    renderSiteGuide();
    const opened = await openProviderPage('keysUrl', feedback, '');
    keysOpening = opened || providerPageOpened ? 'opened' : 'failed';
    for (const id of ['site-guide-reopen', 'reopen-keys-button', 'key-back']) document.getElementById(id).disabled = false;
    if (opened) providerPageOpened = true;
    if (checkpoint && !opened) feedback.textContent = hadOpened
      ? '没能重新打开。可切回已打开的浏览器窗口，或再试一次。'
      : '没能打开浏览器，请点击「重试打开密钥页」。';
    renderSiteGuide();
    if (document.activeElement === document.body && trigger?.getClientRects().length) trigger.focus({ preventScroll: true });
    if (opened) renderOfficialChecklist();
  }

  document.getElementById('official-import-button').addEventListener('click', openKeysPage);
  document.getElementById('reopen-keys-button').addEventListener('click', openKeysPage);
  document.getElementById('site-guide-reopen').addEventListener('click', openKeysPage);
  function showImportConfirmation() {
    if (!providerPageOpened || flowState?.mode !== 'official') return;
    showConnectionStage('import');
    returnFromProviderButton.hidden = false;
    renderOfficialChecklist();
    updateOfficialChecklistState();
    connectionStatus.textContent = activeSiteGuide() ? '' : '导入后，看到 CC Switch 列表中出现这条连接，再回到这里。';
    connectionStatus.className = 'status-line';
  }
  keyReadyButton.addEventListener('click', showImportConfirmation);
  document.getElementById('site-guide-revisit').addEventListener('click', () => {
    if (!providerPageOpened || !activeSiteGuide()) return;
    connectionStatus.textContent = '';
    showConnectionStage('key');
    renderSiteGuide();
  });
  document.getElementById('site-guide-next').addEventListener('click', showImportConfirmation);
  document.getElementById('account-back').addEventListener('click', () => {
    connectionStatus.textContent = '';
    showConnectionStage('provider');
  });
  document.getElementById('key-back').addEventListener('click', () => {
    connectionStatus.textContent = '';
    showConnectionStage('account');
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
    resetVerification();
    document.querySelector('[data-step="done"] h2').textContent = '启用并测试这条连接';
    document.querySelector('[data-step="done"] .muted').textContent = '你已确认导入。助手还没有验证连接。';
    document.getElementById('official-test-instructions').classList.remove('hidden');
    document.getElementById('import-status').textContent = '';
    document.getElementById('import-status').className = 'status-line';
    document.getElementById('health-status').textContent = '';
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
    officialImportConfirmed = false;
    resetVerification();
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
    await loadInstallPlan();
  });

  async function loadInstallPlan() {
    const state = installState;
    if (!installEvent({ type: 'load' }, state)) return;
    try {
      const review = await window.onboarding.reviewPreparation(selectedTools);
      installEvent({ type: 'loaded', plan: review.plan, review }, state);
    } catch (error) {
      installEvent({ type: 'loadFailed', message: error.message }, state);
    }
  }

  function continueAfterInstall() {
    if (flowState?.mode === 'manual' && window.onboardingFlow.canUseManualImport(flowState)) {
      renderImportActions();
      updateManualImportCompletion();
      showStep('done');
      return;
    }
    showStep('connection');
  }

  for (const button of document.querySelectorAll('[data-install-help]')) {
    button.addEventListener('click', async () => {
      const status = document.getElementById('install-help-status');
      try {
        await window.onboarding.openInstallHelp(button.dataset.installHelp);
        status.textContent = '';
      } catch {
        status.textContent = '无法打开浏览器。请搜索该工具的官方安装说明，或点「需要帮助」。';
      }
    });
  }
  async function recheckPreparation() {
    const state = installState;
    await loadInstallPlan();
    if (state === installState && document.querySelector('[data-step="plan"]:not(.hidden)')) document.getElementById('install-button').focus({ preventScroll: true });
  }
  document.getElementById('recheck-install-button').addEventListener('click', recheckPreparation);
  document.getElementById('install-button').addEventListener('click', async () => {
    const state = installState;
    const action = window.installFlow.actionFor(state.review);
    if (state.phase === 'complete' || (state.phase === 'ready' && action.kind === 'continue')) return continueAfterInstall();
    if (['failed', 'cancelled', 'loadFailed'].includes(state.phase) || (state.phase === 'ready' && action.kind === 'check')) return recheckPreparation();
    if (state.phase !== 'ready' || action.kind !== 'change' || !installEvent({ type: 'start' }, state)) return;
    const attempt = state.attempt;
    let outcome;
    try {
      outcome = { results: await window.onboarding.executeInstallPlan(selectedTools, action.changes) };
    } catch (error) {
      outcome = { error: error.message || '安装失败。' };
    }
    if (installEvent({ type: 'settled', attempt, ...outcome }, state)) {
      document.getElementById('install-button').focus({ preventScroll: true });
    }
  });
  document.getElementById('cancel-install-button').addEventListener('click', async () => {
    const state = installState;
    if (!installEvent({ type: 'cancel' }, state)) return;
    const attempt = state.attempt;
    try {
      const accepted = await window.onboarding.cancelInstall();
      if (!accepted) installEvent({ type: 'cancelFailed', attempt, message: '当前安装任务无法取消，请等待它结束。' }, state);
    } catch (error) {
      installEvent({ type: 'cancelFailed', attempt, message: error.message || '取消安装失败，请稍候重试。' }, state);
    }
  });
  document.getElementById('open-ccswitch-button').addEventListener('click', async () => {
    const status = document.getElementById('import-status');
    status.textContent = '正在打开 CC Switch…';
    status.className = 'status-line';
    try {
      await window.onboarding.openCcswitch();
      status.textContent = officialImportConfirmed
        ? '已请求打开 CC Switch。请在列表里确认连接是否「使用中」。'
        : '已请求打开 CC Switch。请在应用里检查配置。';
      status.className = 'status-line';
    } catch (error) {
      status.textContent = error.message || '无法打开 CC Switch。';
      status.className = 'status-line error';
    }
  });
  for (const name of verificationFields) {
    verificationInput(name).addEventListener('change', () => {
      if (name === 'active' || name === 'reachable' || (name === 'reply' && !verificationInput('reply').checked)) {
        if (name !== 'reply') verificationInput('reply').checked = false;
        verificationInput('log').checked = false;
      }
      verificationInput('log').disabled = !verificationInput('reply').checked;
      renderVerification();
    });
  }
  document.getElementById('verification-next').addEventListener('click', () => {
    const status = verificationStatus();
    if (verificationPage === 'ccswitch' && status !== 'ccswitch') verificationPage = 'codex';
    else if (verificationPage === 'codex' && status === 'complete') verificationPage = 'result';
    else return;
    renderVerification(true);
  });
  document.getElementById('verification-back').addEventListener('click', () => {
    if (verificationPage === 'ccswitch') {
      showStep('connection');
      showImportConfirmation();
      return;
    }
    if (verificationPage === 'result') {
      verificationInput('reply').checked = false;
      verificationInput('log').checked = false;
      verificationInput('log').disabled = true;
      verificationPage = 'codex';
    } else {
      verificationPage = 'ccswitch';
    }
    renderVerification(true);
  });
  document.getElementById('verification-open-ccswitch').addEventListener('click', async () => {
    const feedback = document.getElementById('verification-status');
    const button = document.getElementById('verification-open-ccswitch');
    button.disabled = true;
    feedback.className = 'status-line';
    feedback.textContent = '正在打开 CC Switch…';
    try {
      await window.onboarding.openCcswitch();
      if (verificationPage === 'ccswitch') feedback.textContent = '已请求打开 CC Switch，请在客户端核对。';
    } catch {
      if (verificationPage === 'ccswitch') {
        feedback.className = 'status-line error';
        feedback.textContent = '无法打开 CC Switch，请从 Windows 开始菜单打开，或在这里重试。';
      }
    } finally {
      button.disabled = false;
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
    installState = window.installFlow.createState();
    providerPageOpened = false;
    officialImportConfirmed = false;
    flowState = null;
    document.getElementById('return-from-provider-button').hidden = true;
    document.getElementById('key-ready-button').hidden = true;
    const officialImportButton = document.getElementById('official-import-button');
    officialImportButton.textContent = '打开密钥页';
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
