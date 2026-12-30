const test = require('node:test');
const assert = require('node:assert/strict');
const { executeInstall, getInstallPlan, runProcess, installBinaryArtifact } = require('../packages/core/src/installer');

test('keeps the optional Node.js compatibility task controlled', async () => {
  const plan = getInstallPlan(['node-runtime', 'codex']);
  assert.equal(plan[0].id, 'node-runtime');
  assert.equal(plan[0].executable.endsWith('winget.exe') || plan[0].executable === 'winget', true);
  const result = await executeInstall('node-runtime');
  assert.equal(result.dryRun, true);
  assert.deepEqual(result.manifest.args.slice(0, 4), ['install', '--id', 'OpenJS.NodeJS.LTS', '--exact']);
});



test('turns a missing installer executable into a readable error', async () => {
  await assert.rejects(
    () => runProcess({ executable: 'definitely-not-a-real-installer.exe', args: [], timeoutMs: 100 }),
    /无法启动|找不到/
  );
});


test('copies a verified binary into the user tool directory without requiring admin rights', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-onboarding-binary-'));
  const source = path.join(root, 'source.bin');
  const destination = path.join(root, 'bin');
  fs.writeFileSync(source, 'verified-binary');
  const result = await installBinaryArtifact({ artifactPath: source, installDir: destination, fileName: 'codex.exe', addToPath: false });
  assert.equal(fs.readFileSync(result.targetPath, 'utf8'), 'verified-binary');
  assert.equal(result.pathUpdate.changed, false);
  fs.rmSync(root, { recursive: true, force: true });
});
test('gives a Windows-specific hint when winget is unavailable', async () => {
  await assert.rejects(
    () => runProcess({ executable: 'winget-not-installed.exe', args: [], timeoutMs: 100 }),
    /没有检测到 winget/
  );
});
test('accepts Windows Installer success-with-reboot codes', async () => {
  const result = await runProcess({
    executable: process.execPath,
    args: ['-e', 'process.exit(3010)'],
    successCodes: [0, 3010],
    timeoutMs: 2_000,
  });
  assert.equal(result.code, 3010);
});


test('cancels a running installer process', async () => {
  const controller = new AbortController();
  const promise = runProcess({ executable: process.execPath, args: ['-e', 'setTimeout(() => {}, 10000)'], timeoutMs: 2000, signal: controller.signal });
  setTimeout(() => controller.abort(), 50);
  await assert.rejects(promise, /安装已取消/);
});
