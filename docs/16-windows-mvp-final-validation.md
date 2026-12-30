# Windows MVP 最终验收记录

日期：2026-12-30  
提交：`f54842b fix: complete Windows MVP audit and validation`

## 已执行并通过

- `npm test`：62/62 通过。
- `npm run check:syntax`：通过。
- `npm run check:config`：通过，当前站点为 `https://api.chatnest.top/`。
- `npm run check:docs`：16 个文档通过。
- `npm run validate:mvp`：通过。
- `npm run validate:winget`：Claude Code 包元数据可解析，未执行安装。
- `npm run validate:codex-release`：Codex Windows x64 release 元数据、SHA-256 可解析。
- `npm run validate:ccswitch-protocol`：本机 `ccswitch://` 已注册，处理程序为 `D:\1010\cc-switch.exe`。
- `npm run validate:ccswitch-download`：真实下载 CC Switch Windows MSI 并校验通过：
  - 版本：`v4.0.65`
  - 文件：`CC-Switch-v4.0.65-Windows.msi`
  - SHA-256：`0e80539a356f379b5d41bb377df19e04b440a5497c3936594fbece031dff3efa`
- 真实 New API 站点连通性：未携带 Key 请求 `/v1/models` 返回 HTTP 401 `Invalid token`，说明地址可达；没有使用或记录真实 Key。

## 最终 Windows 便携包

```text
D:\Temp\ai-tool-onboarding-chatnest-dist-final3\AI-Tool-Onboarding-win32-x64
```

已确认：

- `AI-Tool-Onboarding.exe` 存在；
- `resources/site.json` 包含 ChatNest AI 配置；
- 发布包不包含 `resources/site.local.json`；
- 最终 exe 启动后页面标题为 `AI Tool Onboarding`，品牌显示 `ChatNest AI`；
- UI 冒烟流程通过：欢迎页 → 工具选择 → 连接页；短 Key 被正确拒绝；
- 包内配置没有 API Key。

## 仍不能由当前代码单独证明的事项

1. 没有可撤销的真实 API Key，因此没有验证真实模型列表权限和真实 AI 请求。
2. `ccswitch://` 只能证明系统已经尝试唤起 CC Switch；CC Switch 是否在内部保存配置、当前 provider 是否切换成功，仍需要用户在 CC Switch 窗口确认。
3. 由于没有公开的 CC Switch 回执接口，程序不会把“协议已打开”冒充为“配置已完成”。
4. Claude Code 的 winget 元数据可解析，但此前真实下载阶段遇到 `0x80072efd` 网络错误；本机仍不能称为 Claude Code 安装成功。
5. 没有在全新、干净的 Windows 10/11 x64 机器完成完整安装链路，因此不能把当前开发机验证当作干净机验收。
6. 当前产物是 Electron 便携目录，不是 `Setup.exe`；没有数字签名，PowerShell 查询结果为 `NotSigned`。

这些限制已在 UI、测试和文档中按“环境通过 / 用户确认 / 真实请求未验证”区分，没有伪装成自动完成。