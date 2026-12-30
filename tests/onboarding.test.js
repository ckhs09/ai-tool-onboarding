const test = require('node:test');
const assert = require('node:assert/strict');
const { executeInstallSequence } = require('../packages/core/src/onboarding');

function environment({ installed = [] } = {}) {
  return {
    tools: Object.fromEntries(['ccswitch', 'codex', 'claude-code'].map((id) => [id, {
      found: installed.includes(id), path: installed.includes(id) ? `${id}.exe` : null,
    }])),
    runtime: { nodeCommand: { found: false }, npmCommand: { found: false } },
  };
}

test('executes CC Switch before selected tools and stops after a failure', async () => {
  const calls = [];
  const statuses = [];
  let round = 0;
  const outcome = await executeInstallSequence({
    selectedTools: ['codex', 'claude-code'],
    config: { features: { ccswitch: true }, downloads: {} },
    destinationDir: 'C:\\temp',
    detectEnvironmentImpl: async () => environment({ installed: round++ > 2 ? ['ccswitch'] : [] }),
    verifyToolImpl: async () => ({ ok: false }),
    executeInstallImpl: async (toolId) => {
      calls.push(toolId);
      if (toolId === 'codex') throw new Error('Codex test failure');
      return { ok: true };
    },
    onStatus: (status) => statuses.push(status),
  });
  assert.deepEqual(calls, ['ccswitch', 'codex']);
  assert.equal(outcome.results.at(-1).ok, false);
  assert.equal(outcome.results.at(-1).toolId, 'codex');
  assert.equal(statuses.some((item) => item.status === 'failed' && item.toolId === 'codex'), true);
});

test('skips an already verified CC Switch installation', async () => {
  const calls = [];
  const outcome = await executeInstallSequence({
    selectedTools: ['codex'],
    config: { features: { ccswitch: true }, downloads: {} },
    destinationDir: 'C:\\temp',
    detectEnvironmentImpl: async () => environment({ installed: ['ccswitch'] }),
    verifyToolImpl: async (toolId) => ({ ok: toolId === 'ccswitch' }),
    executeInstallImpl: async (toolId) => { calls.push(toolId); return { ok: true }; },
  });
  assert.deepEqual(calls, ['codex']);
  assert.equal(outcome.results[0].skipped, true);
});

test('passes per-tool mirror configuration to the installer', async () => {
  let options;
  await executeInstallSequence({
    selectedTools: ['codex'],
    config: { features: { ccswitch: false }, downloads: { codex: { releaseApiUrl: 'https://mirror/api', mirrorBaseUrl: 'https://mirror/files', fallbackUrls: ['https://backup/codex.exe'] } } },
    destinationDir: 'C:\\temp',
    detectEnvironmentImpl: async () => environment(),
    verifyToolImpl: async () => ({ ok: false }),
    executeInstallImpl: async (_toolId, received) => { options = received; return { ok: true }; },
  });
  assert.equal(options.releaseApiUrl, 'https://mirror/api');
  assert.equal(options.mirrorBaseUrl, 'https://mirror/files');
  assert.deepEqual(options.fallbackUrls, ['https://backup/codex.exe']);
});

test('reports cancellation instead of treating it as a generic install failure', async () => {
  const controller = new AbortController();
  const outcome = await executeInstallSequence({
    selectedTools: ['codex'],
    config: { features: { ccswitch: false }, downloads: {} },
    destinationDir: 'C:\\temp',
    detectEnvironmentImpl: async () => environment(),
    verifyToolImpl: async () => ({ ok: false }),
    executeInstallImpl: async () => { controller.abort(); throw new Error('安装已取消。'); },
    signal: controller.signal,
  });
  assert.equal(outcome.results[0].cancelled, true);
});
