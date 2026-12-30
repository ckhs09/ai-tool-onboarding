# New API 接入规范

## 1. 目标

让接入助手能够在不要求用户理解 API 配置的情况下，获得当前用户有权限使用的配置，并复用 New API 已有的 CC Switch 导入能力。

## 2. 推荐绑定流程

优先级从高到低：

### 方案 A：浏览器登录 + 本机绑定

```text
助手生成短期绑定请求
→ 打开 New API 登录页面
→ 用户登录并确认绑定
→ New API 返回一次性绑定凭证
→ 助手交换配置
```

### 方案 B：一次性绑定码

```text
用户在 New API 页面登录
→ 页面生成短期绑定码
→ 用户复制到助手
→ 助手交换配置
```

### 方案 C：API Key 兜底

```text
用户手动输入自己的 API Key
→ 助手仅在本地使用
→ 不默认上传或记录
```

MVP 可以先实现方案 B，再评估方案 A。

## 3. 逻辑接口需求

具体接口名称不得在未确认 New API 版本前写死。适配器需要抽象出以下能力：

- `createBindingRequest()`；
- `exchangeBindingCode()`；
- `getCurrentUser()`；
- `getEntitlements()`；
- `getAvailableModels()`；
- `getProviderImportPayload()`；
- `validateCredential()`。

## 4. 配置原则

- 使用当前用户权限，不使用站长主 Key；
- 绑定凭证应短期、单次或有限次数有效；
- 站点返回的数据必须经过 schema 校验；
- 不把完整 Key 写入普通日志；
- 配置导入失败时不能覆盖用户已有可用配置。

## 5. 待验证事项

- 当前 New API 版本是否存在可复用的登录/绑定接口；
- 现有 CC Switch 导入链接是否可以由助手安全触发；
- 是否可以获取用户可用模型而不暴露管理员信息；
- 不同 New API Fork 的接口差异；
- 站点需要提供哪些 CORS、回调或下载配置。

## 6. CC Switch 导入链路（已实现链接生成器）

项目已增加一个纯函数模块，用于把“用户级配置”转换为 `ccswitch://v1/import` 深链接：

```text
packages/providers/new-api/ccswitch-link.js
```

当前生成器支持：

- Claude Code provider 链接；
- Codex provider 链接；
- endpoint、apiKey、model、apiFormat 和 homepage 参数；
- Codex endpoint 自动补齐 `/v1`；
- 生成时不保存 API Key。

生成的链接只允许在本机短时间内使用，不应写入普通日志、网页源码、Issue 或遥测数据。后续正式接入应优先使用短期绑定凭证交换用户级 Key，避免把长期 Key 直接放入 URL。

## 7. 当前实现状态

- 配置链接生成：已实现并有单元测试；
- New API 登录/绑定：未实现；
- New API 用户权限和模型读取：未实现；
- New API 版本差异兼容：待技术验证；
- 真实导入触发：待在 Windows 环境验证。

## 8. MVP 已实现的 API Key 流程

在无法确认不同 New API Fork 的浏览器绑定接口前，MVP 先支持本地 API Key 验证：

```text
用户输入 Key
→ GET {baseUrl}/v1/models（如果站点有路径前缀，可用 `provider.modelsPath` 覆盖）
→ 使用 Bearer 认证
→ 返回可用模型数量
→ 用模型列表生成 CC Switch 导入链接
```

API Key 只在 Electron 主进程和当前内存流程中使用。正式版本仍应提供短期绑定码，并避免长期 Key 直接进入 URL。

## 9. 路径前缀兼容

有些 New API Fork 的站点地址会填写为 `https://station.example/v1`，另一些会使用 `https://station.example/api`。MVP 客户端会避免把已经存在的 `/v1` 重复拼成 `/v1/v1/models`，也支持在站点配置中显式指定：

```json
{
  "provider": {
    "baseUrl": "https://station.example/api",
    "modelsPath": "models"
  }
}
```

`modelsPath` 只能是同一站点下的相对路径，不能填写另一个域名。这样可以在不改动桌面流程的情况下适配兼容的 New API Fork；登录、绑定码和权限接口仍必须根据目标站点实际版本单独确认。
