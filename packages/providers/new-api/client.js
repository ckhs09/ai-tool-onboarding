const DEFAULT_MODELS_PATH = '/v1/models';

function normalizePath(value) {
  const path = String(value || '').trim();
  if (!path) return DEFAULT_MODELS_PATH;
  if (/^https?:\/\//i.test(path)) throw new Error('模型接口路径必须是同一中转站下的相对路径。');
  return `/${path.replace(/^\/+/, '')}`;
}

function isLocalhost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || (host === '::1' || host === '[::1]') || host.endsWith('.localhost');
}

function resolveModelsUrl(baseUrl, modelsPath = DEFAULT_MODELS_PATH) {
  const base = new URL(baseUrl);
  const configuredPath = normalizePath(modelsPath);
  const basePath = base.pathname.replace(/\/+$/, '');
  const pathname = basePath && basePath !== '/' && configuredPath.startsWith(`${basePath}/`)
    ? configuredPath
    : basePath.endsWith('/v1') && configuredPath.startsWith('/v1/')
      ? `${basePath.slice(0, -3)}${configuredPath}`
      : basePath && basePath !== '/'
        ? `${basePath}${configuredPath}`
        : configuredPath;
  base.pathname = pathname.replace(/\/\/+/g, '/');
  base.search = '';
  base.hash = '';
  return base.toString().replace(/\/$/, '');
}

class NewApiClient {
  constructor({ baseUrl, apiKey, modelsPath = DEFAULT_MODELS_PATH, fetchImpl = globalThis.fetch, timeoutMs = 15_000, allowInsecureLocalhost = true }) {
    let parsed;
    try {
      parsed = new URL(baseUrl);
    } catch {
      throw new Error('中转站地址无效，请联系站长检查配置。');
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('中转站地址必须使用 HTTP 或 HTTPS。');
    }
    if (parsed.protocol === 'http:' && (!allowInsecureLocalhost || !isLocalhost(parsed.hostname))) {
      throw new Error('生产环境必须使用 HTTPS；HTTP 只允许用于本机 localhost 调试。');
    }
    if (parsed.username || parsed.password) {
      throw new Error('中转站地址不能包含账号或密码。');
    }
    this.baseUrl = parsed.toString().replace(/\/$/, '');
    this.modelsPath = normalizePath(modelsPath);
    this.apiKey = apiKey;
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  getModelsUrl() {
    return resolveModelsUrl(this.baseUrl, this.modelsPath);
  }

  async validateApiKey() {
    if (!this.apiKey || String(this.apiKey).trim().length < 8) {
      throw new Error('API Key 太短或为空');
    }

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : null;
    let raceTimer;
    const timeout = new Promise((_, reject) => {
      raceTimer = setTimeout(() => {
        const error = new Error('request timeout');
        error.name = 'TimeoutError';
        reject(error);
      }, this.timeoutMs);
    });
    try {
      const response = await Promise.race([this.fetch(this.getModelsUrl(), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${String(this.apiKey).trim()}`,
          Accept: 'application/json',
        },
        ...(controller ? { signal: controller.signal } : {}),
      }), timeout]);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = body?.error?.message || body?.message || `中转站返回 HTTP ${response.status}`;
        throw new Error(message);
      }
      const models = Array.isArray(body?.data)
        ? body.data.map((item) => typeof item === 'string' ? item : item?.id).filter((id) => typeof id === 'string' && id.trim())
        : [];
      if (models.length === 0) throw new Error('中转站连接成功，但没有返回可用模型。');
      return { ok: true, models, raw: body };
    } catch (error) {
      if (error?.name === 'AbortError' || error?.name === 'TimeoutError') throw new Error('连接中转站超时，请检查网络或稍后重试。');
      if (error instanceof Error && error.message && !/fetch failed|network/i.test(error.message)) throw error;
      throw new Error(`无法连接中转站，请检查网络或站点地址。${error?.message ? `（${error.message}）` : ''}`);
    } finally {
      if (timer) clearTimeout(timer);
      if (raceTimer) clearTimeout(raceTimer);
    }
  }
}

module.exports = { NewApiClient, DEFAULT_MODELS_PATH, normalizePath, resolveModelsUrl, isLocalhost };

