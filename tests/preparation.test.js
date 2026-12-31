const test = require('node:test');
const assert = require('node:assert/strict');
const { reviewPreparation, checkInstallPrerequisites, getPlatformCheck } = require('../packages/core/src/preparation');
const { actionFor } = require('../apps/desktop/renderer/install-state');
const { executeInstallSequence } = require('../packages/core/src/onboarding');

const platform = getPlatformCheck('win32', 'x64', 'Windows 11 Pro');
const readySwitch = { found: true, protocolRegistered: true, protocolMatches: true };
const readyCli = { found: true, source: 'PATH' };
const base = { platform, selectedTools: ['codex'], config: {} };
const scan = (tools) => async () => ({ tools });

test('supported desktop Windows is distinguished from old Windows and Server', () => {
  assert.equal(platform.state, 'ready');
  for (const version of ['Windows 7', 'Windows Server 2022']) assert.equal(getPlatformCheck('win32', 'x64', version).state, 'blocked');
});

test('ready review uses verification evidence and needs no installation checks or action', async () => {
  const review = await reviewPreparation({ ...base, detect: scan({ ccswitch: readySwitch, codex: readyCli }), verify: async () => ({ ok: true }), check: async (ids) => { assert.deepEqual(ids, []); return platform; } });
  assert.equal(actionFor(review).kind, 'continue');
});

test('missing and repair results receive different authorized actions and visible explanations', async () => {
  const review = await reviewPreparation({ ...base, detect: scan({ ccswitch: { ...readySwitch, protocolRegistered: false }, codex: { found: false } }), verify: async () => ({ ok: false }), check: async () => platform });
  assert.match(review.tools.ccswitch.detail, /未注册/);
  assert.match(review.tools.codex.detail, /未找到/);
  assert.deepEqual(actionFor(review).changes, [{ toolId: 'ccswitch', state: 'repair' }, { toolId: 'codex', state: 'missing' }]);
});

test('scan errors and commands available only by file path do not authorize installing', async () => {
  const review = await reviewPreparation({ ...base, detect: scan({ ccswitch: { found: false, uncertain: true }, codex: { found: true, source: 'known-path' } }), verify: async () => ({ ok: true }) });
  assert.equal(review.tools.ccswitch.state, 'unknown');
  assert.equal(review.tools.codex.state, 'path');
  assert.equal(actionFor(review).kind, 'check');
});

test('low disk and missing Windows archive support show recovery without permitting automatic install', async () => {
  const low = await checkInstallPrerequisites(['codex'], { platform, statfs: async () => ({ bavail: 1, bsize: 4096 }) });
  assert.equal(low.state, 'blocked');
  assert.match(low.detail, /释放空间/);
  const noArchiveTool = await checkInstallPrerequisites(['claude-code'], { platform, statfs: async () => ({ bavail: 1048576, bsize: 4096 }), access: async () => { throw new Error('not found'); } });
  assert.equal(noArchiveTool.state, 'blocked');
  assert.match(noArchiveTool.detail, /解包工具/);
  assert.equal(actionFor({ computer: low, tools: { codex: { state: 'missing' } } }).kind, 'check');
});

test('an approved missing install cannot become a repair after state changes', async () => {
  const outcome = await executeInstallSequence({ selectedTools: ['codex'], config: { features: { ccswitch: false } }, approvedChanges: new Map([['codex', 'missing']]), detectEnvironmentImpl: scan({ codex: readyCli }), verifyToolImpl: async () => ({ ok: false }), executeInstallImpl: async () => assert.fail('must not install') });
  assert.equal(outcome.results[0].ok, false);
  assert.match(outcome.results[0].error, /重新检查/);
});

test('a successful installer cannot claim ready if command still is not on PATH', async () => {
  let scans = 0;
  const outcome = await executeInstallSequence({ selectedTools: ['codex'], config: { features: { ccswitch: false } }, approvedChanges: new Map([['codex', 'missing']]), detectEnvironmentImpl: async () => ({ tools: { codex: ++scans === 1 ? { found: false } : { found: true, source: 'known-path' } } }), verifyToolImpl: async () => ({ ok: true }), executeInstallImpl: async () => ({ installed: true }) });
  assert.equal(outcome.results[0].ok, false);
  assert.match(outcome.results[0].error, /终端搜索路径/);
});
