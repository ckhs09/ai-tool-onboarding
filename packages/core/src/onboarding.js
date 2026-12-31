const { detectEnvironment, verifyTool } = require('./environment');
const { executeInstall } = require('./installer');

function configuredDownloadSource(config, toolId) {
  const configured = config?.downloads?.[toolId] ?? (toolId === 'claude-code' ? config?.downloads?.claudeCode : undefined);
  return Array.isArray(configured) ? (configured[0] || {}) : (configured || {});
}

function isToolInstalled(toolId, environment) {
  if (toolId === 'node-runtime') {
    return Boolean(environment.runtime?.nodeCommand?.found && environment.runtime?.npmCommand?.found);
  }
  return Boolean(environment.tools?.[toolId]?.found);
}

async function executeInstallSequence({
  selectedTools = [],
  config = { features: {}, downloads: {} },
  destinationDir,
  approvedChanges,
  checkBeforeInstall,
  detectEnvironmentImpl = detectEnvironment,
  verifyToolImpl = verifyTool,
  executeInstallImpl = executeInstall,
  onStatus,
  onProgress,
  onOutput,
  signal,
}) {
  const installIds = [
    ...(config.features?.ccswitch !== false ? ['ccswitch'] : []),
    ...selectedTools.filter((tool) => tool !== 'ccswitch'),
  ];
  const results = [];
  let environment = await detectEnvironmentImpl();

  for (const toolId of [...new Set(installIds)]) {
    if (signal?.aborted) {
      results.push({ toolId, ok: false, cancelled: true, error: '安装已取消。' });
      break;
    }
    const found = isToolInstalled(toolId, environment);
    const observed = environment.tools?.[toolId];
    const canChange = (state) => !approvedChanges || (observed && !observed.uncertain && approvedChanges.get(toolId) === state);
    let pathOnly = false;
    if (found) {
      const verification = await verifyToolImpl(toolId, environment);
      pathOnly = Boolean(approvedChanges && verification.ok && toolId !== 'ccswitch' && observed?.source !== 'PATH');
      if (verification.ok && !pathOnly) {
        results.push({ toolId, ok: true, skipped: true, verification });
        onStatus?.({ toolId, status: 'skipped', message: '已安装，跳过重复安装。' });
        continue;
      }
    }

    const state = found ? 'repair' : 'missing';
    if (pathOnly || !canChange(state)) {
      results.push({ toolId, ok: false, error: '本机状态与刚才的检查不同。请重新检查后再决定，不会自动改动这项工具。' });
      break;
    }
    onStatus?.({ toolId, status: 'running' });
    try {
      await checkBeforeInstall?.(toolId);
      const source = configuredDownloadSource(config, toolId);
      const result = await executeInstallImpl(toolId, {
        dryRun: false,
        destinationDir,
        installPackage: true,
        environment,
        signal,
        enablePublicFallback: source.enablePublicFallback !== false,
        ...(['ccswitch', 'codex'].includes(toolId) ? {
          releaseApiUrl: source.githubReleaseApiUrl || source.releaseApiUrl,
          metadataUrl: source.metadataUrl,
          mirrorBaseUrl: source.mirrorBaseUrl,
          fallbackUrls: source.fallbackUrls || [],
          maxDownloadBytes: source.maxDownloadBytes,
        } : {}),
        onProgress: (progress) => onProgress?.({ toolId, ...progress }),
        onOutput: (output) => onOutput?.({ toolId, output: String(output).slice(-1000) }),
      });
      environment = await detectEnvironmentImpl();
      const detection = toolId === 'node-runtime' ? environment.runtime?.nodeCommand : environment.tools?.[toolId];
      if (approvedChanges && result.rebootRequired) throw new Error('安装程序要求重启后才能完成检查。');
      if (approvedChanges) {
        const verified = await verifyToolImpl(toolId, environment);
        if (!verified.ok) throw new Error(verified.reason || '安装后核验未通过。');
        if (toolId !== 'ccswitch' && detection?.source !== 'PATH') throw new Error('安装后，终端搜索路径仍找不到此工具。');
      }
      results.push({ toolId, ok: true, result, detection });
      onStatus?.({ toolId, status: 'succeeded', detection });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const cancelled = Boolean(signal?.aborted) || /安装已取消/.test(message);
      results.push({ toolId, ok: false, cancelled, error: message });
      onStatus?.({ toolId, status: cancelled ? 'cancelled' : 'failed', error: message });
      break;
    }
  }
  return { results, environment };
}

module.exports = { executeInstallSequence, configuredDownloadSource, isToolInstalled };
