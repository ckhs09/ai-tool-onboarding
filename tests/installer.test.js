const test = require('node:test');
const assert = require('node:assert/strict');
const { getInstallPlan, resolveInstallManifest, executeInstall } = require('../packages/core/src/installer');

test('returns safe, explicit install manifests', () => {
  const plan = getInstallPlan(['ccswitch', 'codex', 'claude-code']);
  assert.equal(plan.length, 3);
  assert.equal(plan[0].status, 'release-resolver-ready');
  assert.equal(plan[1].kind, 'release-binary');
  assert.equal(plan[2].kind, 'verified-archive');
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

test('supports explicit CC Switch metadata URLs without using the GitHub parser', async () => {
  const manifest = await resolveInstallManifest('ccswitch', {
    platform: 'win32',
    arch: 'x64',
    metadataUrl: 'https://mirror.example/ccswitch/latest.json',
    fetchImpl: async (url) => {
      assert.equal(url, 'https://mirror.example/ccswitch/latest.json');
      return new Response(JSON.stringify({
        version: '4.0.66',
        platforms: { 'windows-x86_64': { url: 'https://download.example/ccswitch-4.0.66.msi', digest: 'd'.repeat(64) } },
      }), { status: 200 });
    },
  });
  assert.equal(manifest.version, '4.0.66');
  assert.equal(manifest.digest, 'd'.repeat(64));
});


test('validates a publishable site config without allowing secret fields', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { assertSafeSiteConfig } = require('../scripts/package-windows');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-onboarding-package-'));
  const valid = path.join(root, 'valid.json');
  fs.writeFileSync(valid, JSON.stringify({ provider: { baseUrl: 'https://relay.example.com' } }));
  assert.doesNotThrow(() => assertSafeSiteConfig(valid));
  const invalid = path.join(root, 'invalid.json');
  fs.writeFileSync(invalid, JSON.stringify({ provider: { baseUrl: 'https://relay.example.com', apiKey: 'sk-secret' } }));
  assert.throws(() => assertSafeSiteConfig(invalid), /secret field|敏感字段/);
  fs.rmSync(root, { recursive: true, force: true });
});

test('rejects example.com and public HTTP publish configs', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { assertSafeSiteConfig } = require('../scripts/package-windows');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-onboarding-package-url-'));
  const example = path.join(root, 'example.json');
  fs.writeFileSync(example, JSON.stringify({ provider: { baseUrl: 'https://example.com' } }));
  assert.throws(() => assertSafeSiteConfig(example), /example.com/);
  const http = path.join(root, 'http.json');
  fs.writeFileSync(http, JSON.stringify({ provider: { baseUrl: 'http://relay.example.com' } }));
  assert.throws(() => assertSafeSiteConfig(http), /HTTPS/);
  const disabled = path.join(root, 'ccswitch-disabled.json');
  fs.writeFileSync(disabled, JSON.stringify({ provider: { baseUrl: 'https://relay.example.com' }, features: { ccswitch: false } }));
  assert.throws(() => assertSafeSiteConfig(disabled), /requires CC Switch/);
  fs.rmSync(root, { recursive: true, force: true });
});

test('uses pinned upstream metadata when GitHub release info times out', async () => {
  const { pinned } = require('../packages/core/src/release-fallback');
  const result = await executeInstall('codex', {
    platform: 'win32', arch: 'x64', metadataTimeoutMs: 10,
    fetchImpl: async (_url, { signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
  });
  assert.equal(result.manifest.metadataFallback, true);
  assert.equal(result.manifest.url, pinned.codex.url);
  assert.equal(result.manifest.digest, pinned.codex.digest);
});

test('tries the upstream binary first and rejects a tampered mirror download', async (t) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const directory = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'onboarding-mirror-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const { pinned } = require('../packages/core/src/release-fallback');
  const file = pinned.ccswitch;
  const calls = [];
  await assert.rejects(executeInstall('ccswitch', {
    platform: 'win32', arch: 'x64', dryRun: false, installPackage: false, retryCount: 0, destinationDir: directory,
    fetchImpl: async (url) => {
      calls.push(url);
      if (url.startsWith('https://api.github.com/')) return Response.json({ tag_name: file.version, assets: [{
        name: file.fileName, browser_download_url: file.url, digest: `sha256:${file.digest}`,
      }] });
      if (url === file.url) return new Response('', { status: 503 });
      return new Response('unverified contents');
    },
  }), /SHA-256 verification/);
  assert.deepEqual(calls.slice(1), [file.url, `https://gh.monlor.com/${file.url}`]);
  assert.deepEqual(fs.readdirSync(directory), []);
});

test('Claude Code tries the official package then rejects a tampered mirror before extraction', async (t) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'onboarding-claude-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { claudePackage } = require('../packages/core/src/claude-package');
  const urls = [];
  const phases = [];
  await assert.rejects(executeInstall('claude-code', {
    platform: 'win32', arch: 'x64', dryRun: false, destinationDir: root,
    installDir: path.join(root, 'bin'), addToPath: false, retryCount: 0,
    onProgress: ({ phase }) => phases.push(phase),
    fetchImpl: async (url) => {
      urls.push(url);
      return url === claudePackage.url ? new Response(null, { status: 503 }) : new Response('not the official archive');
    },
  }), /SHA-256 verification/);
  assert.deepEqual(urls, [claudePackage.url, claudePackage.mirror]);
  assert.ok(!phases.includes('extracting'));
  assert.deepEqual(fs.readdirSync(root), []);
});
