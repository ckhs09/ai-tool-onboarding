const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { downloadAndVerify } = require('../packages/core/src/download');

test('downloads and verifies an installer before finalizing it', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-onboarding-'));
  const content = Buffer.from('safe-test-installer');
  const digest = crypto.createHash('sha256').update(content).digest('hex');
  const result = await downloadAndVerify({
    url: 'https://download.example/installer.msi',
    destinationDir: tempDir,
    fileName: 'installer.msi',
    expectedSha256: digest,
    fetchImpl: async () => new Response(content, { status: 200, headers: { 'content-length': String(content.length) } }),
  });
  assert.equal(fs.readFileSync(result.path, 'utf8'), 'safe-test-installer');
  assert.equal(result.sha256, digest);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('rejects a hash mismatch and removes the partial file', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-onboarding-'));
  await assert.rejects(() => downloadAndVerify({
    url: 'https://download.example/installer.msi',
    destinationDir: tempDir,
    fileName: 'installer.msi',
    expectedSha256: '0'.repeat(64),
    retryCount: 0,
    fetchImpl: async () => new Response('wrong-content', { status: 200 }),
  }), /SHA-256 verification/);
  assert.deepEqual(fs.readdirSync(tempDir), []);
  fs.rmSync(tempDir, { recursive: true, force: true });
});


test('retries and falls back to a second download source', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-onboarding-'));
  const content = Buffer.from('fallback-installer');
  const digest = crypto.createHash('sha256').update(content).digest('hex');
  const calls = [];
  const result = await downloadAndVerify({
    url: 'https://primary.example/installer.msi',
    fallbackUrls: ['https://mirror.example/installer.msi'],
    destinationDir: tempDir,
    fileName: 'installer.msi',
    expectedSha256: digest,
    retryCount: 0,
    fetchImpl: async (url) => {
      calls.push(url);
      if (url.includes('primary')) return new Response('unavailable', { status: 503 });
      return new Response(content, { status: 200, headers: { 'content-length': String(content.length) } });
    },
  });
  assert.equal(result.url, 'https://mirror.example/installer.msi');
  assert.deepEqual(calls, ['https://primary.example/installer.msi', 'https://mirror.example/installer.msi']);
  fs.rmSync(tempDir, { recursive: true, force: true });
});
test('turns a network failure into an actionable mirror hint', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-onboarding-'));
  await assert.rejects(() => downloadAndVerify({
    url: 'https://blocked.example/installer.msi',
    destinationDir: tempDir,
    fileName: 'installer.msi',
    expectedSha256: '0'.repeat(64),
    retryCount: 0,
    fetchImpl: async () => { throw new Error('fetch failed'); },
  }), /无法连接下载源.*配置镜像/);
  assert.deepEqual(fs.readdirSync(tempDir), []);
  fs.rmSync(tempDir, { recursive: true, force: true });
});


test('rejects insecure public download sources', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-onboarding-'));
  await assert.rejects(() => downloadAndVerify({
    url: 'http://download.example/installer.msi',
    destinationDir: tempDir,
    fileName: 'installer.msi',
    expectedSha256: '0'.repeat(64),
  }), /下载源必须使用 HTTPS/);
  fs.rmSync(tempDir, { recursive: true, force: true });
});


test('rejects a response larger than the configured download limit', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-onboarding-limit-'));
  const content = Buffer.from('0123456789');
  const digest = crypto.createHash('sha256').update(content).digest('hex');
  await assert.rejects(() => downloadAndVerify({
    url: 'https://download.example/installer.msi',
    destinationDir: tempDir,
    fileName: 'installer.msi',
    expectedSha256: digest,
    retryCount: 0,
    maxBytes: 4,
    fetchImpl: async () => new Response(content, { status: 200, headers: { 'content-length': String(content.length) } }),
  }), /超过大小限制/);
  assert.deepEqual(fs.readdirSync(tempDir), []);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('rejects an insecure final redirect even when the initial URL is HTTPS', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-onboarding-redirect-'));
  const content = Buffer.from('redirected-installer');
  const digest = crypto.createHash('sha256').update(content).digest('hex');
  await assert.rejects(() => downloadAndVerify({
    url: 'https://download.example/installer.msi',
    destinationDir: tempDir,
    fileName: 'installer.msi',
    expectedSha256: digest,
    retryCount: 0,
    fetchImpl: async () => {
      const response = new Response(content, { status: 200 });
      Object.defineProperty(response, 'url', { value: 'http://evil.example/installer.msi' });
      return response;
    },
  }), /重定向到了不安全/);
  assert.deepEqual(fs.readdirSync(tempDir), []);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('a stalled response switches to a backup without keeping an incomplete installer', async (t) => {
  const http = require('node:http');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'onboarding-stall-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const content = Buffer.from('verified backup');
  const server = http.createServer((req, res) => {
    if (req.url === '/slow') { res.write('incomplete'); return; }
    res.end(content);
  });
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const status = [];
  const actual = await downloadAndVerify({
    url: `${base}/slow`, fallbackUrls: [`${base}/backup`], destinationDir: tmp,
    fileName: 'installer.exe', expectedSha256: crypto.createHash('sha256').update(content).digest('hex'),
    retryCount: 0, idleTimeoutMs: 250, attemptTimeoutMs: 2000,
    onProgress: ({ phase, sourceIndex }) => status.push([phase, sourceIndex]),
  });
  assert.equal(actual.url, `${base}/backup`);
  assert.deepEqual(fs.readdirSync(tmp), ['installer.exe']);
  assert.deepEqual(fs.readFileSync(actual.path), content);
  assert.ok(status.some(([phase, index]) => phase === 'downloading' && index === 0));
  assert.ok(status.some(([phase, index]) => phase === 'connecting' && index === 1));
});
