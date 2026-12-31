# Windows MVP 最终验收记录

状态：Windows 优先 MVP 源码、自动化和便携包首屏冒烟验收；完整外部导入、真实请求和干净 Windows 端到端验收尚未完成，不把部分冒烟通过写成最终发布通过。

## 1. 当前产品流程

```text
选择 Codex / Claude Code
→ 检查电脑
→ 准备 CC Switch 和所选工具
→ 解释 AI 服务网站（中转站）是什么
→ 用户选择注册或登录
→ 用户回到助手，进入创建使用凭证步骤
→ 打开网站的“密钥 / API Keys”页面并创建使用凭证（API Key）
→ 用户点击密钥旁的官方 CC Switch 按钮
→ CC Switch 接收配置，用户按提示确认
→ 用户回到助手，点击“我已在网站和 CC Switch 完成以上步骤，去测试工具”
→ 用户在 Codex / Claude Code 中发送一条消息验证
```

助手不会读取密码、浏览器 Cookie、API Key 或 CC Switch 内部配置。最后的确认按钮只记录用户自我确认，不是程序自动验证结果。页面提供“重新打开网站密钥页面”用于外部步骤失败或需要重试的情况。

## 2. 备用流程

用户明确展开“高级：我已经有使用凭证（API Key）”后，才允许：

```text
粘贴已有使用凭证
→ 请求 /v1/models 验证
→ 选择模型（如需要）
→ 生成 ccswitch://v1/import
→ 用户在 CC Switch 中确认
```

备用流程不替代官方主流程，不会自动获取使用凭证，也不会读取浏览器登录状态。进入备用流程时，官方导入状态会被清除，不能用旧的官方确认按钮绕过状态机。

## 3. 本轮修复和验收要求

- 页面先解释“AI 服务网站（中转站）”的作用，再要求用户注册、登录或创建使用凭证；
- API Key 首次出现时解释为“使用凭证”，并明确不是登录密码；
- 注册、登录、创建凭证、官方导入和工具测试按不同阶段展示；
- 欢迎页不集中展示 API Key、Base URL、命令行等技术词；
- 环境检查不显示 Node.js、本地路径等内部信息；
- 安装计划只展示程序真实执行的准备任务，不把外部导入或测试伪装成自动任务；
- 注册、登录、教程按钮不会直接解锁官方导入确认；
- 官方返回按钮只在官方模式、已打开密钥页面、用户显式确认返回且状态机允许时进入完成页；
- 手动备用流程会清除官方导入状态；
- 完成页使用诚实的“只记录用户确认”说明，不声称已经验证 CC Switch 或真实请求；
- 备用 API Key 只在折叠的高级入口出现；
- HTML 页面节点与 renderer 步骤列表保持一致，首屏点击不能访问不存在的页面。

## 4. 可重复命令

```powershell
npm test
npm run check:syntax
npm run check:config
npm run check:docs
npm run validate:mvp
```

本轮实际结果：

- `npm test`：76/76 通过；
- `npm run check:syntax`：通过；
- `npm run check:config`：通过；
- `npm run check:docs`：通过；
- `npm run validate:mvp`：通过；
- `git diff --check`：通过。

已完成本轮打包命令：

```powershell
$env:PACKAGER_TEMP="D:\Temp\ai-tool-onboarding-pack-temp"
$env:PACKAGER_OUT="D:\Temp\ai-tool-onboarding-pack-output"
npm run pack:win
```

产物：`D:\Temp\ai-tool-onboarding-pack-output\AI-Tool-Onboarding-win32-x64\AI-Tool-Onboarding.exe`。已启动该便携包并观察到当前源码的欢迎/选择工具页面；点击“下一步：检查电脑”后成功进入当前源码的“连接服务”页面。

## 5. 当前未完成的桌面验证

以下仍未完成：

1. 从当前便携包完整走完检查、安装计划和安装任务；
2. 在真实浏览器中完成注册/登录、创建使用凭证和官方 CC Switch 导入；
3. 验证 CC Switch 内确认、真实 Codex/Claude Code 请求；
4. 在干净 Windows 10/11 x64 环境完成端到端安装。

项目自带 Electron 启动器仍报“Electron failed to install correctly”，所以本轮使用了本机已有 Electron 40 运行包完成打包和便携包启动验证；这不替代完整干净环境验收。

## 6. 已知外部依赖限制

以下事项不能由助手单独证明：

1. CC Switch 是否在内部保存官方导入结果；
2. Codex / Claude Code 是否对真实请求返回成功；
3. 不同 New API Fork 是否都保留同样的官方 CC Switch 按钮；
4. Claude Code 下载源或 winget 在当前网络是否可达；
5. 全新 Windows 10/11 x64 环境中的真实安装链路；
6. 当前便携包没有数字签名，Windows SmartScreen 可能提示风险。

这些限制必须在发布说明中明确，不得将用户确认写成程序验证。
