(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.onboardingFlow = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function createState(selectedTools) {
    const tools = Array.from(new Set(selectedTools || []));
    return {
      mode: 'official',
      selectedTools: tools,
      keysPageOpened: false,
      returnedFromProvider: false,
      officialImportAcknowledged: false,
      manualKeyValidated: false,
    };
  }
  function clearOfficialProgress(state) {
    state.keysPageOpened = false;
    state.returnedFromProvider = false;
    state.officialImportAcknowledged = false;
  }
  function setPage(state, page) {
    if (page === 'keysUrl') state.keysPageOpened = true;
    return state;
  }
  function setMode(state, mode) {
    if (!['official', 'manual'].includes(mode)) throw new Error('Invalid onboarding mode.');
    state.mode = mode;
    state.manualKeyValidated = false;
    clearOfficialProgress(state);
    return state;
  }
  function markManualValidation(state, valid) {
    state.mode = valid ? 'manual' : 'official';
    state.manualKeyValidated = Boolean(valid);
    if (!valid) clearOfficialProgress(state);
    return state;
  }
  function markReturnedFromProvider(state) {
    if (state.mode !== 'official' || !state.keysPageOpened) return false;
    state.returnedFromProvider = true;
    return true;
  }
  function acknowledgeOfficialImport(state) {
    if (state.mode !== 'official' || !state.returnedFromProvider) return false;
    state.officialImportAcknowledged = true;
    return true;
  }
  function canConfirmOfficial(state) {
    return state.mode === 'official' && state.returnedFromProvider && state.officialImportAcknowledged;
  }
  function canUseManualImport(state) {
    return state.mode === 'manual' && state.manualKeyValidated;
  }
  function verificationStatus(evidence) {
    if (!evidence.active || !evidence.reachable) return 'ccswitch';
    if (!evidence.reply) return 'codex';
    return evidence.log ? 'complete' : 'log-pending';
  }

  // These pages explain the external UI; viewing them does not confirm any action.
  const chatNestGuidePages = Object.freeze([
    { id: 'prepare', title: '创建一把给 Codex 用的密钥', action: '下一步：网页交接', checkpoint: '保存后，密钥列表应出现新的一行。若仍是登录页，请先在网站登录。', hint: '不用复制密钥。已有可用密钥可跳过创建。', instructions: [
      ['打开创建面板', '在「API 密钥」页右上角点「创建 API 密钥」。'],
      ['在右侧填写表单', '填名称，选账号可用且支持所需模型的分组，再按需设置有效期和额度。'],
      ['保存并回到列表', '提交表单，确认新的一行已出现。'],
    ], photos: [['01-keys-create-entry', '列表右上角的创建入口'], ['02-keys-create-form', '右侧的创建表单']] },
    { id: 'handoff', title: '从网页打开 CC Switch', action: '下一步：客户端确认', checkpoint: '看到 CC Switch 的「确认导入供应商配置」窗口，再继续。', hint: '这几步都在浏览器完成，不用来回切换。', instructions: [
      ['打开密钥行菜单', '在对应密钥的「操作」列点「⋯」→「CC Switch」。'],
      ['先切到 Codex', '在「填入 CC Switch」里选 Codex，再填写名称、选择当前分组可用的主模型。'],
      ['打开 CC Switch', '点网页里的「打开 CC Switch」。若浏览器另弹确认，核对是刚才发起的操作，再点「打开」。'],
    ], photos: [['03-keys-cc-switch-menu', '密钥行的 CC Switch 菜单'], ['04-handoff-application-choice', '应用选项里找到 Codex'], ['05-handoff-codex-model', '切到 Codex 后的名称和主模型'], ['06-browser-open-prompt', '浏览器弹窗里的「打开」']] },
  ]);
  const chatNestClientPhotos = Object.freeze({
    import: [['07-client-import-confirmation', 'CC Switch 的导入确认框']],
    verify: [['08-client-provider-active', '同名供应商显示「使用中」'], ['09-client-test-menu', '行尾菜单里的「检测连通」'], ['10-client-test-result', '检测后的「连通正常」提示']],
  });

  function guidePagesForSite(keysUrl, selectedTools) {
    if (selectedTools?.length !== 1 || selectedTools[0] !== 'codex') return null;
    try {
      const url = new URL(keysUrl);
      if (url.origin === 'https://api.chatnest.top' && !url.username && !url.password && /^\/keys\/?$/.test(url.pathname)) return chatNestGuidePages;
    } catch { /* An unknown site keeps the generic guide. */ }
    return null;
  }

  return { verificationStatus, guidePagesForSite, chatNestClientPhotos, createState, setPage, setMode, markManualValidation, markReturnedFromProvider, acknowledgeOfficialImport, canConfirmOfficial, canUseManualImport };
});
