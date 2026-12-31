const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { downloadAndVerify } = require('./download');

// Anthropic's Windows x64 package; verified against the publisher's npm integrity metadata.
const claudePackage = Object.freeze({
  version: '2.1.358',
  fileName: 'claude-code-win32-x64-2.1.358.tgz',
  url: 'https://registry.npmjs.org/@anthropic-ai/claude-code-win32-x64/-/claude-code-win32-x64-2.1.358.tgz',
  mirror: 'https://registry.npmmirror.com/@anthropic-ai/claude-code-win32-x64/-/claude-code-win32-x64-2.1.358.tgz',
  digest: 'd1c090f2df26b29a0c4995e74ebaf5b69296809abbe0eafcc6fd5e0e2cdbba22',
  executableDigest: '3aa9da6362ba934b2fd096415918aab8281aa8c9d0fd03341477de9fbfaf5454',
});

async function installClaudePackage(options, { runProcess, tarExecutable, installBinaryArtifact, verifyInstalled }) {
  const parent = options.destinationDir || os.tmpdir();
  fs.mkdirSync(parent, { recursive: true });
  const staging = fs.mkdtempSync(path.join(parent, 'claude-package-'));
  const checkCancelled = () => { if (options.signal?.aborted) throw new Error('安装已取消。'); };
  try {
    const artifact = await downloadAndVerify({
      url: claudePackage.url,
      fallbackUrls: options.enablePublicFallback === false ? [] : [claudePackage.mirror],
      destinationDir: staging, fileName: claudePackage.fileName, expectedSha256: claudePackage.digest,
      fetchImpl: options.fetchImpl, signal: options.signal, onProgress: options.onProgress,
      idleTimeoutMs: options.idleTimeoutMs, retryCount: options.retryCount, maxBytes: 256 * 1024 ** 2,
    });
    checkCancelled();
    options.onProgress?.({ phase: 'extracting' });
    await runProcess({ executable: tarExecutable, args: ['-xf', artifact.path, '-C', staging, 'package/claude.exe'], signal: options.signal, timeoutMs: 120_000 });
    const executable = path.join(staging, 'package', 'claude.exe');
    const sha = createHash('sha256');
    for await (const chunk of fs.createReadStream(executable, { signal: options.signal })) sha.update(chunk);
    if (sha.digest('hex') !== claudePackage.executableDigest) throw new Error('Claude Code 解压后未通过 SHA-256 校验，已停止。');
    checkCancelled();
    const verification = await verifyInstalled('claude-code', { verificationPath: executable });
    if (!verification.version?.startsWith(`${claudePackage.version} `)) throw new Error('Claude Code 版本与安装包不符，已停止。');
    checkCancelled();
    options.onProgress?.({ phase: 'installing' });
    const installed = await installBinaryArtifact({ artifactPath: executable, installDir: options.installDir, fileName: 'claude.exe', addToPath: options.addToPath, onOutput: options.onOutput });
    const installedVerification = await verifyInstalled('claude-code', { verificationPath: installed.targetPath });
    return { installed: true, ...installed, verification: installedVerification, source: artifact.url, version: claudePackage.version };
  } finally {
    fs.rmSync(staging, { recursive: true, force: true, maxRetries: 2 });
  }
}

module.exports = { claudePackage, installClaudePackage };
