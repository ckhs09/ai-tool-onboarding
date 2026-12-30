const { detectEnvironment, verifyTool } = require('./environment');
const { executeInstall } = require('./installer');

function configuredDownloadSource(config, toolId) {
  const configured = config?.downloads?.[toolId];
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
    if (isToolInstalled(toolId, environment)) {
      const verification = await verifyToolImpl(toolId, environment);
      if (verification.ok) {
        results.push({ toolId, ok: true, skipped: true, verification });
        onStatus?.({ toolId, status: 'skipped', message: '已安装，跳过重复安装。' });
        continue;
      }
    }

    onStatus?.({ toolId, status: 'running' });
    try {
      const source = configuredDownloadSource(config, toolId);
      const result = await executeInstallImpl(toolId, {
        dryRun: false,
        destinationDir,
        installPackage: true,
        environment,
        signal,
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
