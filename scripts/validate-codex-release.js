const { resolveLatestCodexRelease } = require('../packages/tools/codex/release');

async function main() {
  const release = await resolveLatestCodexRelease({ platform: 'win32', arch: 'x64' });
  console.log(JSON.stringify({
    version: release.version,
    fileName: release.fileName,
    size: release.size,
    digest: release.digest,
    url: release.url,
    note: '只解析 release metadata，未下载或执行 Codex。',
  }, null, 2));
}

main().catch((error) => {
  console.error(`Codex release 解析失败：${error.message}`);
  process.exitCode = 1;
});
