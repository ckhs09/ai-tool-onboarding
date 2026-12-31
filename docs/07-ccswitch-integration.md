# CC Switch 接入规范

## 1. 角色定位

CC Switch 是用户本地的 AI 工具与供应商配置管理器。接入助手负责安装和首次导入，完成后用户可以独立打开和使用 CC Switch。

## 2. MVP 流程

主流程复用 AI 服务网站（默认是 New API）自带的 CC Switch 导入：助手先解释网站和账号，再打开密钥页面；用户创建使用凭证，点击对应密钥旁的“CC Switch”，在 CC Switch 中确认后回到助手点击一个总体确认按钮。助手不写入 CC Switch 私有数据，也不自动设为默认配置或读取导入结果。备用流程仅在用户已有 API Key 且主动展开时，生成 `ccswitch://v1/import` 请求。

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
## 6. 当前导入入口

官方主流程使用 New API 页面上的“CC Switch”按钮。备用手动 Key 流程通过 `ccswitch://v1/import` 打开 CC Switch，并要求用户自行确认。两条路径都不会由本项目自动选择默认配置或验证内部导入状态。
