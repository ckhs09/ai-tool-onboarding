const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs');
const { detectTool } = require('../packages/core/src/environment');

const execFileAsync = promisify(execFile);

async function main() {
  if (process.platform !== 'win32') throw new Error(`当前脚本只验证 Windows，检测到 ${process.platform}`);
  const detection = await detectTool('ccswitch');
  if (!detection.found || !detection.path) throw new Error('未检测到 CC Switch 可执行文件。');
  const result = await execFileAsync('reg.exe', ['QUERY', 'HKCR\\ccswitch\\shell\\open\\command', '/ve'], { windowsHide: true });
  const commandLine = String(result.stdout || '');
  if (!commandLine.toLowerCase().includes('cc-switch.exe')) {
    throw new Error('未检测到 ccswitch:// 的 Windows 协议处理命令。');
  }
  if (!fs.existsSync(detection.path)) throw new Error(`协议处理程序文件不存在：${detection.path}`);
  console.log(JSON.stringify({ protocol: 'ccswitch://', handler: detection.path, registered: true }, null, 2));
}

main().catch((error) => {
  console.error(`CC Switch 协议检查失败：${error.message}`);
  process.exitCode = 1;
});
