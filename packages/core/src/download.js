const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DEFAULT_MAX_DOWNLOAD_BYTES = 1024 * 1024 * 1024;

function assertSecureDownloadUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('下载地址无效。'); }
  const host = parsed.hostname.toLowerCase();
  const local = host === 'localhost' || host === '127.0.0.1' || (host === '::1' || host === '[::1]');
  if (parsed.username || parsed.password) throw new Error('下载地址不能包含账号或密码。');
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) {
    throw new Error('下载源必须使用 HTTPS；HTTP 仅允许本机调试。');
  }
  return parsed.toString();
}

function cancellationError() {
  return new Error('安装已取消。');
}

function delay(ms, signal) {
  if (!signal) return new Promise((resolve) => setTimeout(resolve, ms));
  if (signal.aborted) return Promise.reject(cancellationError());
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    const cancel = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      reject(cancellationError());
    };
    signal.addEventListener('abort', cancel, { once: true });
  });
}

async function downloadOne({
  url,
  destinationDir,
  fileName,
  expectedSha256,
  fetchImpl,
  onProgress,
  signal,
  maxBytes = DEFAULT_MAX_DOWNLOAD_BYTES,
}) {
  const safeUrl = assertSecureDownloadUrl(url);
  let response;
  try {
    response = await fetchImpl(safeUrl, { redirect: 'follow', ...(signal ? { signal } : {}) });
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') throw cancellationError();
    const message = error?.message || String(error);
    throw new Error(`无法连接下载源，请检查网络或配置镜像。（${message}）`);
  }
  if (!response.ok || !response.body) throw new Error(`Download failed with HTTP ${response.status}`);
  if (response.url) {
    try {
      assertSecureDownloadUrl(response.url);
    } catch {
      throw new Error('下载重定向到了不安全的地址，已停止。');
    }
  }

  const contentLength = Number(response.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error(`下载文件超过大小限制（${maxBytes} bytes）。`);
  }
  const safeName = path.basename(fileName || '');
  if (!safeName || safeName === '.' || safeName === '..' || safeName === path.sep) throw new Error('安装文件名无效。');
  fs.mkdirSync(destinationDir, { recursive: true });
  const temporaryPath = path.join(destinationDir, `${safeName}.partial`);
  const finalPath = path.join(destinationDir, safeName);
  const hash = crypto.createHash('sha256');
  let received = 0;
  let output;
  try {
    if (signal?.aborted) throw cancellationError();
    output = fs.createWriteStream(temporaryPath, { flags: 'w' });
    let writeError = null;
    output.on('error', (error) => { writeError = error; });
    for await (const chunk of response.body) {
      if (signal?.aborted) throw cancellationError();
      if (writeError) throw writeError;
      const buffer = Buffer.from(chunk);
      if (received + buffer.length > maxBytes) {
        throw new Error(`下载文件超过大小限制（${maxBytes} bytes）。`);
      }
      if (!output.write(buffer)) await new Promise((resolve, reject) => {
        const drain = () => { cleanup(); resolve(); };
        const error = (reason) => { cleanup(); reject(reason); };
        const cancel = () => { cleanup(); reject(cancellationError()); };
        const cleanup = () => {
          output.removeListener('drain', drain);
          output.removeListener('error', error);
          signal?.removeEventListener('abort', cancel);
        };
        output.once('drain', drain);
        output.once('error', error);
        signal?.addEventListener('abort', cancel, { once: true });
        if (signal?.aborted) cancel();
      });
      if (writeError) throw writeError;
      hash.update(buffer);
      received += buffer.length;
      onProgress?.({ received, contentLength, percent: contentLength ? Math.round((received / contentLength) * 100) : null, url: safeUrl });
    }
    await new Promise((resolve, reject) => {
      if (writeError) return reject(writeError);
      output.once('finish', resolve);
      output.once('error', reject);
      output.end();
    });
    if (writeError) throw writeError;
    const actual = hash.digest('hex');
    if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
      throw new Error('Downloaded installer failed SHA-256 verification.');
    }
    fs.rmSync(finalPath, { force: true });
    fs.renameSync(temporaryPath, finalPath);
    return { path: finalPath, sha256: actual, bytes: received, url: safeUrl };
  } catch (error) {
    output?.destroy();
    try { fs.rmSync(temporaryPath, { force: true }); } catch { /* preserve the original failure */ }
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
  signal,
  maxBytes = DEFAULT_MAX_DOWNLOAD_BYTES,
}) {
  if (!expectedSha256 || !/^[a-f0-9]{64}$/i.test(expectedSha256)) {
    throw new Error('A SHA-256 digest is required before downloading an installer.');
  }
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) throw new Error('下载大小限制无效。');
  const urls = [...new Set([url, ...fallbackUrls].filter(Boolean))].map(assertSecureDownloadUrl);
  if (urls.length === 0) throw new Error('No installer download URL is configured.');
  const failures = [];
  for (const candidate of urls) {
    for (let attempt = 0; attempt <= retryCount; attempt += 1) {
      try {
        return await downloadOne({ url: candidate, destinationDir, fileName, expectedSha256, fetchImpl, onProgress, signal, maxBytes });
      } catch (error) {
        failures.push(`${candidate}: ${error.message}`);
        if (signal?.aborted) throw cancellationError();
        if (attempt < retryCount) await delay(retryDelayMs * (attempt + 1), signal);
      }
    }
  }
  throw new Error(`Installer download failed after retries and fallback sources. ${failures.slice(-3).join(' | ')}`);
}

module.exports = { DEFAULT_MAX_DOWNLOAD_BYTES, downloadAndVerify, downloadOne, assertSecureDownloadUrl };
