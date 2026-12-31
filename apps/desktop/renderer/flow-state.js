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
      checklist: Object.fromEntries(tools.map((tool) => [tool === 'claude-code' ? 'claude' : tool, false])),
      manualKeyValidated: false,
    };
  }
  function clearOfficialProgress(state) {
    state.keysPageOpened = false;
    for (const key of Object.keys(state.checklist)) state.checklist[key] = false;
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
  function markOfficialTool(state, appId, checked) {
    if (state.mode !== 'official' || !state.keysPageOpened || !(appId in state.checklist)) return false;
    state.checklist[appId] = Boolean(checked);
    return true;
  }
  function canConfirmOfficial(state) {
    const values = Object.values(state.checklist);
    return state.mode === 'official' && state.keysPageOpened && values.length > 0 && values.every(Boolean);
  }
  function canUseManualImport(state) {
    return state.mode === 'manual' && state.manualKeyValidated;
  }
  return { createState, setPage, setMode, markManualValidation, markOfficialTool, canConfirmOfficial, canUseManualImport };
});
