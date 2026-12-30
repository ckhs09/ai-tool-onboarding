# Windows MVP 最终验收记录

日期：2026-12-30  
状态：Windows 优先 MVP 验收记录（主流程已切换为 New API 官方 CC Switch 导入）

## 1. 产品主流程

```text
选择工具
→ 检查电脑
→ 安装 CC Switch 和所选工具
→ 打开 New API 令牌页面
→ 用户在 New API 页面注册/登录并创建 Key
→ 用户点击 Key 右侧的官方 CC Switch 按钮
→ 每个所选工具分别在 CC Switch 中确认
→ 回到助手逐项勾选确认
→ 在真实工具中发送消息验证
```

助手不会读取用户密码、浏览器 Cookie 或 API Key。它只打开配置页面，并把用户的明确确认记录为“用户已完成外部导入”。

## 2. 备用流程

用户明确展开“我已经有接入密钥，使用备用方式”后，才允许：

```text
粘贴已有 Key
→ 请求 /v1/models 验证
→ 选择模型（如需要）
→ 生成 ccswitch://v1/import
→ 用户在 CC Switch 中确认
```

这条流程不替代主流程，也不代表程序能够自动从 New API 获取 Key。

## 3. 已执行并通过

- `npm test`：63/63 通过（核心模块、下载、安装、New API 适配器和 CC Switch 链接测试）。
- `npm run check:syntax`：通过。
- `npm run check:config`：通过，当前站点为 `https://api.chatnest.top/`。
- `npm run check:docs`：通过。
- `npm run validate:mvp`：通过。
- `npm run validate:winget`：Claude Code 包元数据可解析，未执行安装。
- `npm run validate:codex-release`：Codex Windows x64 release 元数据、SHA-256 可解析。
- `npm run validate:ccswitch-protocol`：本机 `ccswitch://` 已注册，处理程序为 `D:\1010\cc-switch.exe`。
- `npm run validate:ccswitch-download`：真实下载 CC Switch Windows MSI 并校验通过：
  - 版本：`v4.0.65`
  - 文件：`CC-Switch-v4.0.65-Windows.msi`
  - SHA-256：`0e80539a356f379b5d41bb377df19e04b440a5497c3936594fbece031dff3efa`
- 真实 New API 站点连通性：未携带 Key 请求 `/v1/models` 返回 HTTP 401 `Invalid token`，说明地址可达；没有使用或记录真实 Key。
- Renderer 元素 ID 审计：页面引用的 ID 均存在；官方导入主流程与备用手动流程分开。

## 4. UI / 流程验收重点

- 官方导入按钮准确称为“打开中转站令牌页面”，不会假装已经直接完成导入。
- 官方主流程不显示复制/粘贴 Key 的步骤；Key 输入只在折叠的备用区域出现。
- 连接页动态列出本次选择的工具，并要求每个工具分别勾选“已在 CC Switch 中确认导入”。
- 未打开中转站页面或未勾选全部工具时，“我已为所有选中工具完成导入”不可点击。
- 完成页不再告诉官方流程用户点击不存在的工具按钮。
- 程序不会把“页面已打开”或“用户勾选确认”伪装成 CC Switch 内部配置已验证。

## 5. 最终 Windows 便携包

已验证的便携包目录：

```text
D:\Temp\ai-tool-onboarding-chatnest-dist-final3\AI-Tool-Onboarding-win32-x64
```

已确认：

- `AI-Tool-Onboarding.exe` 存在；
- `resources/site.json` 包含 ChatNest AI 配置；
- 发布包不包含 `resources/site.local.json`；
- 页面标题为 `AI Tool Onboarding`，品牌显示 `ChatNest AI`；
- 包内配置没有 API Key。

当前源码已经更新官方导入 UI 和文档；上述便携包在这些最新 UI 修改前生成，必须重新执行 `npm run pack:win` 才能把最新界面发布出去。

## 6. 仍不能由当前代码单独证明的事项

1. 没有可撤销的真实 API Key，因此没有验证真实模型列表权限和真实 AI 请求。
2. `ccswitch://` 只能证明系统已经尝试唤起 CC Switch；CC Switch 是否在内部保存配置、当前 provider 是否切换成功，仍需要用户在 CC Switch 窗口确认。
3. New API 官方导入是否在每个站点 Fork 中都暴露相同按钮，需要目标站点版本和真实账号再次确认。
4. Claude Code 的 winget 元数据可解析，但此前真实下载阶段遇到 `0x80072efd` 网络错误；本机不能称为 Claude Code 安装成功。
5. 没有在全新、干净的 Windows 10/11 x64 机器完成完整安装链路，因此不能把当前开发机验证当作干净机验收。
6. 当前产物是 Electron 便携目录，不是 `Setup.exe`；没有数字签名，PowerShell 查询结果为 `NotSigned`。

这些限制已在 UI、测试和文档中按“程序已完成 / 用户确认 / 真实请求未验证”区分，没有伪装成自动完成。
