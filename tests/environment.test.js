const test = require('node:test');
const assert = require('node:assert/strict');
const { verifyTool, expandWindowsEnvironment, windowsCandidates, extractWindowsInstalledPaths } = require('../packages/core/src/environment');

test('verifies CC Switch from a detected desktop application without invoking a CLI', async () => {
  const result = await verifyTool('ccswitch', {
    tools: { ccswitch: { found: true, path: 'C:\\Program Files\\CC Switch\\CCSwitch.exe', protocolRegistered: true, protocolMatches: true } },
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


test('does not treat an unknown CC Switch protocol as ready', async () => {
  const result = await verifyTool('ccswitch', {
    tools: { ccswitch: { found: true, path: 'C:\\Program Files\\CC Switch\\CCSwitch.exe' } },
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /无法确认/);
});

test('fails CC Switch verification when its deep-link protocol is known to be missing', async () => {
  const result = await verifyTool('ccswitch', {
    tools: { ccswitch: { found: true, path: 'C:\\Program Files\\CC Switch\\CCSwitch.exe', protocolRegistered: false } },
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /协议未注册/);
});

test('fails CC Switch verification when its protocol points to another executable', async () => {
  const result = await verifyTool('ccswitch', {
    tools: { ccswitch: { found: true, path: 'C:\\Program Files\\CC Switch\\CCSwitch.exe', protocolRegistered: true, protocolMatches: false } },
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /指向了另一份程序/);
});


test('compares the exact executable in the CC Switch protocol command', () => {
  const { protocolMatchesDetection } = require('../packages/core/src/environment');
  assert.equal(protocolMatchesDetection('"C:\\Program Files\\CC Switch\\CCSwitch.exe" "%1"', 'C:\\Program Files\\CC Switch\\CCSwitch.exe'), true);
  assert.equal(protocolMatchesDetection('"C:\\Program Files\\CC Switch\\CCSwitch.exe.bak" "%1"', 'C:\\Program Files\\CC Switch\\CCSwitch.exe'), false);
});

test('deduplicates and appends a user PATH entry without machine PATH pollution', () => {
  const { mergeUserPath } = require('../packages/core/src/installer');
  assert.deepEqual(mergeUserPath('C:\\Tools;c:\\tools;C:\\Existing', 'C:\\AI Tool Onboarding\\bin'), [
    'C:\\Tools',
    'C:\\Existing',
    'C:\\AI Tool Onboarding\\bin',
  ]);
});

test('treats a missing Windows user PATH value as an empty PATH', async () => {
  if (process.platform !== 'win32') return;
  const { readUserPath } = require('../packages/core/src/installer');
  const result = await readUserPath(async () => {
    const error = new Error('The system was unable to find the specified registry key or value.');
    error.code = 1;
    throw error;
  });
  assert.equal(result, '');
});
