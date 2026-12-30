const DEFAULT_RELEASE_API_URL = 'https://api.github.com/repos/openai/codex/releases/latest';

function platformKey({ platform = process.platform, arch = process.arch } = {}) {
  if (platform === 'win32' && arch === 'x64') return 'x86_64-pc-windows-msvc';
  if (platform === 'win32' && arch === 'arm64') return 'aarch64-pc-windows-msvc';
  throw new Error(`Unsupported Codex standalone platform: ${platform}/${arch}`);
}

function assetNameFor(key) {
  return `codex-${key}.exe`;
}

async function resolveLatestCodexRelease({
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
  if (!response.ok) throw new Error(`Codex release API returned HTTP ${response.status}`);
  const release = await response.json();
  const assetName = assetNameFor(key);
  const asset = release.assets?.find((item) => item.name === assetName);
  if (!asset?.browser_download_url) throw new Error(`No Codex standalone asset for ${key}`);
  const digest = typeof asset.digest === 'string' && asset.digest.startsWith('sha256:')
    ? asset.digest.slice('sha256:'.length)
    : null;
  if (!digest) throw new Error(`Codex release asset has no SHA-256 digest: ${asset.name}`);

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
    size: asset.size || null,
    publishedAt: release.published_at || null,
    source: releaseApiUrl,
  };
}

module.exports = { DEFAULT_RELEASE_API_URL, platformKey, assetNameFor, resolveLatestCodexRelease };
