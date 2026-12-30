# 安装器与下载设计

## 1. 平台策略

MVP 优先支持：

```text
Windows 10/11 x64
```

macOS 和 Linux 在 Windows 闭环稳定后加入。

## 2. 下载源策略

每个软件包应支持：

- 官方源；
- 站长配置的备用镜像；
- 可选的站点 CDN；
- SHA-256 或签名校验；
- 失败重试和换源。

## 3. 不直接打包第三方二进制

除非完成许可证和再分发审查，否则安装器运行时下载第三方软件，并校验版本和哈希。

## 4. 安装策略

- 检测到已安装且版本满足要求时跳过；
- 版本过旧时提示升级或自动升级；
- 失败时不删除用户已有可用版本；
- 安装前显示即将执行的组件；
- 需要管理员权限时明确解释原因；
- 默认不要求用户打开终端。

## 5. 国内网络

不能假设官方源一定可用。站点配置需要支持：

```text
primaryUrl
fallbackUrls[]
hash
version
platform
architecture
```

下载源切换不应改变安装包内容，所有源必须验证同一个哈希或签名。

## 6. 当前安装清单原型

项目已经加入安全的安装清单和 dry-run 执行器：

```text
packages/core/src/installer.js
```

当前清单：

- CC Switch：读取 GitHub Release metadata，选择 Windows MSI，要求 SHA-256 后再下载和执行；
- Codex：Windows 优先使用 OpenAI Codex 的 standalone release binary，下载后做 SHA-256 校验，放入用户级工具目录并加入用户 PATH；不要求新手预装 Node.js/npm；
- Node.js：保留为 Fork 的兼容性 manifest，但不再是默认 Codex 前置任务；
- Claude Code：使用固定的 `Anthropic.ClaudeCode` winget 任务；
- 所有已安装组件都会先检测，重复运行默认跳过；安装完成后刷新 PATH 并执行工具检查。

当前不把任意命令交给服务器或站点配置。若某个站点需要镜像或不同安装源，应在 Fork 的受控 manifest 中替换，并保留哈希/签名校验。


## 7. 安装执行器

桌面原型已经将安装按钮接入受控执行器：

- CC Switch：读取 GitHub release metadata，选择平台资产，使用 SHA-256 校验后再下载；Windows MVP 使用 MSI 安装流程；
- Codex：读取预定义 release metadata，下载并安装经过 SHA-256 校验的 Windows standalone binary；
- Claude Code：使用预定义 Windows winget 命令；
- 不允许从服务器直接下发任意命令；
- 失败时停止后续任务并显示错误。

正式发布前仍需在干净 Windows 虚拟机完成安装、权限、重复运行和回滚验证。
