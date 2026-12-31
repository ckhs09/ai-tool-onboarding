const test = require('node:test');
const assert = require('node:assert/strict');
const flow = require('../apps/desktop/renderer/flow-state.js');

test('registration, login and tutorial pages do not unlock the official handoff', () => {
  const state = flow.createState(['codex']);
  flow.setPage(state, 'registerUrl');
  flow.setPage(state, 'loginUrl');
  flow.setPage(state, 'tutorialUrl');
  assert.equal(state.keysPageOpened, false);
  assert.equal(flow.canConfirmOfficial(state), false);
});

test('official handoff requires opening New API and returning to the assistant', () => {
  const state = flow.createState(['codex', 'claude-code']);
  assert.equal(flow.markReturnedFromProvider(state), false);
  flow.setPage(state, 'keysUrl');
  assert.equal(flow.canConfirmOfficial(state), false);
  assert.equal(flow.markReturnedFromProvider(state), true);
  assert.equal(flow.canConfirmOfficial(state), false);
  assert.equal(flow.acknowledgeOfficialImport(state), true);
  assert.equal(flow.canConfirmOfficial(state), true);
});

test('switching modes clears official handoff progress', () => {
  const state = flow.createState(['codex']);
  flow.setPage(state, 'keysUrl');
  flow.markReturnedFromProvider(state);
  flow.setMode(state, 'manual');
  assert.equal(state.keysPageOpened, false);
  assert.equal(state.returnedFromProvider, false);
  assert.equal(flow.canConfirmOfficial(state), false);
  flow.markManualValidation(state, true);
  assert.equal(flow.canUseManualImport(state), true);
  flow.setMode(state, 'official');
  assert.equal(flow.canUseManualImport(state), false);
});

test('invalid manual validation cannot unlock manual import', () => {
  const state = flow.createState(['codex']);
  flow.markManualValidation(state, false);
  assert.equal(state.mode, 'official');
  assert.equal(flow.canUseManualImport(state), false);
  flow.markManualValidation(state, true);
  assert.equal(flow.canUseManualImport(state), true);
});