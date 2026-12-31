const fs = require('node:fs');
const crypto = require('node:crypto');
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
  const secretParam = /(?:^|[_-])(key|api[_-]?key|token|secret|password|auth)(?:$|[_-])/i;
  const suspiciousSecret = /(?:^|\b)sk-[a-z0-9_-]{12,}/i;
  function inspectValue(value, pathName) {
    if (typeof value !== 'string') return;
    if (suspiciousSecret.test(value)) throw new Error(`Site config contains a possible API key at ${pathName}.`);
    if (!/^https?:\/\//i.test(value)) return;
    let url;
    try { url = new URL(value); } catch { return; }
    if (url.username || url.password) throw new Error(`Site config URL contains credentials at ${pathName}.`);
    for (const [key] of url.searchParams) {
      if (secretParam.test(key)) throw new Error(`Site config URL contains a secret-like query parameter at ${pathName}.`);
    }
    if (url.hash && secretParam.test(url.hash.replace(/^#/, ''))) {
      throw new Error(`Site config URL contains a secret-like fragment at ${pathName}.`);
    }
  }
  function walk(value, pathName = 'config') {
    if (typeof value === 'string') return inspectValue(value, pathName);
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) walk(child, pathName + '.' + key);
  }
  walk(config);
  if (config?.features?.ccswitch === false) throw new Error('A publish build requires CC Switch because the onboarding flow uses New API official CC Switch import.');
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

function defaultElectronCacheRoot() {
  if (process.env.ELECTRON_CACHE) return path.resolve(process.env.ELECTRON_CACHE);
  if (process.platform === 'win32') {
    return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'electron', 'Cache');
  }
  return path.join(os.homedir(), '.cache', 'electron');
}

function findCachedElectronZip(cacheRoot, fileName) {
  if (!fs.existsSync(cacheRoot)) return null;
  const direct = path.join(cacheRoot, fileName);
  if (fs.existsSync(direct)) return direct;
  for (const entry of fs.readdirSync(cacheRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(cacheRoot, entry.name, fileName);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function makeElectronDownloadOptions(electronVersion) {
  const cacheRoot = defaultElectronCacheRoot();
  const fileName = `electron-v${electronVersion}-win32-x64.zip`;
  const cachedZip = findCachedElectronZip(cacheRoot, fileName);
  const download = { cacheRoot };
  if (cachedZip) {
    download.checksums = { [fileName]: sha256File(cachedZip) };
    console.log(`Using cached Electron artifact: ${cachedZip}`);
  }
  return download;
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
  const packageJson = require(path.join(projectRoot, 'package.json'));
  const electronVersion = require('electron/package.json').version;
  const downloadOptions = makeElectronDownloadOptions(electronVersion);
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
      appVersion: packageJson.version,
      electronVersion,
      download: downloadOptions,
      tmpdir: process.env.PACKAGER_TEMP ? path.resolve(process.env.PACKAGER_TEMP) : undefined,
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
        // Never ship the old guide images. Only opt-in local builds may include cropped real photos.
        ...(process.env.LOCAL_GUIDE_PHOTOS === '1' ? [] : [/^\\?\/apps\/desktop\/renderer\/guide-photos-local(?:\\?\/|$)/]),
        /^\\?\/apps\/desktop\/renderer\/guide-images(?:\\?\/|$)/,
        /^\\?\/dist(?:[^\\?\/]*)(?:\\?\/|$)/,
        /^\\?\/(?:README|CHANGELOG|RELEASE_NOTES|SECURITY|CODE_OF_CONDUCT)\.md$/i,
        /^\\?\/\.gitignore$/i,
        /^\\?\/tests(?:\\?\/|$)/,
        /^\\?\/docs(?:\\?\/|$)/,
        /^\\?\/scripts(?:\\?\/|$)/,
        /^\\?\/config(?:\\?\/|$)/,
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
