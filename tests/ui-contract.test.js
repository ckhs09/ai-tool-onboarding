const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'apps/desktop/renderer/index.html'), 'utf8');
const renderer = fs.readFileSync(path.join(root, 'apps/desktop/renderer/renderer.js'), 'utf8');
const plan = fs.readFileSync(path.join(root, 'packages/core/src/plan.js'), 'utf8');

test('novice UI uses semantic step labels and honest completion wording', () => {
  assert.match(html, />选择工具</);
  assert.match(html, />准备电脑</);
  assert.match(html, />安装工具</);
  assert.match(html, />官方导入</);
  assert.match(html, /请在工具里发送一条消息/);
  assert.match(html, /助手只记录了你的确认/);
  assert.doesNotMatch(html, /step-number">[1345]</);
  assert.doesNotMatch(html, /打开中转站令牌页面/);
  assert.doesNotMatch(html, /配置已完成，请做一次最终检查/);
});

test('official import only becomes confirmable after the keys page is opened', () => {
  assert.match(renderer, /openProviderPage\('keysUrl'/);
  assert.match(renderer, /setPage\(flowState, 'keysUrl'\)/);
  assert.match(renderer, /canConfirmOfficial/);
  assert.match(renderer, /updateOfficialChecklistState\(\)/);
  assert.match(renderer, /checkboxes\) checkbox\.disabled = !keysPageOpened/);
  const registerBlock = renderer.match(/register-button[\s\S]{0,500}/)?.[0] || '';
  const loginBlock = renderer.match(/login-button[\s\S]{0,500}/)?.[0] || '';
  assert.doesNotMatch(registerBlock, /providerPageOpened\s*=/);
  assert.doesNotMatch(loginBlock, /providerPageOpened\s*=/);
});


test('external provider handoff requires an explicit return click before unlocking confirmation', () => {
  const officialBlock = renderer.match(/official-import-button[\s\S]*?(?=returnFromProviderButton\.addEventListener)/)?.[0] || '';
  assert.match(html, /id="return-from-provider-button"/);
  assert.match(renderer, /returnFromProviderButton\.addEventListener/);
  assert.match(renderer, /window\.onboardingFlow\.setPage\(flowState, 'keysUrl'\)/);
  assert.match(officialBlock, /providerPageOpened = true/);
  assert.doesNotMatch(officialBlock, /setPage\(flowState, 'keysUrl'\)/);
  assert.match(officialBlock, /clearManualCredentials\(\)/);
  assert.match(renderer, /function clearManualCredentials\(\)[\s\S]*?apiKey = ''[\s\S]*?connectionResult = null/);
});
test('automatic installation plan does not promise external import or real request checks', () => {
  assert.doesNotMatch(plan, /provider-binding/);
  assert.doesNotMatch(plan, /config-import/);
  assert.doesNotMatch(plan, /health-check/);
  assert.match(plan, /检查电脑/);
  assert.match(plan, /准备 \$\{TOOL_LABELS\.ccswitch\}/);
});



