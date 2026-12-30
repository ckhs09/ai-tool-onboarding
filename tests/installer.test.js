const test = require('node:test');
const assert = require('node:assert/strict');
const { getInstallPlan, resolveInstallManifest, executeInstall } = require('../packages/core/src/installer');

test('returns safe, explicit install manifests', () => {
  const plan = getInstallPlan(['ccswitch', 'codex', 'claude-code']);
  assert.equal(plan.length, 3);
  assert.equal(plan[0].status, 'release-resolver-ready');
  assert.equal(plan[1].kind, 'release-binary');
  assert.equal(plan[2].kind, 'winget');
});

test('does not execute install commands in dry-run mode', async () => {
  const result = await executeInstall('codex', {
    platform: 'win32',
    arch: 'x64',
    releaseApiUrl: 'https://api.example/codex/releases/latest',
    fetchImpl: async () => new Response(JSON.stringify({
      tag_name: 'rust-v-test',
      assets: [{
        name: 'codex-x86_64-pc-windows-msvc.exe',
        browser_download_url: 'https://download.example/codex.exe',
        digest: `sha256:${'c'.repeat(64)}`,
        size: 123,
      }],
    }), { status: 200 }),
  });
  assert.equal(result.dryRun, true);
  assert.equal(result.manifest.kind, 'release-binary');
  assert.equal(result.manifest.digest, 'c'.repeat(64));
});

test('resolves the CC Switch installer metadata without downloading it', async () => {
  const manifest = await resolveInstallManifest('ccswitch', {
    platform: 'win32',
    arch: 'x64',
    latestUrl: 'https://mirror.example/latest.json',
    fetchImpl: async () => new Response(JSON.stringify({
      version: '4.0.65',
      platforms: { 'windows-x86_64': { url: 'https://download.example/ccswitch.msi', signature: 'sig' } },
    }), { status: 200 }),
  });
  assert.equal(manifest.version, '4.0.65');
  assert.equal(manifest.url, 'https://download.example/ccswitch.msi');
  assert.equal(manifest.signature, 'sig');
});

test('builds a CC Switch dry-run manifest from release metadata', async () => {
  const { executeInstall } = require('../packages/core/src/installer');
  const result = await executeInstall('ccswitch', {
    releaseApiUrl: 'https://api.example/releases/latest',
    fetchImpl: async () => new Response(JSON.stringify({
      tag_name: 'v4.0.65',
      assets: [{
        name: 'CC-Switch-v4.0.65-Windows.msi',
        browser_download_url: 'https://download.example/ccswitch.msi',
        digest: `sha256:${'b'.repeat(64)}`,
      }],
    }), { status: 200 }),
  });
  assert.equal(result.dryRun, true);
  assert.equal(result.manifest.digest, 'b'.repeat(64));
});
