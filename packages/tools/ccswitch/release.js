const DEFAULT_LATEST_URL = 'https://github.com/farion1231/cc-switch/releases/latest/download/latest.json';
const DEFAULT_RELEASE_API_URL = 'https://api.github.com/repos/farion1231/cc-switch/releases/latest';

function platformKey({ platform = process.platform, arch = process.arch } = {}) {
  if (platform === 'win32' && arch === 'x64') return 'windows-x86_64';
  if (platform === 'win32' && arch === 'arm64') return 'windows-aarch64';
  if (platform === 'darwin' && arch === 'x64') return 'darwin-x86_64';
  if (platform === 'darwin' && arch === 'arm64') return 'darwin-aarch64';
  if (platform === 'linux' && arch === 'x64') return 'linux-x86_64';
  if (platform === 'linux' && arch === 'arm64') return 'linux-aarch64';
  throw new Error(`Unsupported CC Switch platform: ${platform}/${arch}`);
}

async function resolveLatestRelease({
  platform,
  arch,
  latestUrl = DEFAULT_LATEST_URL,
  mirrorBaseUrl = null,
  fetchImpl = globalThis.fetch,
} = {}) {
  const response = await fetchImpl(latestUrl, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`CC Switch release metadata returned HTTP ${response.status}`);
  const metadata = await response.json();
  const key = platformKey({ platform, arch });
  const asset = metadata.platforms?.[key];
  if (!asset?.url) throw new Error(`No CC Switch asset for ${key}`);

  let url = asset.url;
  if (mirrorBaseUrl) {
    const original = new URL(url);
    const mirror = new URL(mirrorBaseUrl);
    url = new URL(`${original.pathname}${original.search}`, mirror).toString();
  }
  return {
    version: metadata.version,
    platform: key,
    url,
    signature: asset.signature || null,
    digest: asset.digest || null,
    publishedAt: metadata.pub_date || null,
    source: latestUrl,
  };
}

function assetNamePattern(key) {
  if (key === 'windows-x86_64') return /Windows\.msi$/i;
  if (key === 'windows-aarch64') return /Windows-arm64\.msi$/i;
  if (key === 'darwin-aarch64' || key === 'darwin-x86_64') return /macOS\.dmg$/i;
  if (key === 'linux-x86_64') return /Linux-x86_64\.AppImage$/i;
  if (key === 'linux-aarch64') return /Linux-arm64\.AppImage$/i;
  return null;
}

async function resolveLatestGitHubRelease({
  platform,
  arch,
  releaseApiUrl = DEFAULT_RELEASE_API_URL,
  mirrorBaseUrl = null,
  fetchImpl = globalThis.fetch,
} = {}) {
  const key = platformKey({ platform, arch });
  const response = await fetchImpl(releaseApiUrl, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'ai-tool-onboarding' },
  });
  if (!response.ok) throw new Error(`CC Switch release API returned HTTP ${response.status}`);
  const release = await response.json();
  const pattern = assetNamePattern(key);
  const asset = release.assets?.find((item) => pattern?.test(item.name));
  if (!asset?.browser_download_url) throw new Error(`No downloadable CC Switch asset for ${key}`);
  const digest = typeof asset.digest === 'string' && asset.digest.startsWith('sha256:')
    ? asset.digest.slice('sha256:'.length)
    : null;
  if (!digest) throw new Error(`CC Switch release asset has no SHA-256 digest: ${asset.name}`);
  let url = asset.browser_download_url;
  if (mirrorBaseUrl) {
    const original = new URL(url);
    const mirror = new URL(mirrorBaseUrl);
    url = new URL(`${original.pathname}${original.search}`, mirror).toString();
  }
  return {
    version: release.tag_name || release.name,
    platform: key,
    fileName: asset.name,
    url,
    digest,
    publishedAt: release.published_at || null,
    source: releaseApiUrl,
  };
}

module.exports = {
  DEFAULT_LATEST_URL,
  DEFAULT_RELEASE_API_URL,
  platformKey,
  resolveLatestRelease,
  resolveLatestGitHubRelease,
};
