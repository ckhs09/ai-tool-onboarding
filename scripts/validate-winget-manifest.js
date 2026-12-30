const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync = promisify(execFile);

async function main() {
  if (process.platform !== 'win32') throw new Error('此检查只支持 Windows。');
  for (const id of ['Anthropic.ClaudeCode']) {
    const result = await execFileAsync('winget.exe', ['show', '--id', id, '--exact', '--accept-source-agreements'], {
      windowsHide: true,
      timeout: 60_000,
      maxBuffer: 2 * 1024 * 1024,
    });
    const output = `${result.stdout || ''}\n${result.stderr || ''}`;
    if (!output.includes(id)) throw new Error(`winget 没有返回预期包：${id}`);
    console.log(`${id}: metadata resolved`);
  }
  console.log('未执行安装。');
}

main().catch((error) => {
  console.error(`winget manifest 检查失败：${error.message}`);
  process.exitCode = 1;
});
