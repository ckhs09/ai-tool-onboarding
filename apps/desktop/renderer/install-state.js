(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.installFlow = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const pending = new Set(['running', 'cancelling']);
  const itemId = (item) => item.toolId || item.id;
  const labels = { ccswitch: 'CC Switch', codex: 'Codex', 'claude-code': 'Claude Code' };

  function actionFor(review) {
    if (!review) return { kind: 'check', label: '重新检查' };
    const entries = Object.entries(review.tools);
    if (review.computer.state !== 'ready' || entries.some(([, item]) => !['ready', 'missing', 'repair'].includes(item.state))) {
      return { kind: 'check', label: '重新检查' };
    }
    const changes = entries.filter(([, item]) => item.state !== 'ready').map(([toolId, item]) => ({ toolId, state: item.state }));
    if (!changes.length) return { kind: 'continue', label: '继续连接服务' };
    const verb = changes.every((item) => item.state === 'missing') ? '安装' : changes.every((item) => item.state === 'repair') ? '修复' : '安装并修复';
    return { kind: 'change', label: `${verb} ${changes.length === 1 ? labels[changes[0].toolId] : changes.length + ' 项工具'}`, changes };
  }

  function recovery(message) {
    if (/重启|reboot/i.test(message)) return '请保存文件并重启电脑，再打开助手重新检查。';
    if (/空间|磁盘|ENOSPC/i.test(message)) return '请查看提示的磁盘，确认可用空间后重新检查。';
    if (/sha-256|digest|hash|校验/i.test(message)) return '不要使用未通过校验的安装包。请重新检查，或按官方说明安装。';
    if (/网络|download|fetch|timeout|下载|timed out/i.test(message)) return '先确认能打开官方发布页，再重新检查；也可按官方说明手动安装。';
    if (/权限|拒绝|eacces|eperm|1603|740/i.test(message)) return '请确认你有安装权限；受管理的电脑请联系管理员。';
    return '点「重新检查」查看当前状态。若仍失败，可按官方说明手动安装，或联系帮助。';
  }

  function createState() {
    return { phase: 'idle', review: null, plan: [], rows: new Map(), message: '', progress: null, attempt: 0 };
  }

  function transition(state, event) {
    const { phase } = state;
    switch (event.type) {
      case 'load':
        if (pending.has(phase) || phase === 'loading') return false;
        state.rows.clear();
        state.phase = 'loading';
        state.message = '';
        break;
      case 'loaded':
        if (phase !== 'loading') return false;
        state.plan = event.plan;
        state.review = event.review || null;
        state.phase = 'ready';
        break;
      case 'loadFailed':
        if (phase !== 'loading') return false;
        state.phase = 'loadFailed';
        state.review = null;
        state.message = event.message;
        break;
      case 'start':
        if (phase !== 'ready' || (state.review && actionFor(state.review).kind !== 'change')) return false;
        state.phase = 'running';
        state.attempt += 1;
        state.message = '';
        state.progress = null;
        state.rows = new Map(state.plan.some((item) => item.id === 'preflight') ? [['preflight', 'running']] : []);
        break;
      case 'status': {
        const { toolId, status } = event.payload;
        if (!pending.has(phase) || !state.plan.some((item) => itemId(item) === toolId)) return false;
        if (!['running', 'skipped', 'succeeded', 'failed', 'cancelled'].includes(status)) return false;
        if (toolId !== 'preflight' && state.rows.get('preflight') === 'running') state.rows.set('preflight', 'succeeded');
        state.rows.set(toolId, status);
        if (state.progress?.toolId === toolId) state.progress = null;
        break;
      }
      case 'progress':
        if (phase !== 'running' || state.rows.get(event.payload.toolId) !== 'running' || !Number.isFinite(event.payload.percent)) return false;
        state.progress = event.payload;
        break;
      case 'cancel':
        if (phase !== 'running') return false;
        state.phase = 'cancelling';
        state.progress = null;
        state.message = '';
        break;
      case 'cancelFailed':
        if (phase !== 'cancelling' || event.attempt !== state.attempt) return false;
        state.phase = 'running';
        state.message = event.message;
        break;
      case 'settled': {
        if (!pending.has(phase) || event.attempt !== state.attempt) return false;
        const results = event.results || [];
        const failed = results.find((result) => !result.ok);
        if (state.rows.get('preflight') === 'running' && !event.error) state.rows.set('preflight', 'succeeded');
        for (const result of results) {
          if (!state.plan.some((item) => itemId(item) === result.toolId)) continue;
          state.rows.set(result.toolId, result.ok ? (result.skipped ? 'skipped' : 'succeeded') : (result.cancelled ? 'cancelled' : 'failed'));
        }
        const complete = state.plan.length > 0 && state.plan.every((item) => ['skipped', 'succeeded'].includes(state.rows.get(itemId(item))) && (item.id === 'preflight' || results.some((result) => result.toolId === itemId(item) && result.ok)));
        state.phase = failed?.cancelled ? 'cancelled' : (event.error || failed || !complete ? 'failed' : 'complete');
        state.progress = null;
        state.message = state.phase === 'failed'
          ? (event.error || (failed ? `${labels[failed.toolId] || failed.toolId} 安装失败：${failed.error || '请重试。'}` : '安装结果不完整，请重试。'))
          : '';
        if (state.phase !== 'complete') {
          for (const [id, status] of state.rows) if (status === 'running') state.rows.set(id, state.phase);
        }
        break;
      }
      default: return false;
    }
    return true;
  }

  function view(state) {
    const { phase, message, progress } = state;
    const running = pending.has(phase);
    const text = {
      idle: '', loading: '正在检查系统和所选工具…', loadFailed: `${message || '没能完成检查。'} ${recovery(message)}`, ready: '',
      running: message || (progress ? `正在下载 ${labels[progress.toolId] || progress.toolId}：${progress.percent}%` : '正在安装，请不要关闭窗口…'),
      cancelling: '正在取消安装，请稍候…', cancelled: '安装已取消。可以重新检查，已通过的工具不会重复安装。',
      failed: `${message} ${recovery(message)}`, complete: '电脑已准备好。下一步是连接 AI 服务网站。',
    }[phase];
    return {
      text, tone: phase === 'complete' ? 'success' : (['failed', 'loadFailed'].includes(phase) || (phase === 'running' && message) ? 'error' : ''),
      canProceed: ['ready', 'failed', 'cancelled', 'complete', 'loadFailed'].includes(phase),
      action: ({ complete: '继续连接服务', failed: '重新检查', cancelled: '重新检查', loadFailed: '重新检查' })[phase] || '开始安装',
      canCancel: phase === 'running', showCancel: running, canBack: !running,
    };
  }

  return { createState, transition, view, actionFor };
});
