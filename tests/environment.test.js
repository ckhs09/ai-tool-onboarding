const test = require('node:test');
const assert = require('node:assert/strict');
const { verifyTool, expandWindowsEnvironment, windowsCandidates, extractWindowsInstalledPaths } = require('../packages/core/src/environment');

test('verifies CC Switch from a detected desktop application without invoking a CLI', async () => {
  const result = await verifyTool('ccswitch', {
    tools: { ccswitch: { found: true, path: 'C:\\Program Files\\CC Switch\\CCSwitch.exe' } },
  });
  assert.equal(result.ok, true);
  assert.equal(result.version, null);
});

test('requires both node and npm for the Codex runtime prerequisite', async () => {
  const result = await verifyTool('node-runtime', {
    runtime: {
      nodeCommand: { found: true, path: 'node.exe' },
      npmCommand: { found: false, path: null },
    },
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /Node\.js\/npm/);
});


test('expands Windows environment variables when refreshing PATH', () => {
  const previous = process.env.TEST_ONBOARDING_PATH;
  process.env.TEST_ONBOARDING_PATH = 'C:\\Tools';
  assert.equal(expandWindowsEnvironment('%TEST_ONBOARDING_PATH%\\codex.exe'), 'C:\\Tools\\codex.exe');
  if (previous === undefined) delete process.env.TEST_ONBOARDING_PATH;
  else process.env.TEST_ONBOARDING_PATH = previous;
});
test('includes the per-user CC Switch executable name used by the Windows MSI', () => {
  if (process.platform !== 'win32') return;
  assert.equal(windowsCandidates('ccswitch').some((item) => item.endsWith('CC Switch\\CC Switch.exe')), true);
});
test('reads CC Switch install location from Windows uninstall registry', () => {
  const output = [
    'HKEY_LOCAL_MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ccswitch',
    '    DisplayName    REG_SZ    CC Switch',
    '    InstallLocation REG_SZ    D:\\1010\\',
  ].join('\\r\\n');
  assert.equal(extractWindowsInstalledPaths(output).includes('D:\\1010\\cc-switch.exe'), true);
});


test('fails CC Switch verification when its deep-link protocol is known to be missing', async () => {
  const result = await verifyTool('ccswitch', {
    tools: { ccswitch: { found: true, path: 'C:\\Program Files\\CC Switch\\CCSwitch.exe', protocolRegistered: false } },
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /协议未注册/);
});
