const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const flow = require('../apps/desktop/renderer/install-state.js');
const onboardingFlow = require('../apps/desktop/renderer/flow-state.js');
const { buildPlan } = require('../packages/core/src/plan');

const plan = buildPlan({ selectedTools: ['codex'] });
const ready = () => {
  const state = flow.createState();
  flow.transition(state, { type: 'load' });
  flow.transition(state, { type: 'loaded', plan });
  return state;
};
const results = [{ toolId: 'ccswitch', ok: true, skipped: true }, { toolId: 'codex', ok: true }];

test('missing results cannot be reported as complete, even after a status event', () => {
  const state = ready();
  flow.transition(state, { type: 'start' });
  flow.transition(state, { type: 'status', payload: { toolId: 'codex', status: 'succeeded' } });
  flow.transition(state, { type: 'settled', attempt: state.attempt, results: [results[0]] });
  assert.equal(state.phase, 'failed');
  assert.equal(flow.view(state).action, '重新检查');
});

test('cancelling freezes progress and an old cancel response cannot change a new attempt', () => {
  const state = ready();
  flow.transition(state, { type: 'start' });
  const attempt = state.attempt;
  assert.equal(flow.view(state).canBack, false);
  flow.transition(state, { type: 'cancel' });
  assert.equal(flow.view(state).canCancel, false);
  assert.equal(flow.transition(state, { type: 'progress', payload: { toolId: 'codex', percent: 95 } }), false);
  flow.transition(state, { type: 'settled', attempt, results: [{ toolId: 'ccswitch', ok: false, cancelled: true }] });
  assert.equal(state.phase, 'cancelled');
  assert.equal(flow.view(state).canBack, true);
  assert.equal(flow.transition(state, { type: 'start' }), false);
  flow.transition(state, { type: 'load' });
  flow.transition(state, { type: 'loaded', plan });
  flow.transition(state, { type: 'start' });
  assert.equal(flow.transition(state, { type: 'cancelFailed', attempt, message: 'old response' }), false);
  assert.equal(state.phase, 'running');
});

function mockElement() {
  const classes = new Set();
  const handlers = new Map();
  return {
    classList: {
      add: (v) => classes.add(v), remove: (v) => classes.delete(v), contains: (v) => classes.has(v),
      toggle: (v, on) => on ? classes.add(v) : classes.delete(v),
    },
    dataset: {}, children: [], getClientRects: () => [], focus() {},
    addEventListener: (type, handler) => handlers.set(type, handler),
    click() { if (!this.disabled) return handlers.get('click')?.(); },
    append(...children) { this.children.push(...children); },
    appendChild(child) { this.append(child); },
    replaceChildren(...children) { this.children = children; },
    querySelector(selector) { return this.children.find((el) => el.className?.split(' ').includes(selector.slice(1))); },
  };
}

test('going back from connection through preparation and tool selection keeps results and resumes without reinstalling', async () => {
  const elements = new Map();
  function get(id) {
    if (!elements.has(id)) elements.set(id, mockElement());
    return elements.get(id);
  }
  const document = {
    body: mockElement(), createElement: mockElement, getElementById: get,
    querySelector: get,
    querySelectorAll(selector) {
      if (selector === '#plan [data-plan-id]') return get('plan').children;
      if (selector === '.tool-option input:checked') return [{ value: 'codex' }];
      return [];
    },
  };
  let installs = 0;
  let loads = 0;
  const window = {
    installFlow: flow, onboardingFlow,
    onboarding: {
      getConfig: async () => ({ brand: { website: 'https://api.chatnest.top/' }, provider: {}, features: {} }),
      onInstallerStatus() {}, onInstallerProgress() {},
      detectEnvironment: async () => ({}),
      reviewPreparation: async () => { loads++; return { plan, computer: {state:'ready'}, tools: {ccswitch:{state:'ready'},codex:{state:'missing'}} }; },
      executeInstallPlan: async (_tools, changes) => {
        assert.equal(JSON.stringify(changes), JSON.stringify([{ toolId: 'codex', state: 'missing' }]));
        installs++; return results;
      },
    },
  };
  const source = fs.readFileSync(path.join(__dirname, '../apps/desktop/renderer/renderer.js'), 'utf8');
  await vm.runInNewContext(source, { document, window, URL });
  await get('start-button').click();
  await get('install-button').click();
  assert.equal(get('[data-step="plan"]').classList.contains('hidden'), false);
  await get('install-button').click();
  // Simulate the user already being part-way through the connection guide.
  get('account-stage').classList.remove('hidden');
  get('provider-stage').classList.add('hidden');
  await get('back-to-plan').click();
  await get('back-to-checking').click();
  assert.equal(get('[data-step="welcome"]').classList.contains('hidden'), false);
  await get('start-button').click();
  assert.deepEqual(get('plan').children.map((row) => row.querySelector('.pill').textContent), ['已安装，可使用', '已安装，可使用', '未安装']);
  assert.equal(get('installation-status').textContent, '');
  assert.equal(get('install-button').textContent, '安装 Codex');
  assert.equal(get('cancel-install-button').hidden, true);
  await get('install-button').click();
  assert.equal(installs, 2);
  assert.equal(get('install-button').textContent, '继续连接服务');
  await get('install-button').click();
  assert.equal(loads, 3);
  assert.equal(get('[data-step="connection"]').classList.contains('hidden'), false);
  assert.equal(get('account-stage').classList.contains('hidden'), false);
});
