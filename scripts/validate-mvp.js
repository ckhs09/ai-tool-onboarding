const path = require('node:path');
const { loadSiteConfig, buildPlan, resolveInstallManifest } = require('../packages/core/src');
const { NewApiAdapter } = require('../packages/providers/new-api/adapter');

async function main() {
  const root = path.resolve(__dirname, '..');
  const config = loadSiteConfig(root);
  const adapter = new NewApiAdapter({
    baseUrl: config.provider.baseUrl,
    providerName: config.brand.name,
    homepage: config.brand.website,
    defaultModels: { codex: 'gpt-4.1', claude: 'claude-3-7-sonnet' },
  });
  const links = adapter.buildCcswitchLinks({ apiKey: 'sk-validation-only', availableModels: ['gpt-4.1'] });
  const plan = buildPlan({ selectedTools: ['codex', 'claude-code'], features: config.features });
  const ccswitch = await resolveInstallManifest('ccswitch', {
    platform: 'win32',
    arch: 'x64',
    releaseApiUrl: 'https://api.example/releases/latest',
    fetchImpl: async () => new Response(JSON.stringify({
      tag_name: 'v-test',
      assets: [{ name: 'CC-Switch-test-Windows.msi', browser_download_url: 'https://download.example/test.msi', digest: `sha256:${'a'.repeat(64)}` }],
    }), { status: 200 }),
  });
  console.log(JSON.stringify({
    provider: config.provider.type,
    plan: plan.map((step) => step.id),
    links: Object.keys(links),
    ccswitch: { version: ccswitch.version, fileName: ccswitch.fileName, hasDigest: Boolean(ccswitch.digest) },
  }, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
