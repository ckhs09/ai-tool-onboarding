const TOOL_LABELS = {
  ccswitch: 'CC Switch',
  'node-runtime': 'Node.js 运行环境',
  codex: 'Codex',
  'claude-code': 'Claude Code',
};

function buildPlan({ selectedTools, features }) {
  const selected = Array.from(new Set(selectedTools || []));
  const plan = [
    { id: 'preflight', label: '检查电脑环境', kind: 'preflight' },
    { id: 'provider-binding', label: '准备中转站配置', kind: 'provider' },
  ];

  if (features?.ccswitch !== false) {
    plan.push({ id: 'ccswitch', label: `安装 ${TOOL_LABELS.ccswitch}`, kind: 'tool', toolId: 'ccswitch' });
  }
  for (const toolId of selected) {
    if (!TOOL_LABELS[toolId] || toolId === 'ccswitch' || toolId === 'node-runtime') continue;
    plan.push({ id: toolId, label: `安装 ${TOOL_LABELS[toolId]}`, kind: 'tool', toolId });
  }

  plan.push({ id: 'config-import', label: '导入并应用配置', kind: 'config' });
  plan.push({ id: 'health-check', label: '测试连接', kind: 'health' });
  return plan;
}

module.exports = { buildPlan, TOOL_LABELS };
