const test = require('node:test');
const assert = require('node:assert/strict');
const { platformKey, resolveLatestRelease } = require('../packages/tools/ccswitch/release');

test('maps Windows x64 to the CC Switch release key', () => {
  assert.equal(platformKey({ platform: 'win32', arch: 'x64' }), 'windows-x86_64');
});

test('resolves a release asset and preserves its signature metadata', async () => {
  const result = await resolveLatestRelease({
    platform: 'win32',
    arch: 'x64',
    latestUrl: 'https://mirror.example/latest.json',
    fetchImpl: async () => new Response(JSON.stringify({
      version: '4.0.65',
      pub_date: '2026-12-29T00:00:00Z',
      platforms: {
        'windows-x86_64': {
          url: 'https://github.com/farion1231/cc-switch/releases/download/v4.0.65/CC-Switch-v4.0.65-Windows.msi',
          signature: 'signature-data',
        },
      },
    }), { status: 200 }),
  });
  assert.equal(result.version, '4.0.65');
  assert.equal(result.platform, 'windows-x86_64');
  assert.equal(result.signature, 'signature-data');
});

test('rewrites only the host when a mirror is configured', async () => {
  const result = await resolveLatestRelease({
    platform: 'win32',
    arch: 'x64',
    mirrorBaseUrl: 'https://download.example.com/',
    fetchImpl: async () => new Response(JSON.stringify({
      version: '1',
      platforms: { 'windows-x86_64': { url: 'https://github.com/upstream/release/file.msi' } },
    }), { status: 200 }),
  });
  assert.equal(result.url, 'https://download.example.com/upstream/release/file.msi');
});

test('resolves a Windows MSI with a GitHub-provided SHA-256 digest', async () => {
  const result = await require('../packages/tools/ccswitch/release').resolveLatestGitHubRelease({
    platform: 'win32',
    arch: 'x64',
    fetchImpl: async () => new Response(JSON.stringify({
      tag_name: 'v4.0.65',
      published_at: '2026-12-29T00:00:00Z',
      assets: [{
        name: 'CC-Switch-v4.0.65-Windows.msi',
        browser_download_url: 'https://download.example/ccswitch.msi',
        digest: `sha256:${'a'.repeat(64)}`,
      }],
    }), { status: 200 }),
  });
  assert.equal(result.fileName, 'CC-Switch-v4.0.65-Windows.msi');
  assert.equal(result.digest, 'a'.repeat(64));
});
