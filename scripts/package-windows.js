const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { packager } = require('@electron/packager');

const projectRoot = path.resolve(__dirname, '..');
const outputRoot = process.env.PACKAGER_OUT ? path.resolve(process.env.PACKAGER_OUT) : path.join(projectRoot, 'dist');
const appName = 'AI-Tool-Onboarding';

function assertSafeSiteConfig(filePath) {
  let config;
  try {
    config = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid site config JSON: ${error.message}`);
  }
  const serialized = JSON.stringify(config).toLowerCase();
  for (const field of ['apikey', 'api_key', 'token', 'secret', 'privatekey', 'password']) {
    if (serialized.includes(`"${field}"`)) throw new Error(`Site config contains a forbidden secret field: ${field}`);
  }
  if (!config?.provider?.baseUrl) throw new Error('A publish build requires provider.baseUrl.');
  let providerUrl;
  try { providerUrl = new URL(config.provider.baseUrl); } catch { throw new Error('provider.baseUrl is not a valid URL.'); }
  if (['example.com', 'www.example.com'].includes(providerUrl.hostname.toLowerCase())) {
    throw new Error('A publish build requires a real provider.baseUrl; example.com is not allowed.');
  }
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(providerUrl.hostname.toLowerCase());
  if (providerUrl.protocol !== 'https:' && !(providerUrl.protocol === 'http:' && local)) {
    throw new Error('A publish build requires HTTPS for provider.baseUrl; HTTP is only allowed for localhost development.');
  }
  return config;
}

function resolveSiteConfigPath() {
  return process.env.SITE_CONFIG_FILE
    ? path.resolve(process.env.SITE_CONFIG_FILE)
    : path.join(projectRoot, 'config', 'site.local.json');
}

async function main() {
  if (process.platform !== 'win32') {
    throw new Error('Windows packaging must run on Windows.');
  }
  const siteConfig = resolveSiteConfigPath();
  if (!fs.existsSync(siteConfig)) {
    throw new Error(`Missing publish site config: ${siteConfig}. Set SITE_CONFIG_FILE or create config/site.local.json.`);
  }
  assertSafeSiteConfig(siteConfig);
  fs.mkdirSync(outputRoot, { recursive: true });
  const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-tool-onboarding-site-'));
  const stagedSiteConfig = path.join(stagingDir, 'site.json');
  fs.copyFileSync(siteConfig, stagedSiteConfig);
  let packaged;
  try {
    packaged = await packager({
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
      extraResource: [stagedSiteConfig],
      ignore: [
        /^\\?\/dist(?:\\?\/|$)/,
        /^\\?\/tests(?:\\?\/|$)/,
        /^\\?\/docs(?:\\?\/|$)/,
        /^\\?\/\.git(?:\\?\/|$)/,
        /^\\?\/\.github(?:\\?\/|$)/,
        /^\\?\/config\/site\.local\.json$/,
        /^\\?\/config\/site\.json$/,
      ],
    });
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
  const target = packaged[0];
  const result = { target, executable: path.join(target, 'AI-Tool-Onboarding.exe'), siteConfig };
  console.log(JSON.stringify(result, null, 2));
  return result;
}

if (require.main === module) {
  main().catch((error) => { console.error(error.stack || error.message); process.exit(1); });
}

module.exports = { assertSafeSiteConfig, resolveSiteConfigPath, main };
