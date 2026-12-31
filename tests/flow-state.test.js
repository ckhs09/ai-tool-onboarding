const test = require('node:test');
const assert = require('node:assert/strict');
const flow = require('../apps/desktop/renderer/flow-state.js');

test('registration, login and tutorial pages do not unlock official confirmation', () => {
  const state = flow.createState(['codex']);
  flow.setPage(state, 'registerUrl');
  assert.equal(state.keysPageOpened, false);
  assert.equal(flow.canConfirmOfficial(state), false);
  flow.setPage(state, 'loginUrl');
  flow.setPage(state, 'tutorialUrl');
  assert.equal(flow.canConfirmOfficial(state), false);
});

test('official confirmation requires the keys page and every selected tool', () => {
  const state = flow.createState(['codex', 'claude-code']);
  flow.setPage(state, 'keysUrl');
  assert.equal(flow.canConfirmOfficial(state), false);
  flow.markOfficialTool(state, 'codex', true);
  assert.equal(flow.canConfirmOfficial(state), false);
  flow.markOfficialTool(state, 'claude', true);
  assert.equal(flow.canConfirmOfficial(state), true);
});

test('official tool checklist cannot be changed before the keys page', () => {
  const state = flow.createState(['codex']);
  assert.equal(flow.markOfficialTool(state, 'codex', true), false);
  assert.equal(flow.canConfirmOfficial(state), false);
});

test('switching modes clears the other mode progress', () => {
  const state = flow.createState(['codex']);
  flow.setPage(state, 'keysUrl');
  flow.markOfficialTool(state, 'codex', true);
  flow.setMode(state, 'manual');
  assert.equal(state.keysPageOpened, false);
  assert.equal(state.checklist.codex, false);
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
