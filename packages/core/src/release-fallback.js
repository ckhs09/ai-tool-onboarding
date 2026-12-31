const { assertSecureDownloadUrl } = require('./download');

// Checked-in, versioned upstream metadata for Windows x64. The mirror never supplies a digest.
const pinned = Object.freeze({
  ccswitch: Object.freeze({
    version: 'v4.0.66', platform: 'windows-x86_64', fileName: 'CC-Switch-v4.0.66-Windows.msi',
    url: 'https://github.com/farion1231/cc-switch/releases/download/v4.0.66/CC-Switch-v4.0.66-Windows.msi',
    digest: 'bcd7bee67533a0e6a34682195a88af2621908b9fbd07c7e82bc5410472d92882', size: 21655552,
  }),
  codex: Object.freeze({
    version: 'rust-v0.180.0', platform: 'x86_64-pc-windows-msvc', fileName: 'codex-x86_64-pc-windows-msvc.exe',
    url: 'https://github.com/openai/codex/releases/download/rust-v0.180.0/codex-x86_64-pc-windows-msvc.exe',
    digest: '1ced3037c27ab68bd7e53e7ef5801293fea743ec7474b6318d2788c8d0bbf9a2', size: 412357936,
  }),
});

function backupUrls(toolId, url, configured, { enablePublicFallback = true } = {}) {
  const upstream = new URL(assertSecureDownloadUrl(url));
  const repo = { ccswitch: 'farion1231/cc-switch', codex: 'openai/codex' }[toolId];
  const path = upstream.pathname.split('/');
  const publicAsset = repo && upstream.origin === 'https://github.com' && !upstream.search && !upstream.hash
    && path.length === 7 && path.slice(1, 3).join('/') === repo && path[3] === 'releases'
    && path[4] === 'download' && /^[\w.-]+$/.test(path[5]) && /^[\w.-]+$/.test(path[6]);
  return [...configured, ...(enablePublicFallback && publicAsset ? [`https://gh.monlor.com/${upstream.href}`] : [])];
}

module.exports = { pinned, backupUrls };
