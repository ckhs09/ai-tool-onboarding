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

test('site-specific instructions do not leak into other websites or tool selections', () => {
  for (const url of ['https://api.chatnest.top.example.com/keys', 'http://api.chatnest.top/keys', 'https://api.chatnest.top/sign-in', 'https://test@api.chatnest.top/keys', 'not a url']) {
    assert.equal(flow.guidePagesForSite(url, ['codex']), null);
  }
  assert.equal(flow.guidePagesForSite('https://api.chatnest.top/keys', ['claude-code']), null);
  assert.equal(flow.guidePagesForSite('https://api.chatnest.top/keys', ['codex', 'claude-code']), null);
});

test('ChatNest photos match the order of the written browser and client actions', () => {
  const pages = flow.guidePagesForSite('https://api.chatnest.top/keys', ['codex']);
  assert.deepEqual(pages.map(page => page.id), ['prepare', 'handoff']);
  for (const { instructions, checkpoint } of pages) {
    assert.equal(instructions.length, 3);
    assert.ok(checkpoint.length > 0);
    assert.doesNotMatch(instructions.flat().join(" "), /标准组|gpt-5\.6|gpt-6\.3-astra/);
  }
  assert.equal(flow.guidePagesForSite('https://api.chatnest.top/keys', ['claude-code']), null);
});

test('real capture references cover all ten steps in order', () => {
  const pages = flow.guidePagesForSite('https://api.chatnest.top/keys', ['codex']);
  const photos = [...pages.flatMap(page => page.photos), ...flow.chatNestClientPhotos.import, ...flow.chatNestClientPhotos.verify];
  assert.deepEqual(photos.map(([name]) => Number(name.slice(0, 2))), Array.from({ length: 10 }, (_, i) => i + 1));
  assert.match(pages[1].instructions.flat().join(' '), /先切到 Codex.*打开 CC Switch.*浏览器.*「打开」/);
});

test('ChatNest verification distinguishes CC Switch, Codex reply, and route evidence', () => {
  const { verificationStatus } = require('../apps/desktop/renderer/flow-state');
  assert.equal(verificationStatus({ active: false, reachable: true, reply: true, log: true }), 'ccswitch');
  assert.equal(verificationStatus({ active: true, reachable: false, reply: true, log: true }), 'ccswitch');
  assert.equal(verificationStatus({ active: true, reachable: true, reply: false, log: true }), 'codex');
  assert.equal(verificationStatus({ active: true, reachable: true, reply: true, log: false }), 'log-pending');
  assert.equal(verificationStatus({ active: true, reachable: true, reply: true, log: true }), 'complete');
});
