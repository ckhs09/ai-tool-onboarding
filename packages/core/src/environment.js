const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

function windowsSystemExecutable(name) {
  if (process.platform !== 'win32') return name;
  return path.join(process.env.WINDIR || 'C:\\Windows', 'System32', name);
}

const TOOL_CANDIDATES = {
  ccswitch: ['ccswitch', 'cc-switch', 'CCSwitch', 'CC Switch', 'cc-switch.exe', 'CCSwitch.exe', 'CC Switch.exe'],
  codex: ['codex', 'codex.cmd'],
  'claude-code': ['claude', 'claude.cmd', 'claude-code', 'claude-code.cmd'],
};

function windowsCandidates(toolId) {
  if (process.platform !== 'win32') return [];
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const npmBin = path.join(appData, 'npm');
  if (toolId === 'ccswitch') return [
    path.join(localAppData, 'Programs', 'CC Switch', 'CC Switch.exe'),
    path.join(localAppData, 'Programs', 'CC Switch', 'CCSwitch.exe'),
    path.join(localAppData, 'Programs', 'CCSwitch', 'CC Switch.exe'),
    path.join(localAppData, 'Programs', 'CCSwitch', 'CCSwitch.exe'),
    path.join(programFiles, 'CC Switch', 'CC Switch.exe'),
    path.join(programFiles, 'CC Switch', 'CCSwitch.exe'),
    path.join(programFilesX86, 'CC Switch', 'CC Switch.exe'),
    path.join(programFilesX86, 'CC Switch', 'CCSwitch.exe'),
  ];
  if (toolId === 'codex') return [
    path.join(npmBin, 'codex.cmd'),
    path.join(npmBin, 'codex.exe'),
    path.join(localAppData, 'AI Tool Onboarding', 'bin', 'codex.exe'),
    path.join(os.homedir(), '.local', 'bin', 'codex.exe'),
  ];
  if (toolId === 'claude-code') return [path.join(localAppData, 'AI Tool Onboarding', 'bin', 'claude.exe'), path.join(npmBin, 'claude.cmd'), path.join(npmBin, 'claude-code.cmd')];
  if (toolId === 'node') return [path.join(programFiles, 'nodejs', 'node.exe'), path.join(programFiles, 'nodejs', 'node.cmd')];
  if (toolId === 'npm') return [path.join(programFiles, 'nodejs', 'npm.cmd'), path.join(programFiles, 'nodejs', 'npm.exe')];
  return [];
}

async function findCommand(candidates, extraPaths = []) {
  const locator = process.platform === 'win32' ? windowsSystemExecutable('where.exe') : 'which';
  let uncertain = false;
  for (const candidate of candidates) {
    try {
      const result = await execFileAsync(locator, [process.platform === 'win32' ? '$PATH:' + candidate : candidate], { windowsHide: true, timeout: 3000 });
      const firstLine = String(result.stdout || '').split(/\r?\n/).find(Boolean);
      if (firstLine) return { found: true, command: candidate, path: firstLine.trim(), source: 'PATH' };
    } catch (error) {
      if (error.code !== 1 || error.killed) uncertain = true;
      // Try the next candidate.
    }
  }
  for (const candidatePath of extraPaths) {
    try {
      if (candidatePath && fs.existsSync(candidatePath)) {
        return { found: true, command: path.basename(candidatePath), path: candidatePath, source: 'known-path' };
      }
    } catch {
      uncertain = true;
    }
  }
  return { found: false, command: null, path: null, source: null, uncertain };
}

function expandWindowsEnvironment(value) {
  return String(value || '').replace(/%([^%]+)%/g, (_match, name) => process.env[name] || process.env[name.toUpperCase()] || _match);
}

async function readRegistryPath(key) {
  try {
    const result = await execFileAsync(windowsSystemExecutable('reg.exe'), ['QUERY', key, '/v', 'Path'], { windowsHide: true, timeout: 3000 });
    const line = String(result.stdout || '').split(/\r?\n/).find((item) => /REG_(EXPAND_)?SZ\s+/i.test(item));
    return line ? expandWindowsEnvironment(line.replace(/^.*?REG_(?:EXPAND_)?SZ\s+/i, '').trim()) : '';
  } catch {
    return '';
  }
}

async function readCcswitchProtocol(execFileImpl = execFileAsync) {
  if (process.platform !== 'win32') return { registered: null, command: null };
  const keys = [
    'HKCU\\Software\\Classes\\ccswitch\\shell\\open\\command',
    'HKLM\\Software\\Classes\\ccswitch\\shell\\open\\command',
  ];
  for (const key of keys) {
    try {
      const result = await execFileImpl(windowsSystemExecutable('reg.exe'), ['QUERY', key, '/ve'], { windowsHide: true, timeout: 3000 });
      const line = String(result.stdout || '').split(/\r?\n/).find((item) => /REG_SZ\s+/i.test(item));
      if (line) return { registered: true, command: line.replace(/^.*?REG_SZ\s+/i, '').trim() };
    } catch {
      // Check the next hive.
    }
  }
  return { registered: false, command: null };
}

function extractProtocolExecutable(command) {
  const value = String(command || '').trim();
  const quoted = value.match(/^\s*"([^"]+)"/);
  return (quoted ? quoted[1] : value.split(/\s+/)[0] || '').trim();
}

function normalizeWindowsPath(value) {
  return String(value || '').replace(/^"|"$/g, '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function protocolMatchesDetection(protocolCommand, detectionPath) {
  const protocolPath = normalizeWindowsPath(extractProtocolExecutable(protocolCommand));
  const detectedPath = normalizeWindowsPath(detectionPath);
  return Boolean(protocolPath && detectedPath && protocolPath === detectedPath);
}

async function refreshProcessPath() {
  if (process.platform !== 'win32') return process.env.PATH || '';
  const currentPath = process.env.Path || process.env.PATH || '';
  const userPath = await readRegistryPath('HKCU\\Environment');
  const machinePath = await readRegistryPath('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment');
  const entries = [...currentPath.split(';'), ...userPath.split(';'), ...machinePath.split(';')]
    .map((entry) => entry.trim()).filter(Boolean);
  const seen = new Set();
  const combined = entries.filter((entry) => {
    const key = entry.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join(';');
  if (combined) {
    process.env.Path = combined;
    process.env.PATH = combined;
  }
  return combined || process.env.PATH || '';
}

function extractWindowsInstalledPaths(output, displayName = 'CC Switch') {
  const paths = [];
  const blocks = String(output || '').split(/\r?\n(?=HKEY_LOCAL_MACHINE|HKEY_CURRENT_USER)/i);
  const escapedName = displayName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const block of blocks) {
    if (!new RegExp(`DisplayName\\s+REG_\\w+\\s+${escapedName}`, 'i').test(block)) continue;
    const locationMatch = block.match(/InstallLocation\s+REG_\w+\s+([^\r\n]+)/i);
    const iconMatch = block.match(/DisplayIcon\s+REG_\w+\s+([^\r\n]+)/i);
    if (iconMatch?.[1]) paths.push(iconMatch[1].trim().replace(/,\d+$/, '').replace(/^"|"$/g, ''));
    if (locationMatch?.[1]) {
      const location = locationMatch[1].trim().replace(/^"|"$/g, '').replace(/[\\/]$/, '');
      paths.push(path.join(location, 'cc-switch.exe'), path.join(location, 'CC Switch.exe'), path.join(location, 'CCSwitch.exe'));
    }
  }
  return [...new Set(paths)];
}

async function windowsRegistryCandidates(toolId, execFileImpl = execFileAsync) {
  if (process.platform !== 'win32' || toolId !== 'ccswitch') return [];
  const roots = [
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  ];
  const candidates = [];
  for (const root of roots) {
    try {
      const result = await execFileImpl(windowsSystemExecutable('reg.exe'), ['QUERY', root, '/s'], { windowsHide: true, timeout: 3000 });
      candidates.push(...extractWindowsInstalledPaths(result.stdout));
    } catch {
      // Some registry hives may be inaccessible to a standard user.
    }
  }
  return candidates;
}

async function detectTool(toolId) {
  const registryPaths = await windowsRegistryCandidates(toolId);
  const detection = await findCommand(TOOL_CANDIDATES[toolId] || [], [...windowsCandidates(toolId), ...registryPaths]);
  if (toolId !== 'ccswitch' || !detection.found) return detection;
  const protocol = await readCcswitchProtocol();
  const protocolMatches = protocol.registered === true && protocolMatchesDetection(protocol.command, detection.path);
  return { ...detection, protocolRegistered: protocol.registered, protocolCommand: protocol.command, protocolMatches };
}

async function detectEnvironment() {
  await refreshProcessPath();
  const tools = {};
  for (const toolId of Object.keys(TOOL_CANDIDATES)) tools[toolId] = await detectTool(toolId);
  const nodeCommand = await findCommand(['node', 'node.exe'], windowsCandidates('node'));
  const npmCommand = await findCommand(['npm', 'npm.cmd'], windowsCandidates('npm'));
  return {
    platform: process.platform,
    platformName: process.platform === 'win32' ? 'Windows' : process.platform,
    arch: process.arch,
    home: os.homedir(),
    appData: process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
    tools,
    runtime: { embeddedNode: process.version, nodeCommand, npmCommand },
  };
}

async function verifyTool(toolId, environment = null) {
  if (toolId === 'node-runtime') {
    const runtime = environment?.runtime || (await detectEnvironment()).runtime;
    if (!runtime.nodeCommand?.found || !runtime.npmCommand?.found) return { ok: false, toolId, found: false, reason: '未检测到可用的 Node.js/npm 运行环境。' };
    return { ok: true, toolId, found: true, version: runtime.nodeCommand.path || runtime.nodeCommand.command, detection: runtime.nodeCommand };
  }
  const detection = environment?.tools?.[toolId] || await detectTool(toolId);
  if (!detection.found) return { ok: false, toolId, found: false, reason: '未检测到安装文件或命令。' };
  if (toolId === 'ccswitch') {
    if (detection.protocolRegistered !== true) {
      return { ok: false, toolId, found: true, detection, reason: detection.protocolRegistered === false
        ? '已找到 CC Switch，但 ccswitch:// 协议未注册。请重新安装或修复 CC Switch。'
        : '已找到 CC Switch，但无法确认 ccswitch:// 导入协议已注册。请重新检查或修复 CC Switch。' };
    }
    if (detection.protocolMatches !== true) {
      return { ok: false, toolId, found: true, detection, reason: detection.protocolMatches === false
        ? 'ccswitch:// 协议指向了另一份程序。请重新安装或修复 CC Switch。'
        : '无法确认 ccswitch:// 协议指向当前这份 CC Switch。请重新检查或修复 CC Switch。' };
    }
    return { ok: true, toolId, found: true, version: null, detection, note: '已检测到 CC Switch 应用，导入协议也已核验。' };
  }
  try {
    const executable = detection.path || detection.command;
    const result = await execFileAsync(executable, ['--version'], { windowsHide: true, shell: process.platform === 'win32' && /\.cmd$/i.test(executable), timeout: 20_000 });
    const output = `${result.stdout || ''}\n${result.stderr || ''}`.trim();
    return { ok: true, toolId, found: true, version: output.split(/\r?\n/).find(Boolean) || null, detection };
  } catch (error) {
    return { ok: false, toolId, found: true, reason: `已找到 ${toolId}，但版本检查失败：${error.message}`, detection };
  }
}

module.exports = { detectEnvironment, detectTool, verifyTool, findCommand, refreshProcessPath, expandWindowsEnvironment, windowsCandidates, windowsRegistryCandidates, extractWindowsInstalledPaths, readCcswitchProtocol, extractProtocolExecutable, normalizeWindowsPath, protocolMatchesDetection, windowsSystemExecutable, TOOL_CANDIDATES };
