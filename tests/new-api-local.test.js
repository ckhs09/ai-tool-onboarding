const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { NewApiClient } = require('../packages/providers/new-api/client');

test('talks to a real local OpenAI-compatible models endpoint', async (t) => {
  const server = http.createServer((request, response) => {
    assert.equal(request.url, '/v1/models');
    assert.equal(request.headers.authorization, 'Bearer sk-local-test');
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ data: [{ id: 'local-model' }] }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const address = server.address();
  const client = new NewApiClient({ baseUrl: `http://127.0.0.1:${address.port}`, apiKey: 'sk-local-test' });
  const result = await client.validateApiKey();
  assert.deepEqual(result.models, ['local-model']);
});
