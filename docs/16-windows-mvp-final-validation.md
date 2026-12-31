# Windows MVP 最终验收记录

状态：Windows 优先 MVP 收尾验收（官方 CC Switch 导入为唯一主流程）

## 1. 当前产品流程

```text
选择工具
→ 检查电脑
→ 准备 CC Switch 和所选工具
→ 打开中转站密钥页
→ 用户在中转站注册/登录并进入密钥页面
→ 用户点击密钥右侧的官方 CC Switch 按钮
→ 用户为每个所选工具分别在 CC Switch 中确认
→ 回到助手逐项勾选确认
→ 助手显示“导入步骤已记录”
→ 用户在真实工具中发送一条消息验证
```

助手不会读取密码、浏览器 Cookie、API Key 或 CC Switch 内部配置。用户勾选只表示用户确认完成外部操作，不是程序自动验证结果。

## 2. 备用流程

用户明确展开“我已经有接入密钥，使用备用方式”后，才允许：

```text
粘贴已有 Key
→ 请求 /v1/models 验证
→ 选择模型（如需要）
→ 生成 ccswitch://v1/import
→ 用户在 CC Switch 中确认
```

备用流程不替代官方主流程，不会自动获取 Key，也不会读取浏览器登录状态。

## 3. 本轮修复和验收要求

- 页面不再使用跳号步骤，改为“选择工具 / 准备电脑 / 安装工具 / 官方导入”等语义标题；
- 欢迎页不集中展示 API Key、Base URL、命令行等技术词；
- 环境检查不显示 Node.js、本地路径等内部信息；
- 安装计划只展示程序真实执行的准备任务，不再把“导入并应用配置”“测试连接”伪装成自动任务；
- 注册、登录、教程按钮不会解锁官方导入确认；
- 只有打开中转站密钥页面并点击“我已回到这里，继续确认”后，逐工具确认项才可操作；
- 多工具必须逐项确认；
- 完成页使用“导入步骤已记录”，不声称已经验证 CC Switch 或真实请求；
- 官方流程的“查看验证方法”不会伪装成自动健康检查；
- 备用 API Key 仍然只在折叠区域出现。

## 4. 可重复命令

```powershell
npm test
npm run check:syntax
npm run check:config
npm run check:docs
npm run validate:mvp
```

发布前还必须执行：

```powershell
npm run pack:win
```

并以最终 `.exe` 做一次欢迎页、选择工具、检查电脑、安装计划和官方导入页面冒烟测试。源码通过不等于最终便携包通过。

## 5. 本机发布包验收记录

本机 Windows x64 上使用真实站点配置构建了 Electron v40.0.0 便携目录，并以全新 userData 启动。已观察到欢迎页、工具选择、环境检测、安装计划和官方导入页面；安装计划识别到本机已有 CC Switch 与 Codex 后正常跳过。官方密钥页打开成功后，确认项仍保持禁用；点击“我已回到这里，继续确认”后才解锁。

已运行并通过：`npm test`（72/72）、`npm run check:syntax`、`npm run check:config`、`npm run check:docs`、`npm run validate:mvp`。新增打包规则会拒绝关闭 CC Switch 的发布配置。

## 6. 已知外部依赖限制

以下事项不能由助手单独证明：

1. CC Switch 是否在内部保存官方导入结果；
2. Codex / Claude Code 是否对真实请求返回成功；
3. 不同 New API Fork 是否都保留同样的官方 CC Switch 按钮；
4. Claude Code 下载源或 winget 在当前网络是否可达；
5. 全新 Windows 10/11 x64 环境中的真实安装链路；
6. 当前便携包没有数字签名，Windows SmartScreen 可能提示风险。

这些限制必须在发布说明中明确，不得将用户确认写成程序验证。
