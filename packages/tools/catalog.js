const TOOL_CATALOG = {
  ccswitch: {
    id: 'ccswitch',
    name: 'CC Switch',
    commandCandidates: ['ccswitch', 'CCSwitch'],
    required: true,
    installStatus: 'release-resolver-ready',
  },
  'node-runtime': {
    id: 'node-runtime',
    name: 'Node.js 运行环境',
    required: false,
    hidden: true,
    installStatus: 'winget-ready',
  },
  codex: {
    id: 'codex',
    name: 'Codex',
    commandCandidates: ['codex'],
    installStatus: 'npm-ready',
  },
  'claude-code': {
    id: 'claude-code',
    name: 'Claude Code',
    commandCandidates: ['claude', 'claude-code'],
    installStatus: 'winget-ready',
  },
};

module.exports = { TOOL_CATALOG };
