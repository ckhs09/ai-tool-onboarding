const test = require('node:test');
const assert = require('node:assert/strict');
const { platformKey, resolveLatestCodexRelease } = require('../packages/tools/codex/release');

test('maps Windows x64 to the Codex standalone target', () => {
  assert.equal(platformKey({ platform: 'win32', arch: 'x64' }), 'x86_64-pc-windows-msvc');
});

test('resolves the Windows Codex standalone asset and digest', async () => {
  const result = await resolveLatestCodexRelease({
    platform: 'win32',
    arch: 'x64',
    releaseApiUrl: 'https://api.example/codex/releases/latest',
    fetchImpl: async () => new Response(JSON.stringify({
      tag_name: 'rust-v0.180.0',
      published_at: '2026-12-23T01:47:07Z',
      assets: [
        { name: 'codex-aarch64-pc-windows-msvc.exe', browser_download_url: 'https://download.example/arm.exe', digest: `sha256:${'a'.repeat(64)}` },
        { name: 'codex-x86_64-pc-windows-msvc.exe', browser_download_url: 'https://download.example/x64.exe', digest: `sha256:${'b'.repeat(64)}`, size: 123 },
      ],
    }), { status: 200 }),
  });
  assert.equal(result.version, 'rust-v0.180.0');
  assert.equal(result.fileName, 'codex-x86_64-pc-windows-msvc.exe');
  assert.equal(result.digest, 'b'.repeat(64));
  assert.equal(result.size, 123);
});

test('rewrites only the Codex release host for a configured mirror', async () => {
  const result = await resolveLatestCodexRelease({
    platform: 'win32',
    arch: 'x64',
    mirrorBaseUrl: 'https://mirror.example/',
    fetchImpl: async () => new Response(JSON.stringify({
      tag_name: 'test',
      assets: [{ name: 'codex-x86_64-pc-windows-msvc.exe', browser_download_url: 'https://github.com/openai/codex/releases/download/test/codex.exe', digest: `sha256:${'d'.repeat(64)}` }],
    }), { status: 200 }),
  });
  assert.equal(result.url, 'https://mirror.example/openai/codex/releases/download/test/codex.exe');
});
