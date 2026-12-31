const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { TOOL_CATALOG } = require('../../tools/catalog');
const { resolveLatestRelease, resolveLatestGitHubRelease } = require('../../tools/ccswitch/release');
const { resolveLatestCodexRelease, DEFAULT_RELEASE_API_URL: CODEX_RELEASE_API_URL } = require('../../tools/codex/release');
const { downloadAndVerify } = require('./download');
const { verifyTool } = require('./environment');
const { pinned, backupUrls } = require('./release-fallback');
const { claudePackage, installClaudePackage } = require('./claude-package');

const execFileAsync = promisify(execFile);

function windowsSystemExecutable(name) {
  if (process.platform !== 'win32') return name;
  return path.join(process.env.WINDIR || 'C:\\Windows', 'System32', name);
}

function cleanupArtifact(artifact) {
  if (!artifact?.path) return false;
  try { fs.rmSync(artifact.path, { force: true }); return true; } catch { return false; }
}

const INSTALL_MANIFEST = {
  ccswitch: {
    id: 'ccswitch',
    kind: 'download',
    status: 'release-resolver-ready',
    note: 'Release metadata is resolved at runtime and the downloaded installer is SHA-256 checked before execution.',
  },
  'node-runtime': {
    id: 'node-runtime',
    kind: 'winget',
    executable: process.platform === 'win32' ? 'winget.exe' : 'winget',
    args: ['install', '--id', 'OpenJS.NodeJS.LTS', '--exact', '--source', 'winget', '--disable-interactivity', '--accept-source-agreements', '--accept-package-agreements'],
    verify: ['node', '--version'],
    note: 'Optional compatibility task for forks that still choose an npm-based Codex fallback. The Windows MVP uses the standalone Codex binary by default.',
  },
  codex: {
    id: 'codex',
    kind: 'release-binary',
    status: 'release-resolver-ready',
    note: 'Windows uses the standalone Codex binary so new users do not need Node.js/npm.',
  },
  'claude-code': {
    id: 'claude-code',
    kind: 'verified-archive',
    version: claudePackage.version,
    verify: ['claude', '--version'],
    note: 'Windows x64 uses Anthropic’s native package from official npm first, then a verified mirror. No Node.js, npm command, or WinGet required.',
  },
};

function getInstallPlan(toolIds) {
  return [...new Set(toolIds)].map((toolId) => {
    if (!TOOL_CATALOG[toolId]) throw new Error(`Unknown tool: ${toolId}`);
    return INSTALL_MANIFEST[toolId] || { id: toolId, status: 'missing-manifest' };
  });
}

async function resolveInstallManifest(toolId, options = {}) {
  const manifest = getInstallPlan([toolId])[0];
  if (toolId === 'ccswitch') {
    const release = options.metadataUrl
      ? await resolveLatestRelease({ ...options, latestUrl: options.metadataUrl })
      : options.releaseApiUrl
        ? await resolveLatestGitHubRelease(options)
        : await resolveLatestRelease(options);
    return {
      ...manifest,
      version: release.version,
      platform: release.platform,
      fileName: release.fileName || null,
      url: release.url,
      signature: release.signature || null,
      digest: release.digest || null,
      publishedAt: release.publishedAt,
    };
  }
  if (toolId === 'codex') {
    const release = await resolveLatestCodexRelease({
      platform: options.platform || process.platform,
      arch: options.arch || process.arch,
      releaseApiUrl: options.releaseApiUrl || CODEX_RELEASE_API_URL,
      mirrorBaseUrl: options.mirrorBaseUrl || null,
      fetchImpl: options.fetchImpl,
    });
    return {
      ...manifest,
      version: release.version,
      platform: release.platform,
      fileName: release.fileName,
      url: release.url,
      digest: release.digest,
      size: release.size,
      publishedAt: release.publishedAt,
    };
  }
  return manifest;
}

function runProcess({ executable, args, cwd, onOutput, timeoutMs = 30 * 60 * 1000, successCodes = [0], signal }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const child = spawn(executable, args, {
      cwd,
      windowsHide: true,
      shell: process.platform === 'win32' && /\.cmd$/i.test(executable),
    });
    let output = '';
    const finishError = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      reject(error);
    };
    let timer;
    const cancel = () => {
      try { child.kill(); } catch { /* process may already have exited */ }
      finishError(new Error('安装已取消。'));
    };
    timer = setTimeout(() => {
      try { child.kill(); } catch { /* process may already have exited */ }
      finishError(new Error(`${executable} 执行超时，请检查网络、权限或安装器窗口。`));
    }, timeoutMs);
    if (signal?.aborted) return cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    child.stdout?.on('data', (chunk) => { output += chunk; onOutput?.(String(chunk)); });
    child.stderr?.on('data', (chunk) => { output += chunk; onOutput?.(String(chunk)); });
    child.on('error', (error) => {
      const hint = error.code === 'ENOENT'
        ? (/winget/i.test(executable)
          ? '系统没有检测到 winget。请先安装或更新 Windows App Installer，再重试。'
          : '找不到该安装程序，请确认系统已安装对应运行环境。')
        : error.message;
      finishError(new Error(`${executable} 无法启动：${hint}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      if (settled) return;
      if (successCodes.includes(code)) {
        settled = true;
        resolve({ code, output });
      } else {
        finishError(new Error(`${executable} 执行失败（退出码 ${code}）：${output.slice(-1000)}`));
      }
    });
  });
}

function getDefaultToolBinDir() {
  if (process.platform === 'win32') {
    return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'AI Tool Onboarding', 'bin');
  }
  return path.join(os.homedir(), '.local', 'bin');
}

async function readUserPath(execFileImpl = execFileAsync) {
  if (process.platform !== 'win32') return process.env.PATH || '';
  try {
    const result = await execFileImpl(windowsSystemExecutable('reg.exe'), ['QUERY', 'HKCU\\Environment', '/v', 'Path'], { windowsHide: true });
    const line = String(result.stdout || '').split(/\r?\n/).find((item) => /REG_(EXPAND_)?SZ\s+/i.test(item));
    return line ? line.replace(/^.*?REG_(?:EXPAND_)?SZ\s+/i, '').trim() : '';
  } catch (error) {
    // reg.exe returns exit code 1 when HKCU\Environment\Path does not exist.
    // That is a valid empty PATH, while other failures must not overwrite it.
    if (error?.code === 1) return '';
    return null;
  }
}

function mergeUserPath(userPath, directory) {
  const normalized = path.resolve(directory).replace(/[\\/]$/, '').toLowerCase();
  const entries = String(userPath || '').split(';').map((entry) => entry.trim()).filter(Boolean);
  const uniqueEntries = [];
  const seen = new Set();
  for (const entry of entries) {
    const key = entry.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueEntries.push(entry);
    }
  }
  if (!uniqueEntries.some((entry) => entry.replace(/[\\/]$/, '').toLowerCase() === normalized)) uniqueEntries.push(directory);
  return uniqueEntries;
}

async function ensureUserPath(directory, options = {}) {
  const normalized = path.resolve(directory).replace(/[\\/]$/, '').toLowerCase();
  const currentPath = process.env.Path || process.env.PATH || '';
  if (options.addToPath === false) return { changed: false, directory };

  if (process.platform !== 'win32') {
    if (currentPath.split(path.delimiter).some((entry) => entry.replace(/[\\/]$/, '').toLowerCase() === normalized)) return { changed: false, directory };
    process.env.PATH = `${directory}${path.delimiter}${currentPath}`;
    return { changed: true, directory };
  }

  const userPath = await readUserPath();
  if (userPath === null) throw new Error('无法读取现有用户 PATH，已停止写入，避免覆盖你的环境变量。');
  const uniqueEntries = mergeUserPath(userPath, directory);
  const existingUserPath = String(userPath || '').split(';').map((entry) => entry.trim()).filter(Boolean);
  const changed = uniqueEntries.length !== existingUserPath.length || uniqueEntries.some((entry, index) => entry.toLowerCase() !== existingUserPath[index]?.toLowerCase());
  if (!changed) {
    process.env.Path = [...new Map(currentPath.split(';').filter(Boolean).map((entry) => [entry.toLowerCase(), entry])).values()].join(';');
    process.env.PATH = process.env.Path;
    return { changed: false, directory, broadcasted: false };
  }
  await runProcess({
    executable: windowsSystemExecutable('reg.exe'),
    args: ['ADD', 'HKCU\\Environment', '/v', 'Path', '/t', 'REG_EXPAND_SZ', '/d', uniqueEntries.join(';'), '/f'],
    onOutput: options.onOutput,
  });
  try {
    await runProcess({
      executable: windowsSystemExecutable('rundll32.exe'),
      args: ['user32.dll,UpdatePerUserSystemParameters'],
      timeoutMs: 10_000,
      onOutput: options.onOutput,
    });
  } catch {
    // The registry value is already updated; a new terminal will still receive it.
  }
  const refreshedPath = [...new Map([...currentPath.split(';').filter(Boolean), directory].map((entry) => [entry.toLowerCase(), entry])).values()].join(';');
  process.env.Path = refreshedPath;
  process.env.PATH = refreshedPath;
  return { changed: true, directory, broadcasted: true };
}

async function installBinaryArtifact({ artifactPath, installDir, fileName, onOutput, addToPath = true }) {
  if (!artifactPath || !fs.existsSync(artifactPath)) throw new Error('安装文件不存在，无法继续。');
  fs.mkdirSync(installDir, { recursive: true });
  const targetPath = path.join(installDir, fileName);
  fs.copyFileSync(artifactPath, targetPath);
  const pathUpdate = await ensureUserPath(installDir, { onOutput, addToPath });
  return { targetPath, pathUpdate };
}

async function verifyInstalled(toolId, options = {}) {
  if (options.verifyAfterInstall === false) return { skipped: true };
  const environment = options.verificationPath
    ? { tools: { [toolId]: { found: true, path: options.verificationPath, source: 'install-target' } } }
    : options.environment;
  const result = await verifyTool(toolId, environment);
  if (!result.ok) throw new Error(result.reason || `${toolId} 安装后检查失败。`);
  return result;
}

async function resolveDownload(toolId, options, releaseApiUrl) {
  const platform = options.platform || process.platform;
  const arch = options.arch || process.arch;
  const noOverride = !options.releaseApiUrl && !options.metadataUrl && !options.mirrorBaseUrl;
  const fallback = noOverride && options.enablePublicFallback !== false && platform === 'win32' && arch === 'x64' ? pinned[toolId] : null;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const checkCancelled = () => { if (options.signal?.aborted) throw new Error('安装已取消。'); };
  checkCancelled();
  options.signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, options.metadataTimeoutMs ?? 12_000);
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  try {
    options.onProgress?.({ phase: 'metadata' });
    const resolved = await resolveInstallManifest(toolId, {
      ...options, platform, arch, releaseApiUrl: options.releaseApiUrl || releaseApiUrl,
      fetchImpl: (url, init) => fetchImpl(url, { ...init, signal: controller.signal }),
    });
    checkCancelled();
    if (!/^[a-f0-9]{64}$/i.test(resolved.digest || '')) throw new Error('缺少可核对的官方文件校验值。');
    return resolved;
  } catch (error) {
    checkCancelled();
    if (!fallback) throw new Error(`无法获取安装包信息：${controller.signal.aborted ? '连接超时' : error.message}`);
    options.onProgress?.({ phase: 'pinned' });
    return { ...INSTALL_MANIFEST[toolId], ...fallback, metadataFallback: true };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', cancel);
  }
}

async function executeInstall(toolId, options = {}) {
  const manifest = getInstallPlan([toolId])[0];
  if (toolId === 'ccswitch') {
    const resolved = await resolveDownload(toolId, options, 'https://api.github.com/repos/farion1231/cc-switch/releases/latest');
    if (options.dryRun !== false) return { dryRun: true, manifest: resolved };
    const artifact = await downloadAndVerify({
      url: resolved.url,
      destinationDir: options.destinationDir,
      fileName: resolved.fileName || 'cc-switch-installer.msi',
      expectedSha256: resolved.digest,
      fallbackUrls: backupUrls(toolId, resolved.url, options.fallbackUrls || [], options),
      fetchImpl: options.fetchImpl,
      onProgress: options.onProgress,
      signal: options.signal,
      maxBytes: options.maxDownloadBytes,
      idleTimeoutMs: options.idleTimeoutMs,
      retryCount: options.retryCount,
    });
    if (options.installPackage === false) return { downloaded: true, artifact, manifest: resolved };
    options.onProgress?.({ phase: 'installing' });
    if ((options.platform || process.platform) !== 'win32') throw new Error('CC Switch MSI installation is only implemented for Windows.');
    try {
      const installed = await runProcess({
        executable: windowsSystemExecutable('msiexec.exe'),
        args: ['/i', artifact.path, '/passive', '/norestart'],
        successCodes: [0, 1641, 3010],
        onOutput: options.onOutput,
        signal: options.signal,
      });
      const verification = await verifyInstalled(toolId, { ...options, environment: undefined });
      const artifactCleaned = cleanupArtifact(artifact);
      return { ...installed, rebootRequired: [1641, 3010].includes(installed.code), artifact: { ...artifact, cleaned: artifactCleaned }, manifest: resolved, verification };
    } catch (error) {
      cleanupArtifact(artifact);
      throw error;
    }
  }
  if (toolId === 'codex') {
    const resolved = await resolveDownload(toolId, options, CODEX_RELEASE_API_URL);
    if (options.dryRun !== false) return { dryRun: true, manifest: resolved };
    const artifact = await downloadAndVerify({
      url: resolved.url,
      destinationDir: options.destinationDir,
      fileName: resolved.fileName || 'codex.exe',
      expectedSha256: resolved.digest,
      fallbackUrls: backupUrls(toolId, resolved.url, options.fallbackUrls || [], options),
      fetchImpl: options.fetchImpl,
      onProgress: options.onProgress,
      signal: options.signal,
      maxBytes: options.maxDownloadBytes,
      idleTimeoutMs: options.idleTimeoutMs,
      retryCount: options.retryCount,
    });
    if (options.installPackage === false) return { downloaded: true, artifact, manifest: resolved };
    options.onProgress?.({ phase: 'installing' });
    if ((options.platform || process.platform) !== 'win32') throw new Error('Codex standalone installation is only implemented for Windows in this MVP.');
    const installDir = options.installDir || getDefaultToolBinDir();
    try {
      const installedBinary = await installBinaryArtifact({
        artifactPath: artifact.path,
        installDir,
        fileName: 'codex.exe',
        onOutput: options.onOutput,
        addToPath: options.addToPath,
      });
      const verification = await verifyInstalled(toolId, { ...options, environment: undefined, verificationPath: installedBinary.targetPath });
      const artifactCleaned = cleanupArtifact(artifact);
      return { installed: true, ...installedBinary, artifact: { ...artifact, cleaned: artifactCleaned }, manifest: resolved, verification };
    } catch (error) {
      cleanupArtifact(artifact);
      throw error;
    }
  }
  if (toolId === 'claude-code') {
    if (options.dryRun !== false) return { dryRun: true, manifest };
    if ((options.platform || process.platform) !== 'win32' || (options.arch || process.arch) !== 'x64') {
      throw new Error('Claude Code 自动安装目前只支持 Windows x64。');
    }
    return installClaudePackage({ ...options, installDir: options.installDir || getDefaultToolBinDir() }, {
      runProcess, tarExecutable: windowsSystemExecutable('tar.exe'), installBinaryArtifact, verifyInstalled,
    });
  }
  if (manifest.kind === 'download' || manifest.kind === 'release-binary') throw new Error(`${toolId} installer source is not configured yet`);
  if (options.dryRun !== false) return { dryRun: true, manifest };
  const installed = await runProcess({ ...manifest, onOutput: options.onOutput, signal: options.signal });
  const verification = await verifyInstalled(toolId, { ...options, environment: undefined });
  return { ...installed, verification };
}

module.exports = {
  INSTALL_MANIFEST,
  getInstallPlan,
  resolveInstallManifest,
  executeInstall,
  runProcess,
  verifyInstalled,
  getDefaultToolBinDir,
  ensureUserPath,
  readUserPath,
  mergeUserPath,
  windowsSystemExecutable,
  installBinaryArtifact,
};
