# OneLinkAI 官网「马上体验」一键登录长期方案

## 文档信息

- 版本：1.0
- 日期：2026-12-03
- 适用项目：OneLinkAI、miioo
- 方案类型：OneLinkAI 主动发起的服务端单点登录
- 交付对象：OneLinkAI 前后端、miioo 前后端

---

## 统一方案说明

本方案用于实现以下用户体验：

1. 用户已经登录 OneLinkAI；
2. 用户在 OneLinkAI 官网点击「马上体验」；
3. 浏览器跳转到 miioo；
4. miioo 自动完成身份确认和账号登录；
5. 用户直接进入 miioo 首页或指定落地页。

正常流程不再经过以下步骤：

- miioo 登录页；
- 再次点击「OneLinkAI 登录」；
- 重复授权；
- 手动绑定手机号；
- 手动选择创建新账号或关联旧账号。

本方案采用长期正式模式：

> OneLinkAI 只通过浏览器传递短时、一次性的授权码 `code`，miioo 后端再通过服务端接口向 OneLinkAI 后端兑换用户身份。

跳转地址中禁止传递以下内容：

- 明文手机号；
- 用户编号；
- 昵称和头像等用户资料；
- 服务端解密密钥；
- OneLinkAI 长期 Access Token；
- OneLinkAI 登录 Cookie；
- 未经服务端验证的完整用户数据。

一句话概括责任边界：

> 浏览器只负责携带一次性授权码，真正的用户身份只在双方后端之间交换。

---

# 第一部分：发给 OneLinkAI 前后端

## 一、需求目标

OneLinkAI 官网需要为 miioo 提供一条「马上体验」单点登录链路。

用户已登录 OneLinkAI 时，点击「马上体验」后应直接进入 miioo 并完成登录，不再重复登录、授权或绑定手机号。

该链路需要满足：

- 用户无额外操作即可进入 miioo；
- OneLinkAI 用户身份不得以明文形式放入 URL；
- 授权码只能使用一次；
- 授权码必须在短时间内过期；
- 授权码只能由 miioo 后端兑换；
- 授权码不能由 miioo 前端直接兑换；
- 相关密钥不得下发到任何前端。

## 二、整体链路

建议采用以下流程：

1. 用户在 OneLinkAI 官网点击「马上体验」；
2. OneLinkAI 前端确认用户已登录；
3. OneLinkAI 前端调用 OneLinkAI 后端的「创建 miioo 授权码」接口；
4. OneLinkAI 后端生成一次性、短时有效的 `code`；
5. OneLinkAI 前端跳转到 miioo 回调地址，并携带 `code` 和 `state`；
6. miioo 前端把 `code` 和 `state` 提交给 miioo 后端；
7. miioo 后端使用双方约定的服务端认证方式，向 OneLinkAI 后端兑换用户身份；
8. OneLinkAI 后端验证兑换请求，返回用户身份；
9. miioo 后端完成账号识别、绑定和登录；
10. 浏览器进入 miioo 首页或指定站内落地页。

示例跳转地址：

```text
https://miioo.example.com/onelink/sso/callback?code=一次性授权码&state=原始state
```

实际域名和路径由双方联调时确认。

## 三、OneLinkAI 前端实现要求

### 3.1 点击「马上体验」

OneLinkAI 前端在用户点击「马上体验」时：

1. 检查当前用户是否已经登录 OneLinkAI；
2. 如果未登录，按 OneLinkAI 自身登录规则处理；
3. 如果已登录，调用 OneLinkAI 后端的创建授权码接口；
4. 后端返回 `code` 后，跳转到 miioo 回调入口。

### 3.2 禁止字段

OneLinkAI 前端不得自行在跳转 URL 中拼接以下内容：

- 手机号；
- 用户 ID；
- 昵称；
- 头像；
- Access Token；
- Refresh Token；
- 客户端密钥；
- 加密密钥；
- 完整用户资料。

### 3.3 失败处理

创建授权码失败时，应留在 OneLinkAI 当前页面并提示用户重试，不能携带不完整或伪造参数跳转到 miioo。

## 四、OneLinkAI 后端实现要求

建议提供两个独立能力。

### 4.1 创建 miioo 单点登录授权码

该接口面向 OneLinkAI 已登录用户。

建议接口：

```http
POST /oauth/sso/authorize
Content-Type: application/json

{
  "client_id": "miioo",
  "redirect_uri": "https://miioo.example.com/onelink/sso/callback",
  "state": "由miioo或双方约定生成"
}
```

建议返回：

```json
{
  "code": "高强度随机一次性授权码",
  "expires_in": 120
}
```

创建授权码时需要记录：

- `code`：高强度随机、不可预测的一次性授权码；
- `client_id`：固定为双方约定的 miioo 客户端标识；
- `redirect_uri`：必须与预先登记值完全匹配；
- `sub`：OneLinkAI 稳定且不可复用的用户唯一标识；
- `state`：本次登录事务标识；
- 授权范围，例如 `profile`、`phone`；
- 签发时间；
- 过期时间，建议 1～3 分钟；
- 是否已经使用；
- 可选的 PKCE `code_challenge`；
- 必要时记录发起来源或其他风控信息。

### 4.2 授权码兑换用户身份

该接口只供 miioo 后端调用，不提供给浏览器直接调用。

建议接口：

```http
POST /oauth/sso/token
Content-Type: application/json
Authorization: Bearer <OneLinkAI服务端客户端凭证>

{
  "grant_type": "authorization_code",
  "code": "一次性授权码",
  "client_id": "miioo",
  "redirect_uri": "https://miioo.example.com/onelink/sso/callback",
  "code_verifier": "如启用PKCE则提交"
}
```

建议返回：

```json
{
  "sub": "OneLinkAI稳定用户ID",
  "phone": "标准化手机号",
  "phone_verified": true,
  "nickname": "用户昵称",
  "avatar": "头像地址",
  "scopes": ["profile", "phone"],
  "issued_at": 1796200000
}
```

字段要求：

- `sub` 必须长期稳定，不能使用手机号代替；
- 手机号应尽可能使用统一格式，例如 E.164；
- 必须明确返回 `phone_verified`；
- 手机号未经可靠验证时，必须返回 `phone_verified: false`；
- 昵称和头像属于可选资料，不能作为账号唯一身份；
- 不得返回用户密码、长期登录 Cookie、无关隐私或其他平台的 Token；
- 不申请的字段不应返回，避免扩大数据暴露范围。

## 五、授权码安全要求

授权码必须满足：

- 只能使用一次；
- 超时立即失效；
- 只能由指定 `client_id` 兑换；
- 只能配合登记的 `redirect_uri` 使用；
- 兑换成功后立即作废；
- 并发兑换只能有一次成功；
- 不得在日志中记录完整授权码；
- 不能使用用户 ID、手机号、时间戳等可预测值作为授权码；
- 授权码本身不能承载用户身份信息。

建议授权码长度至少为 128 位随机熵，并使用密码学安全随机数生成。

## 六、服务端认证建议

miioo 后端调用兑换接口时，OneLinkAI 后端必须验证客户端身份。

可采用的方案包括：

- 双方预先配置的服务端客户端凭证；
- 非对称密钥签名；
- mTLS；
- 双方安全评审后认可的等效机制。

无论采用哪种方式：

- 私钥或客户端密钥只能保存在服务端；
- 不得写入前端代码；
- 不得通过 URL 传递；
- 需要支持密钥轮换；
- 需要区分测试环境和正式环境；
- 需要提供密钥泄露后的吊销机制。

## 七、双方需要提前确认

请 OneLinkAI 提供并与 miioo 对齐：

- 测试环境接口域名；
- 正式环境接口域名；
- `client_id`；
- 精确的 `redirect_uri` 白名单；
- 创建授权码接口文档；
- 服务端兑换接口文档；
- 服务端认证方式；
- 服务端密钥配置和轮换方式；
- `sub` 字段定义及稳定性保证；
- 手机号标准化规则；
- `phone_verified` 语义；
- 昵称和头像字段定义；
- 授权码有效期；
- 标准错误码；
- 接口限流和审计要求；
- 测试账号；
- 联调步骤和问题反馈方式。

## 八、建议错误码

至少区分以下错误：

- 授权码不存在；
- 授权码已过期；
- 授权码已使用；
- `client_id` 不匹配；
- `redirect_uri` 不匹配；
- 当前用户登录态失效；
- 用户未完成所需授权；
- 手机号未验证；
- 服务端客户端认证失败；
- 请求频率超限；
- 系统内部异常。

## 九、OneLinkAI 侧验收标准

- 已登录用户点击「马上体验」后只跳转一次；
- URL 中只包含约定的 `code`、`state` 等公开参数；
- URL 中不存在手机号、用户资料、服务端密钥和长期 Token；
- 授权码不可预测且只能成功兑换一次；
- 授权码过期后兑换失败；
- 重复兑换失败；
- 错误 `client_id` 或 `redirect_uri` 兑换失败；
- miioo 后端可以使用测试环境凭证完成兑换；
- OneLinkAI 前端无法获得服务端客户端密钥；
- 测试环境和正式环境相互隔离。

---

# 第二部分：发给 miioo 前后端

## 一、需求目标

miioo 需要承接 OneLinkAI 官网「马上体验」发起的一键登录。

用户已经登录 OneLinkAI 后，从 OneLinkAI 官网进入 miioo。miioo 使用 OneLinkAI 提供的一次性授权码完成以下工作：

1. 服务端身份兑换；
2. 第三方身份识别；
3. 手机号与旧账号归并；
4. 签发 miioo 登录凭证；
5. 直接进入 miioo 首页或指定落地页。

这是一条 **OneLinkAI 主动发起的外部单点登录链路**，与当前“用户在 miioo 登录页点击 OneLinkAI 登录”的链路不同。

当前 `/api/auth/onelink/start` 和 `/api/auth/onelink/complete` 可以继续保留，但新链路需要单独设计入口和后端接口，不能让前端自行解密或按手机号判断账号归属。

## 二、miioo 前端实现要求

### 2.1 新增专用回调入口

建议新增：

```text
/onelink/sso/callback
```

完整示例：

```text
https://miioo.example.com/onelink/sso/callback?code=xxx&state=xxx
```

该入口需要与现有 `/onelink/callback` 区分，避免两套登录协议混用。

### 2.2 前端职责

miioo 前端只负责：

1. 校验 URL 中只包含预期参数；
2. 读取一次性的 `code` 和 `state`；
3. 校验 `state` 与浏览器中保存的登录事务一致；
4. 立即清理地址栏中的敏感查询参数，避免授权码残留在浏览器历史中；
5. 把 `code` 和 `state` 提交给 miioo 后端；
6. 根据后端结果完成站内权限状态初始化；
7. 成功后进入首页或后端确认过的站内落地地址；
8. 失败时展示明确错误，并提供“重新进入”或“返回首页”。

建议调用：

```http
POST /api/auth/onelink/sso/complete
Content-Type: application/json

{
  "code": "一次性授权码",
  "state": "登录事务state"
}
```

### 2.3 前端禁止事项

miioo 前端不得：

- 在浏览器中保存 OneLinkAI 服务端密钥；
- 直接调用需要客户端密钥的 OneLinkAI 兑换接口；
- 根据 URL 中的手机号查找或关联账号；
- 信任 URL 中传入的用户编号、手机号、昵称或头像；
- 把 OneLinkAI 返回的资料直接写入本地账号状态；
- 在没有后端认证成功的情况下保存登录 Token；
- 把外部跳转地址不经校验地用于登录后的重定向。

## 三、miioo 后端实现要求

### 3.1 新增单点登录完成接口

建议新增：

```text
POST /api/auth/onelink/sso/complete
```

核心流程：

1. 校验 miioo 自己生成或登记的 `state`；
2. 校验请求中的 `code`、`state` 和登录事务；
3. 使用服务端保存的 OneLinkAI 客户端凭证，将 `code` 兑换为用户身份；
4. 校验 OneLinkAI 兑换响应来源和字段完整性；
5. 以 OneLinkAI 的稳定用户标识 `sub` 查询第三方身份绑定关系；
6. 根据账号归并规则识别或创建 miioo 用户；
7. 在数据库事务中写入第三方身份绑定；
8. 签发 miioo 自己的 Access Token 和 Refresh Token，或设置安全登录 Cookie；
9. 返回认证结果；
10. 记录脱敏后的审计信息和追踪编号。

### 3.2 服务端兑换

miioo 后端向 OneLinkAI 后端兑换身份时：

- 只允许使用 HTTPS；
- 客户端凭证只保存在 miioo 服务端；
- 设置合理的连接超时和读取超时；
- 对一次性兑换请求不得无限重试；
- 对 OneLinkAI 返回内容执行严格校验；
- 不得信任响应中的未约定字段；
- 不得将完整授权码或客户端密钥写入日志。

建议保存但脱敏记录以下信息：

- OneLinkAI `sub`；
- miioo 用户编号；
- 绑定或登录结果；
- 使用的授权范围；
- 请求时间；
- OneLinkAI 请求追踪编号；
- 必要的错误码。

不得记录：

- 完整授权码；
- OneLinkAI 客户端密钥；
- OneLinkAI 长期 Token；
- miioo 完整 Token；
- 非必要的完整手机号。

## 四、账号识别与合并规则

建议按以下优先级执行。

### 4.1 已绑定 OneLinkAI 身份

如果 `OneLinkAI sub` 已经绑定 miioo 账号：

- 直接登录已绑定账号；
- 不重复创建第三方身份；
- 不因为本次手机号不同而覆盖原绑定；
- 如果当前 `sub` 绑定账号 A，但手机号指向账号 B，返回身份冲突。

### 4.2 未绑定但手机号唯一命中旧账号

如果 OneLinkAI 身份尚未绑定，同时 OneLinkAI 返回已验证手机号，并且该手机号在 miioo 唯一命中一个旧账号：

- 自动绑定 OneLinkAI 身份与旧账号；
- 直接签发 miioo 登录凭证；
- 正常情况不再要求用户选择“创建新账号”或“关联已有账号”；
- 不建议再次发送短信验证码。

该规则只有在以下条件同时满足时才可执行：

- 手机号由 OneLinkAI 明确标记为已验证；
- 手机号已经标准化；
- 在 miioo 唯一命中一个账号；
- 不违反现有账号安全和风控规则。

### 4.3 手机号未命中

如果 OneLinkAI 返回已验证手机号，但 miioo 没有对应账号：

- 按产品规则创建新账号；
- 绑定 OneLinkAI 身份；
- 写入手机号及绑定状态；
- 签发 miioo 登录凭证；
- 直接进入 miioo。

### 4.4 手机号缺失或未验证

如果 OneLinkAI 未返回手机号，或 `phone_verified` 不是 `true`：

- 不得按手机号自动关联旧账号；
- 按产品规则进入补充手机号流程，或返回无法自动登录的明确状态；
- 不得凭昵称、头像或其他非唯一资料匹配账号。

### 4.5 手机号重复

如果标准化手机号在 miioo 命中多个账号：

- 不得自动合并；
- 不得任意选择一个账号登录；
- 返回明确的账号冲突状态；
- 进入人工处理或现有的安全账号处理流程；
- 记录审计事件。

### 4.6 身份冲突

以下情况均视为身份冲突：

- OneLinkAI `sub` 已绑定账号 A，但手机号指向账号 B；
- 同一 OneLinkAI 身份尝试绑定多个 miioo 账号；
- 同一手机号与多个 OneLinkAI 身份发生不安全竞争；
- 兑换响应中的身份信息与已保存的第三方绑定不一致。

身份冲突时不得覆盖现有绑定，不得自动删除账号，不得自行迁移项目或资产。

## 五、数据库与并发要求

建议建立独立的第三方身份绑定表，至少记录：

- `provider`；
- `provider_subject`，即 OneLinkAI `sub`；
- miioo 用户编号；
- 绑定时间；
- 最后登录时间；
- 绑定来源；
- 必要的审计信息。

建议设置唯一约束：

- `provider + provider_subject` 唯一；
- 根据现有账号规则决定标准化手机号是否唯一；
- 第三方身份与 miioo 用户的绑定关系应避免重复记录。

并发要求：

- 同一个 `sub` 的并发登录不能重复创建账号；
- 同一个手机号的并发自动关联不能产生多个绑定；
- 绑定和建号必须在数据库事务中完成；
- 授权码兑换接口本身应保证一次性使用；
- 业务处理需要具备幂等保护。

## 六、登录结果建议

正常成功时建议返回：

```json
{
  "status": "authenticated",
  "access_token": "miioo访问令牌",
  "refresh_token": "miioo刷新令牌",
  "phone_bound": true,
  "redirect_to": "/"
}
```

如果项目采用 HttpOnly Cookie：

- 可以不把 Token 放入 JSON；
- 由后端设置安全登录 Cookie；
- 返回认证状态和站内落地地址；
- Cookie 应使用 `HttpOnly`、`Secure` 和合适的 `SameSite` 配置。

`redirect_to` 只能接受 miioo 站内白名单路径，禁止直接跳转到外部 URL。

## 七、建议错误码

建议至少区分：

- `ONELINK_SSO_CODE_INVALID`：授权码无效；
- `ONELINK_SSO_CODE_EXPIRED`：授权码已过期；
- `ONELINK_SSO_CODE_USED`：授权码已使用；
- `ONELINK_SSO_STATE_MISSING`：缺少登录事务状态；
- `ONELINK_SSO_STATE_MISMATCH`：登录事务状态不匹配；
- `ONELINK_SSO_EXCHANGE_FAILED`：服务端兑换失败；
- `ONELINK_SSO_PHONE_UNVERIFIED`：手机号未验证；
- `ONELINK_SSO_PHONE_REQUIRED`：需要补充手机号；
- `ONELINK_SSO_ACCOUNT_CONFLICT`：手机号命中多个账号；
- `ONELINK_SSO_IDENTITY_CONFLICT`：第三方身份绑定冲突；
- `ONELINK_SSO_RATE_LIMITED`：请求过于频繁；
- `ONELINK_SSO_TEMPORARILY_UNAVAILABLE`：服务暂时不可用。

错误响应应包含：

- 机器可读错误码；
- 面向用户的提示；
- 可选的追踪编号。

不得向前端暴露服务端密钥、内部堆栈或敏感账号信息。

## 八、miioo 安全要求

- OneLinkAI 客户端凭证只配置在 miioo 后端；
- OneLinkAI 兑换接口只允许 HTTPS；
- `state` 必须短时有效并绑定本次登录事务；
- 建议同时启用 PKCE；
- 一次性兑换请求禁止无限重试；
- 授权码在服务端日志中必须脱敏；
- 登录 Token 不得通过 URL 传递；
- 站内重定向必须使用白名单；
- 自动账号归并必须基于可信已验证手机号和唯一命中条件；
- 绑定、建号和登录签发必须有事务及并发保护；
- 对异常和冲突登录设置监控与告警；
- 不因昵称、头像或相似资料自动合并账号。

## 九、miioo 测试范围

需要覆盖以下场景：

1. OneLinkAI `sub` 已绑定 miioo 账号时直接登录；
2. 已验证手机号唯一命中旧账号时自动绑定并登录；
3. 已验证手机号未命中时创建新账号；
4. 手机号缺失时进入补充手机号流程；
5. 手机号未验证时不自动合并；
6. 手机号命中多个 miioo 账号时返回冲突；
7. `sub` 与手机号指向不同账号时返回身份冲突；
8. 授权码无效；
9. 授权码过期；
10. 授权码重复使用；
11. `state` 缺失；
12. `state` 不匹配；
13. OneLinkAI 兑换接口超时；
14. OneLinkAI 返回字段缺失；
15. OneLinkAI 返回手机号格式异常；
16. 两次并发回调不会重复创建账号；
17. 两次并发回调不会重复绑定身份；
18. 登录成功后前端正确清理 URL；
19. 登录成功后进入站内白名单页面；
20. 原有 miioo 主动发起的 OneLinkAI 登录链路不受影响。

## 十、miioo 侧验收标准

- 已绑定用户从 OneLinkAI 官网进入后直接登录；
- 同手机号唯一命中旧账号时无需再次选择账号；
- 新用户按产品规则自动创建账号；
- 无法安全归并时不会错误关联账号；
- 页面不显示明文手机号、授权码或 Token；
- 授权码使用后立即失效；
- 并发请求不产生重复账号和重复绑定；
- 原有登录、账号关联、手机号补全和 Token 保存流程不被破坏；
- 测试环境和正式环境配置隔离。

---

## 双方联调前必须确认的协议清单

双方在开始开发前，应先共同确认：

- 测试环境和正式环境域名；
- `client_id`；
- miioo 回调地址白名单；
- 创建授权码接口；
- 兑换用户身份接口；
- 服务端认证和密钥轮换方案；
- 授权码长度、生成规则和有效期；
- `state` 的生成、保存和校验方式；
- 是否启用 PKCE；
- `sub` 的定义和稳定性；
- 手机号格式与标准化规则；
- `phone_verified` 的定义；
- 昵称和头像字段是否提供；
- 授权范围定义；
- 标准错误码；
- 接口超时和重试规则；
- 日志脱敏要求；
- 账号唯一绑定与手机号归并规则；
- 测试账号；
- 联调时间；
- 上线切换和回滚方案。

## 最终交付原则

1. 浏览器只携带一次性授权码，不携带用户身份；
2. 用户资料只在双方服务端之间交换；
3. miioo 前端不自行解密，不自行按手机号匹配账号；
4. miioo 后端以 OneLinkAI `sub` 和可信已验证手机号执行账号识别；
5. 只有手机号唯一命中一个旧账号时才自动关联；
6. 所有绑定、建号和登录签发操作具备事务、唯一约束和幂等保护；
7. 双方先确认接口协议和安全规则，再开始正式开发与联调。
