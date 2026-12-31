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
  return { createState, setPage, setMode, markManualValidation, markReturnedFromProvider, acknowledgeOfficialImport, canConfirmOfficial, canUseManualImport };
});
