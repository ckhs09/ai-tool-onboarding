const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function assertSecureDownloadUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('下载地址无效。'); }
  const host = parsed.hostname.toLowerCase();
  const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) {
    throw new Error('下载源必须使用 HTTPS；HTTP 仅允许本机调试。');
  }
  return parsed.toString();
}

async function downloadOne({ url, destinationDir, fileName, expectedSha256, fetchImpl, onProgress }) {
  let response;
  try {
    response = await fetchImpl(url, { redirect: 'follow' });
  } catch (error) {
    const message = error?.message || String(error);
    throw new Error(`无法连接下载源，请检查网络或配置镜像。（${message}）`);
  }
  if (!response.ok || !response.body) throw new Error(`Download failed with HTTP ${response.status}`);
  const contentLength = Number(response.headers.get('content-length') || 0);
  const safeName = path.basename(fileName);
  fs.mkdirSync(destinationDir, { recursive: true });
  const temporaryPath = path.join(destinationDir, `${safeName}.partial`);
  const finalPath = path.join(destinationDir, safeName);
  const hash = crypto.createHash('sha256');
  let received = 0;
  try {
    const output = fs.createWriteStream(temporaryPath, { flags: 'w' });
    let writeError = null;
    output.on('error', (error) => { writeError = error; });
    for await (const chunk of response.body) {
      if (writeError) throw writeError;
      const buffer = Buffer.from(chunk);
      if (!output.write(buffer)) await new Promise((resolve) => output.once('drain', resolve));
      if (writeError) throw writeError;
      hash.update(buffer);
      received += buffer.length;
      onProgress?.({ received, contentLength, percent: contentLength ? Math.round((received / contentLength) * 100) : null, url });
    }
    await new Promise((resolve, reject) => {
      if (writeError) return reject(writeError);
      output.once('finish', resolve);
      output.once('error', (error) => { writeError = error; reject(error); });
      output.end();
    });
    if (writeError) throw writeError;
    const actual = hash.digest('hex');
    if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
      throw new Error('Downloaded installer failed SHA-256 verification.');
    }
    fs.renameSync(temporaryPath, finalPath);
    return { path: finalPath, sha256: actual, bytes: received, url };
  } catch (error) {
    fs.rmSync(temporaryPath, { force: true });
    throw error;
  }
}

async function downloadAndVerify({
  url,
  fallbackUrls = [],
  destinationDir,
  fileName,
  expectedSha256,
  fetchImpl = globalThis.fetch,
  onProgress,
  retryCount = 1,
  retryDelayMs = 250,
}) {
  if (!expectedSha256 || !/^[a-f0-9]{64}$/i.test(expectedSha256)) {
    throw new Error('A SHA-256 digest is required before downloading an installer.');
  }
  const urls = [...new Set([url, ...fallbackUrls].filter(Boolean))].map(assertSecureDownloadUrl);
  if (urls.length === 0) throw new Error('No installer download URL is configured.');
  const failures = [];
  for (const candidate of urls) {
    for (let attempt = 0; attempt <= retryCount; attempt += 1) {
      try {
        return await downloadOne({ url: candidate, destinationDir, fileName, expectedSha256, fetchImpl, onProgress });
      } catch (error) {
        failures.push(`${candidate}: ${error.message}`);
        if (attempt < retryCount) await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (attempt + 1)));
      }
    }
  }
  throw new Error(`Installer download failed after retries and fallback sources. ${failures.slice(-3).join(' | ')}`);
}

module.exports = { downloadAndVerify, downloadOne, assertSecureDownloadUrl };



