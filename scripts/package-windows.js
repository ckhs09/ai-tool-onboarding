const fs = require('node:fs');
const path = require('node:path');
const { packager } = require('@electron/packager');

const projectRoot = path.resolve(__dirname, '..');
const outputRoot = process.env.PACKAGER_OUT ? path.resolve(process.env.PACKAGER_OUT) : path.join(projectRoot, 'dist');
const appName = 'AI-Tool-Onboarding';

function assertSafeSiteConfig(filePath) {
  const config = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const serialized = JSON.stringify(config).toLowerCase();
  for (const field of ['apikey', 'api_key', 'token', 'secret', 'privatekey', 'password']) {
    if (serialized.includes(`"${field}"`)) throw new Error(`站点配置包含禁止打包的敏感字段：${field}`);
  }
  if (!config?.provider?.baseUrl || /example\.com/i.test(config.provider.baseUrl)) {
    throw new Error('发布版必须提供真实的 provider.baseUrl，不能使用 example.com。');
  }
}

async function main() {
  if (process.platform !== 'win32') {
    throw new Error('Windows 打包脚本应在 Windows 上运行；请在 Windows CI 或 Windows 开发机执行 npm run pack:win。');
  }
  const siteConfig = process.env.SITE_CONFIG_FILE
    ? path.resolve(process.env.SITE_CONFIG_FILE)
    : path.join(projectRoot, 'config', 'site.local.json');
  if (!fs.existsSync(siteConfig)) {
    throw new Error(`未找到发布站点配置：${siteConfig}。请设置 SITE_CONFIG_FILE，或创建 config/site.local.json。`);
  }
  assertSafeSiteConfig(siteConfig);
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
    extraResource: [siteConfig],
    ignore: [
      /^\\?\/dist(?:\\?\/|$)/,
      /^\\?\/tests(?:\\?\/|$)/,
      /^\\?\/docs(?:\\?\/|$)/,
      /^\\?\/\.git(?:\\?\/|$)/,
      /^\\?\/\.github(?:\\?\/|$)/,
    ],
  });
  const target = packaged[0];
  console.log(JSON.stringify({ target, executable: path.join(target, 'AI-Tool-Onboarding.exe'), siteConfig }, null, 2));
}

main().catch((error) => { console.error(error.stack || error.message); process.exit(1); });
