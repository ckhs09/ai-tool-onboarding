# ChatNest / New API 认证能力审计

日期：2026-12-30
目标站点：`https://api.chatnest.top/`

## 1. 已确认的页面能力

目标站点公开提供：

- 注册页面：`/sign-up`；
- 登录页面：`/sign-in`；
- 密钥页面：`/keys`（未登录会回到登录流程）；
- 连接教程：`/tutorial/connect/`；
- OpenAI 兼容模型接口：`/v1/models`。

注册页面要求用户名、密码、确认密码、电子邮件和验证码。登录页面要求用户名或电子邮件及密码。

## 2. 未确认 / 当前不可实现的能力

本次没有发现可供开源桌面助手直接使用的、已公开说明的以下接口：

- 浏览器登录后向桌面助手返回一次性授权码；
- OAuth / PKCE 桌面端授权；
- 绑定码交换用户级 API Key；
- 无需用户复制密钥即可读取当前用户密钥的正式接口。

因此，客户端不能安全地模拟登录、抓取密码、读取浏览器 Cookie 或猜测 New API 私有接口。

## 3. 当前产品决定

MVP 主流程直接复用 New API 的官方 CC Switch 导入：

```text
助手先安装 CC Switch 和目标工具
→ 打开 New API 令牌管理页
→ 用户在站点完成注册/登录并创建 Key
→ 用户点击 New API 自带的 CC Switch 导入按钮
→ CC Switch 弹出确认，用户确认
→ 助手只记录用户确认，不读取密码或 Key
```

同时保留手动 API Key 作为兼容备用流程：用户已有 Key 时，才允许粘贴到助手并生成导入链接。

这解决了原先“程序一上来就要求小白输入 API Key”的主要可用性问题，但没有伪造“自动获得密钥”。如果未来站点提供正式的 OAuth 或一次性绑定 API，再单独实现 `createBindingRequest` / `exchangeBindingCode`，不能通过猜接口上线。

## 4. 站点配置

站点管理员在 `config/site.local.json` 配置：

```json
{
  "onboarding": {
    "registerUrl": "https://api.chatnest.top/sign-up",
    "loginUrl": "https://api.chatnest.top/sign-in",
    "keysUrl": "https://api.chatnest.top/keys",
    "tutorialUrl": "https://api.chatnest.top/tutorial/connect/"
  }
}
```

客户端不保存用户登录密码，不读取浏览器会话，不把 API Key 写入站点配置或普通日志。

## 5. 仍需站点侧配合的升级项

若希望做到“注册/登录后完全自动配置”，站点需要提供正式的桌面端授权协议，至少包括：

1. 短期、单次绑定请求；
2. 明确的用户授权页面；
3. 只返回短期交换凭证，不在 URL 中暴露长期 Key；
4. 可撤销、可审计的客户端权限；
5. 官方文档和版本兼容承诺。
