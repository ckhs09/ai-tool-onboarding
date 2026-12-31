# 技术验证记录

状态：进行中

> 说明：本文件包含累积的历史验证记录。涉及旧版 UI、旧按钮或旧测试数量的段落均不能代表当前工作区的发布状态；当前状态以 `docs/16-windows-mvp-final-validation.md` 和 `RELEASE_NOTES.md` 为准。

## 已完成

- Electron 桌面原型可以加载站点配置；
- Windows 环境检测可以识别 Node.js、CC Switch、Codex 和 Claude Code；
- 安装任务计划可以根据用户选择生成；
- New API → CC Switch 深链接生成器已实现并有测试；
- Codex Windows standalone release 安装计划已建立；
- Claude Code 的 Windows winget 安装计划已建立；
- CC Switch 已能读取 GitHub Release metadata，选择 Windows MSI，要求 GitHub SHA-256 digest 后才下载；
- 下载器已使用 `.partial` 临时文件，校验失败会清理临时文件；
- Codex 默认解析并安装 Windows standalone binary，不要求系统预装 Node.js/npm；
- 安装完成后会重新检测 CC Switch、Codex、Claude Code，避免把“命令执行成功”误报为“工具可用”；完成页健康检查还会把 CC Switch 纳入必需项，避免工具装好但导入管理器缺失时误报成功；
- Windows 安装后会合并刷新当前进程的用户/系统 PATH，避免 winget 安装完成但当前助手仍找不到命令；CC Switch 检测还会读取 Windows 卸载注册表中的 InstallLocation，因此不再假设它一定安装在 C: 盘；`winget` 缺失时会给出 App Installer 提示；MSI 返回 1641/3010（安装成功但需要重启）时不会被误报为失败；
- 安装编排已抽成可测试的序列模块，验证 CC Switch 先于用户工具、失败停止后续任务、已安装组件跳过和镜像配置传递；
- 当前自动化测试、配置检查和文档检查通过（当前测试总数以最新运行结果为准）；新增 New API `/v1`/路径前缀兼容、自定义模型路径和 CC Switch Windows 可执行文件名测试。

## 2026-12-30 实测证据

在当前 Windows x64 开发机上，未执行安装，但真实调用 GitHub Release API 并下载了 CC Switch MSI 到临时目录，随后删除临时目录：

```text
version: v4.0.65
file: CC-Switch-v4.0.65-Windows.msi
bytes: 21446656
sha256: 0e80539a356f379b5d41bb377df19e04b440a5497c3936594fbece031dff3efa
result: verified
```

这证明了“解析真实 release → 下载 → 流式 SHA-256 校验 → 清理临时文件”的链路；不证明 MSI 安装、UAC 或 CC Switch 内部导入已经完成。

随后尝试使用 `msiexec.exe /a` 把 MSI 解压到临时目录，当前开发机返回退出码 `1603` 且没有生成文件。这个结果不能直接归因于安装包损坏，可能与 Windows Installer 权限、MSI 安装条件或当前环境有关；因此仍必须在干净 Windows 虚拟机中进行真实安装验收。

可以在 Windows x64 上重复运行：

```powershell
npm run validate:ccswitch-download
```

该命令只下载到临时目录并校验，结束后清理文件，不会安装 CC Switch。

Codex standalone 只解析版本信息可以运行：

```powershell
npm run validate:codex-release
```

它不会下载或执行 Codex；实际下载时仍要求 release asset 提供 SHA-256。

## 2026-12-30 网络复测补充

重新运行 `npm run validate:ccswitch-download` 时，当前开发机到 GitHub release 资产的下载请求返回 `fetch failed`，而 release metadata 仍可解析。这说明“能读到版本信息”和“能下载二进制”是两个独立的验证项；代码会把这类错误提示为“无法连接下载源，请检查网络或配置镜像”，不会绕过 SHA-256 校验。站点发布前应配置经过审核的镜像，或在目标用户网络中再次验收。
## Codex standalone 实测证据

2026-12-30 在 Windows x64 上真实解析了 OpenAI Codex GitHub release metadata：

```text
version: rust-v0.180.0
file: codex-x86_64-pc-windows-msvc.exe
size: 412357936 bytes
sha256: 1ced3037c27ab68bd7e53e7ef5801293fea743ec7474b6318d2788c8d0bbf9a2
result: metadata verified
```

本次只解析 metadata，没有下载 412 MB 的 Codex binary，也没有执行安装。站点需要为国内网络准备可替换镜像时，可以使用 `downloads.codex.mirrorBaseUrl`，但镜像内容必须保持同一个 SHA-256。

## 当前开发机环境检测证据

当前开发机是 Windows x64，真实检测结果：

```text
Codex:   found, codex-cli 0.179.0-alpha.5.1
CC Switch: not found
Claude Code: not found
winget: v1.28.220
msiexec: C:\Windows\System32\msiexec.exe
```

这证明环境检测和 Codex 版本检查能在真实 Windows 上工作；由于 CC Switch 和 Claude Code 当前未安装，不能把这台开发机当成“全新安装成功”的证据。

## Claude Code 安装源实测证据

在当前 Windows x64 开发机上执行了只读的 winget metadata 查询：

```text
package: Anthropic.ClaudeCode
version: 2.1.356
installer: portable
architecture: win32-x64
installer SHA256: 3b0d13887fd48acda609da307745b241e334b613016ac55eb976f87202e48bd5
winget show exit: 0
```

可在 Windows 上重复运行只读检查：

```powershell
npm run validate:winget
```

这证明当前 manifest 的包 ID 可以被 winget 解析；没有执行安装，因此仍不等于 Claude Code 已在本机安装成功。

## 历史 Electron 运行时冒烟证据（旧版构建）

以下是旧版构建的历史记录，不代表当前工作区已完成 Electron 运行验证。通过 Electron remote debugging 读取了当时的真实渲染页面，确认：

```text
title: AI Tool Onboarding
brand: Your AI Station
welcome step: visible
tool/connection/checking/plan/done steps: hidden
New API website button: present
start-button click: welcome hidden, tools visible
tool choices: codex, claude-code
```

这证明页面实际加载了 preload 和 renderer，而不只是通过 JavaScript 语法检查；它仍不替代完整的真实安装/导入流程。

## 当前阻塞

### 1. New API 绑定接口需要针对实际版本确认

项目不能假设所有 New API Fork 都提供相同的登录、绑定、Key 和模型接口。需要用目标站点实际版本确认：

- 当前登录方式；
- 用户 API Key 获取方式；
- CC Switch 导入按钮生成的数据；
- 模型列表和权限接口；
- 站点是否有额外的反代或路径前缀。

### 2. CC Switch 的 Windows 分发方式仍需现场验收

代码已经能读取 GitHub release metadata、校验 SHA-256 并调用 `msiexec.exe /i ... /passive /norestart`。仍需在干净 Windows 环境确认安装目录、UAC、SmartScreen、重复安装和卸载行为；这些不能用单元测试替代。

### 3. Codex/Claude Code 的安装方式需要做干净环境测试

当前只建立了可审计的安装命令计划，不在开发机上自动执行。真实执行需要在 Windows 虚拟机或专门测试机中验证权限、PATH、杀毒软件和重复安装行为。

## 下一项技术验证

1. 使用目标 New API 实例创建一个最小权限测试 Key；
2. 在干净 Windows 10/11 x64 环境运行 Electron 包；
3. 验证 CC Switch MSI 安装、`ccswitch://` 唤起和 CC Switch 内确认导入；
4. 验证 Codex/Claude Code 的 `--version` 检查和至少一个真实请求；
5. 记录无 winget、网络中断、无管理员权限、SmartScreen 和重复运行结果。

## 不能通过猜测解决的事项

- New API 不同版本的私有接口路径；
- CC Switch 未公开的内部数据库格式；
- 第三方软件的再分发许可；
- 某个具体中转站的模型名称和协议配置。












## 历史本机 UI 与打包复测（旧版构建）

以下记录属于旧版构建的历史记录，不代表当前工作区的最终发布包。此前在当前 Windows x64 开发机使用本地 OpenAI-compatible mock 服务（只返回测试模型，不代表真实中转站请求）完成了 Electron UI 链路：

```text
欢迎页 → 选择 Codex → 输入测试 Key → /v1/models 验证
→ 环境检测 → 安装计划 → 跳过已安装 CC Switch/Codex
→ 完成页 → CC Switch 导入深链接调用 → 健康检查通过
```

本机检测结果：

```text
CC Switch: D:\1010\cc-switch.exe（已安装，来自自定义盘符）
Codex: codex-cli 0.179.0-alpha.5.1（已安装）
Claude Code: 未安装
```

补充实测：

- `ccswitch://` 注册表处理程序已确认指向 `D:\1010\cc-switch.exe`；
- 从 Electron IPC 调用 `ccswitch://v1/import?...` 返回 `opened: true`，且 CC Switch 进程仍在运行；这证明系统协议唤起链路可用，但没有修改 CC Switch 私有数据库，也没有把“收到协议”冒充成“用户已在 CC Switch 确认导入”；
- 使用 `winget install --id Anthropic.ClaudeCode --exact` 真实尝试安装，winget 解析到版本 `2.1.356`，但下载阶段返回 `InternetOpenUrl() failed (0x80072efd)`，因此 Claude Code 没有安装成功；
- 使用 `@electron/packager` 成功生成 Windows x64 便携目录，当前构建输出位于开发机的 `D:\Temp\ai-tool-onboarding\dist\AI-Tool-Onboarding-win32-x64`，可启动并加载 Electron UI。由于 C 盘剩余空间不足，构建输出没有复制到项目的 `outputs` 目录。

这次 UI 验证使用 mock Key `sk-ui-test-123456`，没有使用真实站点凭据。真实 New API Key、真实模型请求、CC Switch 内确认导入和干净 Windows 安装仍然需要站点运营方提供可撤销测试账号并在隔离机完成。
