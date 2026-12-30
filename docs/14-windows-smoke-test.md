# Windows 端到端冒烟测试清单

状态：待在干净 Windows 10/11 x64 虚拟机执行

## 测试准备

- [ ] 创建全新 Windows 10/11 x64 虚拟机快照；
- [ ] 不预装 CC Switch、Codex、Claude Code；
- [ ] 准备目标 New API 测试账号和可撤销 API Key；
- [ ] 确认测试账号至少有一个 Codex 兼容模型和一个 Claude 兼容模型；
- [ ] 将站点配置写入 `config/site.local.json`，不提交该文件；
- [ ] 记录测试机 Windows 版本、架构、是否有管理员权限、是否有 winget。

## A. Codex 全新安装

1. [ ] 启动助手；
2. [ ] 选择 Codex；
3. [ ] 输入 API Key；
4. [ ] 确认 `/v1/models` 验证成功；
5. [ ] 确认环境检查显示 CC Switch 未安装；
6. [ ] 点击开始安装；
7. [ ] 确认 CC Switch MSI 安装完成；
8. [ ] 即使没有 Node.js/npm，也应继续完成；Windows MVP 的 Codex standalone 安装不依赖 Node.js/npm；
9. [ ] 确认 Codex 安装完成且 `codex --version` 检查成功；
10. [ ] 点击 Codex 导入按钮，在 CC Switch 中确认；
11. [ ] 若选择了 Claude Code，确认 Codex 导入完成后再点击 Claude Code 导入按钮；
12. [ ] 确认 CC Switch 中出现 New API provider；
13. [ ] 点击“检查是否可用”；
14. [ ] 用 Codex 发起一次低成本真实请求；
15. [ ] 截图保存安装、导入和真实请求结果。

## B. Claude Code 全新安装

1. [ ] 回滚到干净快照；
2. [ ] 选择 Claude Code；
3. [ ] 验证 API Key；
4. [ ] 完成 CC Switch 和 Claude Code 安装；
5. [ ] 在 CC Switch 中确认 Claude 导入；
6. [ ] 确认 `claude --version` 检查成功；
7. [ ] 用 Claude Code 发起一次低成本真实请求；
8. [ ] 记录是否需要重启终端或重启系统才能刷新 PATH。

## C. 重复运行和失败处理

- [ ] 重新运行助手，已安装组件被跳过；
- [ ] 下载中断后重试不会留下可执行的 `.partial` 文件；
- [ ] 错误 API Key 显示清晰错误，不泄露 Key；
- [ ] 关闭 CC Switch 后再点击导入，错误提示可理解；
- [ ] 无 winget 时显示可执行的下一步；
- [ ] 无管理员权限时显示权限原因；
- [ ] 目标域名不可达时在合理时间内超时并允许重试；
- [ ] 中转站返回空模型列表时阻止继续安装；
- [ ] 重新运行不会覆盖用户已有配置。

## 通过标准

只有以下条件全部满足才可以把 MVP 标为“Windows 实测通过”：

- Codex 和 Claude Code 至少各完成一次真实安装或明确记录不支持原因；
- 至少一个工具完成真实 API 请求；
- CC Switch 导入在真实桌面环境中完成；
- 重复运行、网络错误、权限错误均有清晰结果；
- 测试记录中不包含真实 API Key、绑定码或完整请求内容。

