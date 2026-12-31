# AI Tool Onboarding 0.1.2

## 发布重点

这是 Windows 优先 MVP 的新手流程收尾版本。

### 主流程

- 保留 CC Switch，复用 New API 官方自带的 CC Switch 导入；
- 主流程不要求用户复制或粘贴 API Key；
- 安装完成后只打开中转站密钥页面，由用户在 New API 页面完成官方导入；
- 打开网页不会直接解锁确认：用户必须回到助手点击“我已回到这里，继续确认”后，才能逐项记录导入；
- 多个工具必须分别导入并逐项确认；
- 注册页、登录页和教程页不会被误认为已经进入密钥导入阶段；
- 完成页改为“导入步骤已记录”，不声称程序验证了 CC Switch 或真实请求。

### 新手体验

- 去掉跳号步骤，改用“选择工具 / 准备电脑 / 安装工具 / 官方导入”；
- 欢迎页不再集中展示 API Key、Base URL、命令行等术语；
- 检查电脑页面隐藏 Node.js、本地路径等内部信息；
- 安装计划只显示程序真正执行的准备任务；
- 官方流程的“查看验证方法”不会伪装成自动健康检查；
- API Key 手动流程仍保留，但只放在折叠的备用区域。

### 验收

- `npm test`：72/72 通过；
- `npm run check:syntax`：通过；
- `npm run check:config`：通过；
- `npm run check:docs`：通过；
- `npm run validate:mvp`：通过；
- 最终 Windows 便携包已用真实站点配置生成，并用全新 userData 完成启动、欢迎页、工具选择、电脑检查、安装计划与官方导入状态冒烟验证；确认项必须在用户返回助手后才解锁。
- 发布构建会拒绝关闭 CC Switch 的站点配置，避免生成无法完成主流程的包。

## 外部依赖限制

- 程序无法读取 CC Switch 内部状态；
- 真实 AI 请求仍需用户在 Codex 或 Claude Code 中发送消息验证；
- New API 不同 Fork 可能调整官方 CC Switch 按钮位置；
- 当前便携包没有数字签名，Windows SmartScreen 可能显示风险提示；
- 正式构建使用 Electron v40.0.0；若构建机无法访问 Electron 下载源，可通过 `ELECTRON_CACHE` 提供已校验的官方运行包。当前 EXE 未做数字签名。
