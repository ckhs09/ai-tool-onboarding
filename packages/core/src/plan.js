const TOOL_LABELS = {
  ccswitch: 'CC Switch',
  'node-runtime': 'Node.js 运行环境',
  codex: 'Codex',
  'claude-code': 'Claude Code',
};

function buildPlan({ selectedTools, features }) {
  const selected = Array.from(new Set(selectedTools || []));
  const plan = [
    { id: 'preflight', label: '检查电脑', kind: 'preflight' },
  ];

  if (features?.ccswitch !== false) {
    plan.push({ id: 'ccswitch', label: `准备 ${TOOL_LABELS.ccswitch}`, kind: 'tool', toolId: 'ccswitch' });
  }
  for (const toolId of selected) {
    if (!TOOL_LABELS[toolId] || toolId === 'ccswitch' || toolId === 'node-runtime') continue;
    plan.push({ id: toolId, label: `准备 ${TOOL_LABELS[toolId]}`, kind: 'tool', toolId });
  }

  return plan;
}

module.exports = { buildPlan, TOOL_LABELS };
