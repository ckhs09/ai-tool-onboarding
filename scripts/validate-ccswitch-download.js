const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { resolveLatestGitHubRelease } = require('../packages/tools/ccswitch/release');
const { downloadAndVerify } = require('../packages/core/src/download');

async function main() {
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw new Error(`当前脚本只验证 Windows x64，检测到 ${process.platform}/${process.arch}`);
  }
  const release = await resolveLatestGitHubRelease({ platform: 'win32', arch: 'x64' });
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-tool-onboarding-ccswitch-'));
  try {
    let lastPercent = -1;
    const artifact = await downloadAndVerify({
      url: release.url,
      destinationDir: directory,
      fileName: release.fileName,
      expectedSha256: release.digest,
      onProgress: ({ percent }) => {
        if (percent != null && percent !== lastPercent) {
          lastPercent = percent;
          process.stdout.write(`\r下载校验：${percent}%`);
        }
      },
    });
    process.stdout.write('\n');
    console.log(JSON.stringify({
      version: release.version,
      fileName: release.fileName,
      bytes: artifact.bytes,
      sha256: artifact.sha256,
      verified: artifact.sha256 === release.digest,
      note: '只下载并校验，未执行 MSI 安装。',
    }, null, 2));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`CC Switch 下载校验失败：${error.message}`);
  process.exitCode = 1;
});
