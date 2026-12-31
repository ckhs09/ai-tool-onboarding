# 技术设计

## 1. 安装任务模型

安装流程由可恢复任务组成：

```text
preflight
→ ccswitch
→ selected-tools
→ official-provider-import（用户在网页中完成）
→ user-request-validation（用户在工具中完成）
```

只有自动执行的任务进入安装计划；官方导入和真实请求验证是用户在外部页面/工具中完成的步骤，不伪装成自动任务。

每个自动任务应具备：

- `id`：稳定标识；
- `status`：pending/running/succeeded/failed/cancelled；
- `progress`：0-100；
- `retryable`：是否可重试；
- `rollback`：失败时是否可回滚；
- `redactedLog`：脱敏日志。

## 2. 配置优先级

```text
命令行参数/临时绑定
  > 站点配置文件
  > 默认安全值
```

不要把用户 API Key 写进项目配置文件或构建产物。

## 3. 站点配置

建议使用 `config/site.example.json`，由站长在构建或发布时提供自己的配置。

配置至少包括：

- `brand.name`；
- `brand.logo`；
- `provider.type`；
- `provider.baseUrl`；`provider.modelsPath`（默认 `/v1/models`，用于兼容路径前缀）；
- `support.url`；
- `downloads`；
- `features.manualApiKeyFallback`。

## 4. 本地数据

MVP 当前不把 API Key 写入磁盘。本地只保留运行中的任务状态和脱敏诊断信息；正式版本如需记住配置，必须使用操作系统安全存储并提供清除入口。

敏感凭证应使用操作系统安全存储。若无法使用，应最小化保存时间并提供清除入口。

## 5. 失败处理

失败时必须：

1. 停止后续依赖任务；
2. 保留已有可用配置；
3. 标记可重试任务；
4. 给出用户可理解提示；
5. 提供脱敏诊断日志。

