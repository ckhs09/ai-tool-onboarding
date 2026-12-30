# Changelog

所有值得用户注意的变化记录在这里。

## Unreleased
### 本轮 MVP 加固

- New API 支持 `/v1` 和嵌套路径前缀，支持通过 `provider.modelsPath` 适配兼容 Fork；
- Windows 检测覆盖常见的 `CC Switch.exe` 用户级安装路径和卸载注册表自定义目录，完成页增加“打开 CC Switch”；新增 `validate:ccswitch-protocol`；
- 健康检查把 CC Switch 作为必需组件，避免工具安装成功但配置管理器缺失时误报；
- 下载源网络失败提供面向新手的镜像配置提示；
- 自动化测试增加到 45 项；补充 MSI 成功但需要重启的退出码处理和 CC Switch 注册表路径发现。

- 完成项目骨架、产品/架构/安全/测试文档和站点配置示例；
- 完成 Electron Windows 优先 MVP 原型；
- 当前仍需干净 Windows 环境的真实安装与导入验收。

- 增加 New API 到 CC Switch 的深链接生成器；
- 增加 Codex/Claude Code 安装清单原型；
- 增加 dry-run 安装执行器和相关测试；
- 增加桌面接入助手的环境检测流程。

- 增加技术验证记录，记录 New API 绑定、CC Switch 分发和干净环境测试的阻塞点。

- 增加 API Key 验证页面和 New API `/v1/models` 连接测试；
- 增加 CC Switch release metadata、SHA-256 校验和 Windows MSI 安装执行器；
- 增加桌面原型中的逐工具 CC Switch 导入按钮；
- 将安装按钮接入受控执行器，默认仅通过用户明确点击启动。

- 增加安装后重新检测和健康检查；
- Codex 改为 Windows standalone release binary，不要求新手预装 Node.js/npm；
- CC Switch MSI 下载改为流式写入 `.partial` 文件并在 SHA-256 校验后原子完成；
- 增加逐工具唤起 CC Switch 导入请求和连通性检查；
- 增加 `check:syntax`、`validate:mvp` 和环境/运行时测试。

- 增加 Codex standalone release metadata 解析、SHA-256 校验、用户级安装目录和 PATH 更新；
- 增加下载重试与备用源切换；
- 增加 Windows 端到端冒烟测试清单和 Windows CI workflow。




