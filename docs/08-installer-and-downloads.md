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
- Claude Code：使用固定版本的 Anthropic Windows x64 原生包，不依赖 WinGet；
- 所有已安装组件都会先检测，重复运行默认跳过；安装完成后刷新 PATH 并执行工具检查。

当前不把任意命令交给服务器或站点配置。若某个站点需要镜像或不同安装源，应在 Fork 的受控 manifest 中替换，并保留哈希/签名校验。


## 7. 安装执行器

桌面原型已经将安装按钮接入受控执行器：

- CC Switch：读取 GitHub release metadata，选择平台资产，使用 SHA-256 校验后再下载；Windows MVP 使用 MSI 安装流程；
- Codex：读取预定义 release metadata，下载并安装经过 SHA-256 校验的 Windows standalone binary；
- Claude Code：先从官方 npm 下载原生包，失败时自动尝试 npm 镜像，再解包并安装到当前用户目录；
- 不允许从服务器直接下发任意命令；
- 失败时停止后续任务并显示错误。

正式发布前仍需在干净 Windows 虚拟机完成安装、权限、重复运行和回滚验证。

## 8. Windows 下载降级与发布维护

这不是一个「找个镜像地址」的问题，而是下载链路的可靠性和供应链完整性问题：查版本的接口可能先失败，安装包连接也可能在传到一半时卡住。参考 [Electron 的自定义镜像和校验设计](https://www.electronjs.org/docs/latest/tutorial/installation) 和 [WinGet 按架构声明安装包地址与校验值的清单](https://learn.microsoft.com/en-us/windows/package-manager/package/manifest)，将「从哪里下载」和「信任哪个文件」分开：

- 默认先查官方版本信息。Windows x64 的 CC Switch、Codex 若查不到可校验的官方版本，使用仓库里预先核对过的固定版本；此时界面明确提示不是最新版本。自定义版本接口时，不替换成预设版本。
- 文件优先走官方地址，再走已配置的备用直链，最后才尝试公共加速。公共加速只转发两款软件在 GitHub 上的固定版本文件，不接收账户、API Key 或导入链接，也不提供文件校验值。站长可以用工具配置里的 `enablePublicFallback: false` 关闭公共加速和内置固定版本降级。
- 没有数据时 20 秒超时，单次最长 12 分钟；每个源有限重试，换源从头下载。同一版本用同一个官方 SHA-256；校验不通过不会安装。本地权限或磁盘空间错误不靠换源重试。
- 公共加速站有成功记录也有超时记录，不能保证所有国内线路。长期建议使用可维护的站点 CDN：先确认允许再分发，再同步未经修改的原文件，记录上游版本和校验值；更新固定版本时重新验包，持续从国内不同运营商检查下载成功率。
- Claude Code 的原生 npm 包独立于 WinGet。官方 npm 和 npmmirror 下载同一固定 x64 版本，先核对压缩包，只解出 `claude.exe`，再核对可执行文件并运行版本检查。用户不需要安装 Node.js、npm 或 WinGet；解包用 Windows 自带的 `tar.exe`。发布更新时先以官方 npm 的完整性字段核对压缩包，再记录包与可执行文件的 SHA-256。
