const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadSiteConfig, buildPlan, redactObject } = require('../packages/core/src');

const root = path.resolve(__dirname, '..');

test('loads the example site configuration', () => {
  const config = loadSiteConfig(root);
  assert.equal(config.provider.type, 'new-api');
  assert.equal(config.features.ccswitch, true);
  assert.deepEqual(config.provider.defaultModels, { codex: '', claude: '' });
  assert.equal(config.onboarding.registerUrl, 'https://api.chatnest.top/sign-up');
  assert.equal(config.onboarding.keysUrl, 'https://api.chatnest.top/keys');
});

test('derives novice onboarding pages from a provider base URL', () => {
  const config = loadSiteConfig(root, { userConfigPath: path.join(root, 'config', 'site.example.json') });
  assert.equal(config.onboarding.loginUrl, 'https://example.com/sign-in');
  assert.equal(config.onboarding.tutorialUrl, 'https://example.com/tutorial/connect/');
});

test('builds a novice-friendly installation plan', () => {
  const plan = buildPlan({ selectedTools: ['codex'], features: { ccswitch: true } });
  assert.deepEqual(plan.map((step) => step.id), [
    'preflight',
    'provider-binding',
    'ccswitch',
    'codex',
    'config-import',
    'health-check',
  ]);
});

test('redacts secret-like fields', () => {
  const output = redactObject({ apiKey: 'sk-123456789', nested: { token: 'abc123456' } });
  assert.equal(output.apiKey, 'sk-…789');
  assert.equal(output.nested.token, 'abc…456');
});


