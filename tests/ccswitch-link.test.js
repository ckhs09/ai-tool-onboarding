const test = require('node:test');
const assert = require('node:assert/strict');
const { buildCcswitchImportLink, buildNewApiLinks } = require('../packages/providers/new-api/ccswitch-link');

test('builds a Claude Code deep link', () => {
  const link = buildCcswitchImportLink({
    app: 'claude',
    name: 'Demo Station',
    endpoint: 'https://relay.example.com',
    apiKey: 'sk-demo-key',
    model: 'claude-sonnet',
    apiFormat: 'anthropic',
  });
  assert.match(link, /^ccswitch:\/\/v1\/import\?/);
  assert.match(link, /app=claude/);
  assert.match(link, /endpoint=https%3A%2F%2Frelay\.example\.com/);
  assert.match(link, /apiKey=sk-demo-key/);
});

test('adds /v1 for Codex endpoint and uses Responses API format', () => {
  const links = buildNewApiLinks({
    providerName: 'Demo Station',
    baseUrl: 'https://relay.example.com',
    apiKey: 'sk-demo-key',
    models: { codex: 'gpt-codex' },
  });
  assert.match(links.codex, /endpoint=https%3A%2F%2Frelay\.example\.com%2Fv1/);
  assert.match(links.codex, /apiFormat=openai_responses/);
  assert.match(links.codex, /model=gpt-codex/);
});

test('rejects Codex links without a model', () => {
  assert.throws(() => buildCcswitchImportLink({
    app: 'codex',
    name: 'Demo',
    endpoint: 'https://example.com/v1',
    apiKey: 'sk-demo-key',
  }), /require a model/);
});

test('allows Claude imports without a forced model', () => {
  const link = buildCcswitchImportLink({
    app: 'claude',
    name: 'Demo',
    endpoint: 'https://relay.example.com',
    apiKey: 'sk-demo-key',
    apiFormat: 'anthropic',
  });
  assert.match(link, /app=claude/);
  assert.doesNotMatch(link, /model=/);
});
