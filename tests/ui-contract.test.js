const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'apps/desktop/renderer/index.html'), 'utf8');
const renderer = fs.readFileSync(path.join(root, 'apps/desktop/renderer/renderer.js'), 'utf8');
const plan = fs.readFileSync(path.join(root, 'packages/core/src/plan.js'), 'utf8');
const siteConfig = JSON.parse(fs.readFileSync(path.join(root, 'config/site.example.json'), 'utf8'));

test('novice UI uses semantic step labels and honest completion wording', () => {
  assert.match(html, /1 \/ 9 · 选择工具/);
  assert.match(html, />准备电脑</);
  assert.match(html, /aria-label="安装导航"/);
  assert.match(html, />连接服务</);
  assert.match(html, /请在工具里发送一条消息/);
  assert.match(html, /这里还没有自动验证成功/);
  assert.doesNotMatch(html, /step-number">[1345]</);
  assert.doesNotMatch(html, /打开中转站令牌页面/);
  assert.doesNotMatch(html, /配置已完成，请做一次最终检查/);
});

test('publish configuration keeps novice users on the official site import path', () => {
  assert.equal(siteConfig.features.manualApiKeyFallback, false);
  assert.match(html, /安全提醒/);
  assert.match(html, /不要复制、截图或转发 API Key/);
  assert.match(html, /ccswitch:/);
});

test('official import only becomes confirmable after the keys page is opened', () => {
  assert.match(renderer, /openProviderPage\('keysUrl'/);
  assert.match(renderer, /setPage\(flowState, 'keysUrl'\)/);
  assert.match(renderer, /acknowledgeOfficialImport\(flowState\)/);
  assert.match(renderer, /updateOfficialChecklistState\(\)/);
  assert.match(renderer, /markReturnedFromProvider/);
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




test('connection page keeps the novice stages and required controls', () => {
  for (const id of ['account-stage', 'key-stage', 'import-stage', 'account-ready-button', 'official-checklist', 'official-import-button', 'reopen-keys-button', 'key-ready-button', 'return-from-provider-button', 'provider-stage', 'provider-url', 'provider-use-button', 'provider-preview', 'register-button', 'login-button', 'connection-status']) {
    assert.match(html, new RegExp(`id="${id}"`), `missing required control: ${id}`);
  }
  assert.match(html, /AI 服务网站/);
  assert.match(html, /API Key 才是给 AI 工具使用的凭证/);
  assert.match(html, /我没有账号，去注册/);
  assert.match(html, /我有账号，去登录/);
  assert.match(html, /<details id="custom-provider"/);
  assert.match(html, /使用推荐站点/);
  assert.match(renderer, /config\.brand\.name/);
  assert.match(html, /填写网站首页地址/);
  assert.match(html, /API Key 只是给 AI 工具使用的通行证/);
  assert.match(html, /余额 \/ 充值 \/ 套餐/);
  assert.doesNotMatch(html, /tutorial-button/);
  assert.match(html, />打开密钥页</);
  assert.doesNotMatch(html, /id="confirm-import-button"/);
  assert.doesNotMatch(renderer, /中转站密钥页/);
  assert.match(renderer, /window\.onboarding\.setProvider/);
  assert.match(renderer, /useProviderSite/);
  assert.ok(renderer.includes("keyReadyButton.addEventListener('click', showImportConfirmation)"));
  assert.match(renderer, /renderSiteGuide\(\)/);
});

test('official handoff avoids per-tool checkboxes and leads to a real tool test', () => {
  assert.match(html, /点击这条 API Key 旁的“CC Switch”/);
  const connectionPage = html.match(/data-step="connection"[\s\S]*?<\/section>/)?.[0] || '';
  assert.doesNotMatch(connectionPage, /type="checkbox"/);
  assert.doesNotMatch(html, /我已完成网页和 CC Switch 操作，继续看测试方法/);
  assert.match(html, /创建 API Key/);
  assert.match(html, /在 CC Switch 中确认/);
  assert.match(html, /official-checklist-status/);
  assert.match(html, /aria-label="连接步骤"/);
  assert.match(html, /Alt \+ Tab/);
  assert.match(html, /我已创建 API Key，并点击了 CC Switch/);
  assert.match(html, /确认已导入，继续验证/);
  assert.match(renderer, /markReturnedFromProvider\(flowState\)/);
  assert.match(renderer, /acknowledgeOfficialImport\(flowState\)/);
  assert.match(html, /这里只记录你的下一步，不代表程序已验证导入/);
  assert.match(renderer, /reopen-keys-button.*openKeysPage/s);
  assert.doesNotMatch(renderer, /const container = document\.getElementById\('official-checklist'\)[\s\S]*?container\.replaceChildren\(\)/);
});

test('novice connection flow is staged instead of asking for a key first', () => {
  assert.match(renderer, /showConnectionStage\('provider'\)/);
  assert.match(renderer, /showConnectionStage\('key'\)/);
  assert.match(renderer, /showConnectionStage\('import'\)/);
  assert.match(renderer, /accountReadyButton\.addEventListener/);
  assert.match(renderer, /openAccountPage\('register'\)/);
  assert.match(renderer, /openAccountPage\('login'\)/);
});


test('step list matches rendered pages so the first click cannot target a missing page', () => {
  const stepIds = [...html.matchAll(/data-step=\"([^\"]+)\"/g)].map((match) => match[1]);
  assert.deepEqual(stepIds, ['welcome', 'connection', 'checking', 'plan', 'done']);
  assert.match(renderer, /const steps = \['welcome', 'connection', 'checking', 'plan', 'done'\];/);
});

test('official completion is guarded by the official flow state', () => {
  const returnBlock = renderer.match(/returnFromProviderButton\.addEventListener[\s\S]*?document\.getElementById\('connect-button'\)/)?.[0] || '';
  assert.match(returnBlock, /flowState\.mode !== 'official'/);
  assert.match(returnBlock, /canConfirmOfficial\(flowState\)/);
  assert.match(renderer, /setMode\(flowState, 'manual'\)/);
  assert.match(renderer, /providerPageOpened = false/);
});

test('site guide uses passive, local-only photos with a written fallback and guards confirmation', () => {
  for (const id of ['checkpoint', 'instructions', 'reopen', 'next']) {
    assert.match(html, new RegExp('id="site-guide-' + id + '"'));
  }
  assert.match(renderer, /const showingGuide = Boolean\(guide\)/);
  assert.match(html, /<aside class="connection-checkpoint"/);
  assert.doesNotMatch(html, /<img[^>]+guide-images/);
  assert.match(html, /<dialog id="guide-photo-viewer"/);
  assert.doesNotMatch(html, /不要勾自动切换/);
  assert.match(html, /使用中.*检测连通.*Codex 已收到回复.*ChatNest 有对应的使用记录/s);
  assert.ok(renderer.includes("if (first === -1) return;"));
  assert.ok(renderer.includes("panel.replaceChildren(note, preview, nav)"));
  const packaging = fs.readFileSync(path.join(root, 'scripts/package-windows.js'), 'utf8');
  assert.ok(packaging.includes("process.env.LOCAL_GUIDE_PHOTOS === '1' ? [] :"));
  assert.match(packaging, /guide-photos-local/);
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /guide-photos-local/);
  assert.ok(renderer.includes("keysOpening = opened || providerPageOpened ? 'opened' : 'failed'"));
  assert.match(renderer, /heading\.focus\(\{ preventScroll: true \}\)/);
  assert.match(renderer, /setAttribute\('aria-current', 'step'\)/);
  const styles = fs.readFileSync(path.join(root, 'apps/desktop/renderer/styles.css'), 'utf8');
  assert.doesNotMatch(styles, /\.connection-nav\s*\{[^}]*position\s*:/);
  assert.doesNotMatch(styles, /position\s*:\s*sticky/);
  const readyHandler = renderer.split("accountReadyButton.addEventListener('click'")[1].split('async function openKeysPage')[0];
  assert.match(readyHandler, /renderSiteGuide\(\)/);
  assert.doesNotMatch(readyHandler, /openKeysPage\(/);
  assert.doesNotMatch(renderer, /getElementById\('official-checklist'\)\.replaceChildren/);
  assert.match(renderer, /next.disabled = !providerPageOpened/);
  assert.match(renderer, /'site-guide-next'\).addEventListener\('click', showImportConfirmation\)/);
});


test('official verification keeps the compact wizard and removes the duplicate help action', () => {
  assert.match(renderer, /const verifying = name === 'done' && officialImportConfirmed/);
  assert.ok(renderer.includes("classList.toggle('connection-wizard', verifying)"));
  assert.ok(renderer.includes("getElementById('health-button').hidden = verifying"));
  assert.match(html, /id="import-status" class="status-line" role="status"/);
  assert.doesNotMatch(renderer, /请在其中检查配置或继续确认导入/);
});
