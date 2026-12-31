const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { loadSiteConfig, buildPlan, redactObject } = require('../packages/core/src');

const root = path.resolve(__dirname, '..');

test('loads the example site configuration', () => {
  const examplePath = path.join(root, 'config', 'site.example.json');
  const config = loadSiteConfig(root, { userConfigPath: examplePath });
  assert.equal(config.source, examplePath);
  assert.equal(config.provider.type, 'new-api');
  assert.equal(config.features.ccswitch, true);
  assert.deepEqual(config.provider.defaultModels, { codex: '', claude: '' });
  assert.equal(config.onboarding.registerUrl, 'https://example.com/sign-up');
  assert.equal(config.onboarding.keysUrl, 'https://example.com/keys');
});

test('derives missing novice onboarding pages from a provider base URL', (t) => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'onboarding-config-'));
  t.after(() => {
    fs.unlinkSync(fixturePath);
    fs.rmdirSync(fixtureRoot);
  });
  const fixturePath = path.join(fixtureRoot, 'site.json');
  fs.writeFileSync(fixturePath, JSON.stringify({ provider: { baseUrl: 'https://station.invalid' } }));
  const config = loadSiteConfig(root, { userConfigPath: fixturePath });
  assert.deepEqual(config.onboarding, {
    registerUrl: 'https://station.invalid/sign-up',
    loginUrl: 'https://station.invalid/sign-in',
    keysUrl: 'https://station.invalid/keys',
    tutorialUrl: 'https://station.invalid/tutorial/connect/',
  });
});

test('builds a novice-friendly installation plan', () => {
  const plan = buildPlan({ selectedTools: ['codex'], features: { ccswitch: true } });
  assert.deepEqual(plan.map((step) => step.id), [
    'preflight',
    'ccswitch',
    'codex',
  ]);
});

test('redacts secret-like fields', () => {
  const output = redactObject({ apiKey: 'sk-123456789', nested: { token: 'abc123456' } });
  assert.equal(output.apiKey, 'sk-…789');
  assert.equal(output.nested.token, 'abc…456');
});


