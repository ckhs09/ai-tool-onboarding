const fs = require('node:fs');
const path = require('node:path');
const { packager } = require('@electron/packager');

const projectRoot = path.resolve(__dirname, '..');
const outputRoot = process.env.PACKAGER_OUT ? path.resolve(process.env.PACKAGER_OUT) : path.join(projectRoot, 'dist');
const appName = 'AI-Tool-Onboarding';

async function main() {
  if (process.platform !== 'win32') {
    throw new Error('Windows 打包脚本应在 Windows 上运行；请在 Windows CI 或 Windows 开发机执行 npm run pack:win。');
  }
  const localConfig = path.join(projectRoot, 'config', 'site.local.json');
  if (fs.existsSync(localConfig) && process.env.ALLOW_LOCAL_CONFIG_PACK !== '1') {
    throw new Error('检测到 config/site.local.json。为避免把站点私密配置误打包，请先移走它，或显式设置 ALLOW_LOCAL_CONFIG_PACK=1。');
  }
  fs.mkdirSync(outputRoot, { recursive: true });
  const packaged = await packager({
    dir: projectRoot,
    name: appName,
    appVersion: require(path.join(projectRoot, 'package.json')).version,
    platform: 'win32',
    arch: 'x64',
    out: outputRoot,
    overwrite: true,
    asar: true,
    prune: true,
    derefSymlinks: true,
    executableName: 'AI-Tool-Onboarding',
    appCopyright: 'Apache-2.0 open-source project',
    ignore: [
      /^\\?\/dist(?:\\?\/|$)/,
      /^\\?\/tests(?:\\?\/|$)/,
      /^\\?\/docs(?:\\?\/|$)/,
      /^\\?\/\.git(?:\\?\/|$)/,
      /^\\?\/\.github(?:\\?\/|$)/,
    ],
  });
  const target = packaged[0];
  console.log(JSON.stringify({ target, executable: path.join(target, 'AI-Tool-Onboarding.exe') }, null, 2));
}

main().catch((error) => { console.error(error.stack || error.message); process.exit(1); });
