const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { detectEnvironment, verifyTool, windowsSystemExecutable } = require('./environment');
const { getDefaultToolBinDir } = require('./installer');
const { buildPlan } = require('./plan');

const MIN_FREE_BYTES = 1024 ** 3; // Conservative floor, not the exact space required by every installer.
const manual = {
  ccswitch: '从 CC Switch 官方发布页安装 Windows 版，再点「重新检查」。',
  codex: '按 Codex 官方文档安装 CLI。打开新终端运行 codex --version，再点「重新检查」。',
  'claude-code': '按 Claude Code 官方文档安装。打开新终端运行 claude --version，再点「重新检查」。',
};

function getPlatformCheck(platform = process.platform, arch = process.arch, version = os.version()) {
  const supported = platform === 'win32' && arch === 'x64' && /\bWindows (?:10|11)\b/i.test(version);
  return supported
    ? { state: 'ready', detail: '支持的 Windows 64 位系统。' }
    : { state: 'blocked', detail: '当前系统不受支持。请改用 Windows 10/11 x64；这里不会开始安装。' };
}

async function checkInstallPrerequisites(toolIds, { destinationDir, installDir = getDefaultToolBinDir(), statfs = fs.statfs, platform = getPlatformCheck(), access = fs.access } = {}) {
  if (platform.state !== 'ready' || !toolIds.length) return platform;
  // The MSI and user-level installs also use system and user-profile space. Keep that volume in the check.
  const roots = [...new Set([destinationDir, installDir, process.env.SystemRoot || 'C:\\Windows'].filter(Boolean).map((p) => path.parse(path.resolve(p)).root.toUpperCase()))];
  for (const root of roots) {
    try {
      const space = await statfs(root);
      if (space.bavail * space.bsize < MIN_FREE_BYTES) return { state: 'blocked', detail: `${root} 可用空间不足 1 GB。先释放空间，再点「重新检查」；也可返回或求助。` };
    } catch {
      return { state: 'unknown', detail: `无法确认 ${root} 的可用空间。请在「此电脑」检查该盘，再点「重新检查」，或联系帮助。` };
    }
  }
  if (toolIds.includes('claude-code')) {
    try { await access(windowsSystemExecutable('tar.exe')); } catch {
      return { state: 'blocked', detail: '这台电脑缺少 Windows 自带的解包工具，无法自动安装 Claude Code。请更新 Windows 或用下方官方说明。' };
    }
  }
  return { state: 'ready', detail: '系统和基本磁盘空间检查通过；联网和安装权限将在安装时确认。' };
}

async function reviewPreparation({ selectedTools, config = {}, destinationDir, detect = detectEnvironment, verify = verifyTool, check = checkInstallPrerequisites, platform = getPlatformCheck() }) {
  const plan = buildPlan({ selectedTools, features: config.features });
  const tools = plan.filter((item) => item.kind === 'tool');
  const unknown = { state: 'unknown', detail: '无法确认是否已安装。请重新检查，或使用官方安装说明。' };
  const unavailable = () => Object.fromEntries(tools.map(({ toolId }) => [toolId, unknown]));
  if (platform.state !== 'ready') return { plan, computer: platform, tools: unavailable() };
  let environment;
  try { environment = await detect(); } catch {
    return { plan, computer: { state: 'unknown', detail: '没能完成本机扫描。请重新检查；仍失败可联系帮助。' }, tools: unavailable() };
  }
  const entries = await Promise.all(tools.map(async ({ toolId }) => {
    const detection = environment.tools?.[toolId];
    if (!detection || detection.uncertain) return [toolId, unknown];
    if (toolId === 'ccswitch' && detection.found && typeof detection.protocolRegistered !== 'boolean') return [toolId, unknown];
    if (!detection.found) return [toolId, { state: 'missing', detail: '常用位置未找到。可用助手安装，或查看下方官方说明。' }];
    try {
      const result = await verify(toolId, environment);
      if (!result.ok) {
        const reason = toolId === 'ccswitch'
          ? (detection.protocolRegistered === false ? '网页导入入口未注册。' : '网页导入入口没有指向这份 CC Switch。')
          : '版本命令未通过。';
        return [toolId, { state: 'repair', detail: `${reason}可授权助手修复，或${manual[toolId]}` }];
      }
      if (toolId !== 'ccswitch' && detection.source !== 'PATH') {
        return [toolId, { state: 'path', detail: '启动新终端或重开助手后再检查；仍找不到，请按官方说明配置命令路径。' }];
      }
      return [toolId, { state: 'ready', detail: toolId === 'ccswitch' ? '网页导入入口已匹配；浏览器实际唤起留到后面验证。' : '版本命令运行成功；实际服务请求留到后面验证。' }];
    } catch {
      return [toolId, { state: 'unknown', detail: '工具检查中断。请重新检查；仍失败可使用官方说明或联系帮助。' }];
    }
  }));
  const changes = entries.filter(([, item]) => ['missing', 'repair'].includes(item.state)).map(([id]) => id);
  let computer;
  try { computer = await check(changes, { destinationDir, platform }); } catch {
    computer = { state: 'unknown', detail: '没能确认安装条件。请重新检查，或联系帮助。' };
  }
  return { plan, computer, tools: Object.fromEntries(entries) };
}

module.exports = { getPlatformCheck, checkInstallPrerequisites, reviewPreparation };
