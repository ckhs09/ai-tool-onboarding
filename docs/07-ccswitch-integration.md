# CC Switch 接入规范

## 1. 角色定位

CC Switch 是用户本地的 AI 工具与供应商配置管理器。接入助手负责安装和首次导入，完成后用户可以独立打开和使用 CC Switch。

## 2. MVP 流程

```text
检测 CC Switch
→ 不存在则安装
→ 获取 New API 导入信息
→ 调用受支持的导入机制
→ 设置为默认/当前配置
→ 验证导入结果
→ 提供“打开 CC Switch”
```

## 3. 兼容策略

优先复用 CC Switch 官方支持的导入机制，不直接修改其内部数据库或私有文件格式。

如果导入机制不可用，必须先记录兼容性问题，不应在第一版通过未确认的内部格式写入配置。

## 4. 用户自由

完成接入后，用户应当能够：

- 打开 CC Switch；
- 查看 New API 配置；
- 手动添加其他供应商；
- 切换其他供应商；
- 继续管理其他 AI 工具。

项目不得通过锁定配置、隐藏导出或后台强制切换限制用户。

## 5. 待验证事项

- Windows 的推荐安装方式；
- CC Switch 当前支持的导入调用方式；
- 安装完成后如何确认导入成功；
- 是否有命令行或协议唤起方式；当前机器已确认 Windows 注册了 `ccswitch://`，项目提供 `npm run validate:ccswitch-protocol` 只读检查；
- 国内下载源和许可证要求。

## 5.1 Windows 发现与打开

CC Switch MSI 当前常见的用户级安装路径是：

```text
%LOCALAPPDATA%\Programs\CC Switch\CC Switch.exe
```

检测器同时保留 `CCSwitch.exe` 和 Program Files 变体，以兼容不同版本或安装方式。安装完成页提供“打开 CC Switch”按钮；它只打开已经检测到的本地程序，不修改 CC Switch 的私有数据。
## 6. MVP 导入按钮

MVP 完成页为每个工具提供单独导入按钮：

```text
[只导入 Codex]
[只导入 Claude Code]
```

一次只打开一个 `ccswitch://v1/import` 请求。用户确认当前导入完成后，再点击下一个工具；不能在同一时间连续唤起多个导入链接，否则 CC Switch 可能只保留最后一个请求。项目不直接修改 CC Switch 私有数据库。


