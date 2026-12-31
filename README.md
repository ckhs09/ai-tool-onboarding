# AI Tool Onboarding

> 面向 AI 工具新手的开源安装与配置助手。默认支持 New API、CC Switch、Codex 和 Claude Code。

## 项目目标

让一个几乎没有技术经验、电脑上也没有预装 AI 工具的用户，通过以下流程完成使用准备：

```text
下载接入助手 → 选择 Codex/Claude Code → 自动安装 CC Switch/工具 → 打开 New API 官方密钥页 → 用户使用官方 CC Switch 按钮导入 → 在实际工具中发送消息验证
```

项目不会把用户锁定在某一个中转站。New API 是第一方适配器和默认示例；CC Switch 会被自动安装；New API 官方导入由用户在 New API 页面发起，助手只记录逐项确认，不读取 CC Switch 内部配置。

## 当前状态

项目处于 **Windows 优先 MVP 技术验证阶段**。桌面流程、环境检测、CC Switch MSI 下载与 SHA-256 校验、Codex/Claude Code 安装任务和安装后检查已经建立。当前主流程复用 New API 自己的 CC Switch 官方导入：助手只负责安装环境和打开密钥页面，不读取用户密码、浏览器会话或 API Key；用户在 New API 页面创建密钥后，直接点击官方“CC Switch”按钮完成导入。手动 API Key 深链接只保留为兼容备用路径。

## MVP 范围

- Windows 10/11 x64 优先
- New API 接入
- CC Switch 自动安装；New API 官方导入由用户完成
- Codex standalone 自动安装
- Claude Code 自动安装
- New API 导入配置复用
- 安装完成后的验证提示
- 站长可通过配置文件修改域名、品牌和下载源

## 非目标

- 不重新开发 New API 后台
- 不替代 CC Switch
- 不做封闭的专属客户端
- 不在第一版支持所有 AI 工具
- 不默认收集 API Key、请求内容或遥测数据
- 不在第一版做复杂插件市场、MCP 商店或 Skills 商店

## 站点定制

站长 Fork 后复制 `config/site.example.json` 为 `config/site.local.json`，替换品牌、帮助地址、New API `provider.baseUrl` 和 `onboarding` 下的注册/登录/密钥/教程地址。如果你的 New API Fork 把模型接口放在不同路径，可按实际接口修改 `provider.modelsPath`（默认 `/v1/models`）。`config/site.local.json` 已被 Git 忽略，不能把真实 Key 放进去。主流程不要求用户把 Key 输入助手；只有选择备用方式时，Key 才会在本次助手运行期间暂存在内存中。

```powershell
Copy-Item config/site.example.json config/site.local.json
# 编辑 config/site.local.json 后启动
npm start
```


Windows 便携打包（在 Windows x64 上执行）：

```powershell
# 默认输出到 dist/；若系统盘空间不足，可把输出改到其他盘
$env:PACKAGER_OUT = "D:\Build\AI-Tool-Onboarding"
npm run pack:win
```

打包脚本要求提供真实站点配置：默认读取 `config/site.local.json`，也可以通过 `SITE_CONFIG_FILE` 指定路径。脚本会拒绝 `example.com` 和常见敏感字段，并将不含密钥的配置作为 `resources/site.json` 放入发布包。官方主流程不读取 API Key；备用流程的 API Key 仍只在用户运行期间暂存在内存中，不应写入站点配置。

如果国内网络需要镜像，可在 `downloads.ccswitch` 中提供受控的 `releaseApiUrl` 或 `mirrorBaseUrl`；安装器仍会对最终 MSI 做 SHA-256 校验，不接受任意命令。

## 文档入口

- [项目章程](docs/00-project-charter.md)
- [产品需求文档](docs/01-product-requirements.md)
- [用户流程](docs/02-user-flow.md)
- [ChatNest 认证能力审计](docs/17-chatnest-auth-audit.md)
- [MVP 范围与验收](docs/03-mvp-scope.md)
- [系统架构](docs/04-architecture.md)
- [技术设计](docs/05-technical-design.md)
- [New API 接入规范](docs/06-new-api-integration.md)
- [CC Switch 接入规范](docs/07-ccswitch-integration.md)
- [安装与下载设计](docs/08-installer-and-downloads.md)
- [安全设计](docs/09-security.md)
- [测试计划](docs/10-testing.md)
- [开发计划](docs/11-development-plan.md)
- [技术验证记录](docs/13-technical-validation.md)
- [Windows 端到端冒烟测试](docs/14-windows-smoke-test.md)
- [Windows MVP 最终验收记录](docs/16-windows-mvp-final-validation.md)
- [持续集成说明](docs/15-ci.md)
- [贡献指南](docs/12-contributing.md)
- [安全政策](SECURITY.md)
- [行为准则](CODE_OF_CONDUCT.md)
- [变更记录](CHANGELOG.md)
- [当前版本发布说明](RELEASE_NOTES.md)
- [架构决策记录](docs/adr/0001-project-direction.md)

## 目录结构

```text
apps/
  desktop/          本地接入助手
  website/          下载页与站长配置说明
packages/
  core/             安装、检测、任务编排
  providers/        New API 等中转站适配器
  tools/            CC Switch、Codex、Claude Code 适配器
config/             示例站点配置
scripts/            构建、打包、校验脚本
tests/              集成测试与样例
```

## 重要原则

1. **用户先看到结果，不看到实现细节。**
2. **CC Switch 是能力，不是用户必须理解的概念。**
3. **New API 是默认适配器，但项目保持可配置和可 Fork。**
4. **不把第三方二进制文件直接无审计地打包进仓库。**
5. **所有下载都必须校验来源、版本和哈希。**
6. **第一版先把一个平台的完整路径做稳定，再扩展工具和系统。**

## 开发前状态

本仓库已经包含可运行的 Electron 原型和核心模块。下一步是用目标站点配置在干净 Windows 10/11 x64 环境验证：CC Switch 实际安装、New API 官方导入、工具版本检查和真实请求。








