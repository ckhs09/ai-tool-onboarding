const test = require('node:test');
const assert = require('node:assert/strict');
const { NewApiClient } = require('../packages/providers/new-api/client');
const { NewApiAdapter } = require('../packages/providers/new-api/adapter');

test('validates a New API key against the OpenAI-compatible models endpoint', async () => {
  const client = new NewApiClient({
    baseUrl: 'https://relay.example.com/',
    apiKey: 'sk-demo-key',
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://relay.example.com/v1/models');
      assert.equal(options.headers.Authorization, 'Bearer sk-demo-key');
      return new Response(JSON.stringify({ data: [{ id: 'model-a' }, { id: 'model-b' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  const result = await client.validateApiKey();
  assert.deepEqual(result.models, ['model-a', 'model-b']);
});

test('returns a readable error for an invalid key', async () => {
  const client = new NewApiClient({
    baseUrl: 'https://relay.example.com',
    apiKey: 'sk-demo-key',
    fetchImpl: async () => new Response(JSON.stringify({ error: { message: 'invalid api key' } }), { status: 401 }),
  });
  await assert.rejects(() => client.validateApiKey(), /invalid api key/);
});

test('does not silently choose a model when multiple models are available', () => {
  const adapter = new NewApiAdapter({ baseUrl: 'https://relay.example.com', defaultModels: {} });
  assert.deepEqual(adapter.resolveModels(['model-a', 'model-b']), { codex: '', claude: '' });
  assert.deepEqual(adapter.resolveModels(['model-a'], { codex: 'model-a', claude: 'model-a' }), { codex: 'model-a', claude: 'model-a' });
});


test('rejects an invalid provider URL before making a request', () => {
  assert.throws(() => new NewApiClient({ baseUrl: 'file:///tmp/provider', apiKey: 'sk-demo-key' }), /HTTP 或 HTTPS/);
});

test('returns a friendly error when the provider returns no models', async () => {
  const client = new NewApiClient({
    baseUrl: 'https://relay.example.com',
    apiKey: 'sk-demo-key',
    fetchImpl: async () => new Response(JSON.stringify({ data: [] }), { status: 200 }),
  });
  await assert.rejects(() => client.validateApiKey(), /没有返回可用模型/);
});

test('times out a provider request instead of leaving the onboarding screen hanging', async () => {
  const client = new NewApiClient({
    baseUrl: 'https://relay.example.com',
    apiKey: 'sk-demo-key',
    timeoutMs: 10,
    fetchImpl: () => new Promise(() => {}),
  });
  await assert.rejects(() => client.validateApiKey(), /超时/);
});
test('avoids duplicating the /v1 prefix when the station base URL already contains it', async () => {
  const client = new NewApiClient({
    baseUrl: 'https://relay.example.com/v1/',
    apiKey: 'sk-demo-key',
    fetchImpl: async (url) => {
      assert.equal(url, 'https://relay.example.com/v1/models');
      return new Response(JSON.stringify({ data: [{ id: 'model-a' }] }), { status: 200 });
    },
  });
  const result = await client.validateApiKey();
  assert.deepEqual(result.models, ['model-a']);
});

test('supports a configured relative models path for a forked New API prefix', async () => {
  const client = new NewApiClient({
    baseUrl: 'https://relay.example.com/api',
    modelsPath: 'models',
    apiKey: 'sk-demo-key',
    fetchImpl: async (url) => {
      assert.equal(url, 'https://relay.example.com/api/models');
      return new Response(JSON.stringify({ data: [{ id: 'model-a' }] }), { status: 200 });
    },
  });
  await client.validateApiKey();
});

test('rejects credentials embedded in the station URL', () => {
  assert.throws(() => new NewApiClient({ baseUrl: 'https://user:pass@relay.example.com', apiKey: 'sk-demo-key' }), /不能包含账号或密码/);
});
test('keeps a nested /api/v1 prefix from becoming /api/v1/v1', () => {
  const client = new NewApiClient({ baseUrl: 'https://relay.example.com/api/v1', apiKey: 'sk-demo-key' });
  assert.equal(client.getModelsUrl(), 'https://relay.example.com/api/v1/models');
});


test('rejects public HTTP stations to protect API keys', () => {
  assert.throws(() => new NewApiClient({ baseUrl: 'http://relay.example.com', apiKey: 'sk-demo-key' }), /生产环境必须使用 HTTPS/);
});

test('allows HTTP only for localhost development mocks', () => {
  assert.doesNotThrow(() => new NewApiClient({ baseUrl: 'http://127.0.0.1:3000', apiKey: 'sk-demo-key' }));
});
test('allows HTTP IPv6 loopback only for localhost development mocks', () => {
  assert.doesNotThrow(() => new NewApiClient({ baseUrl: 'http://[::1]:3000', apiKey: 'sk-demo-key' }));
});
