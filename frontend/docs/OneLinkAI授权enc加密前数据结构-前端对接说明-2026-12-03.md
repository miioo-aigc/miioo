# OneLinkAI 授权 `enc` 加密前数据结构说明

## 一、文档目的

本文用于说明 miioo 跳转到 OneLinkAI 授权页时，URL 参数 `enc` 在加密前的数据结构、字段含义和拼接方式，供 OneLinkAI 前后端联调参考。

当前方向是：

```text
miioo 发起登录 -> OneLinkAI 授权确认 -> 回到 miioo
```

本文只说明当前 miioo 跳转到 OneLinkAI `/authorize` 时的 `enc` 参数协议。

如果后续还要实现：

```text
OneLinkAI 官网点击「马上体验」-> 携带加密用户身份跳转 miioo
```

那是另一个反方向的单点登录协议，还需要单独约定 `aud`、`iss`、`jti`、有效期、防重放和账号归并规则，不能直接套用本文的 `enc` 数据格式。

---

## 二、加密前的完整 `data`

miioo 当前先取得后端 `/api/auth/onelink/start` 返回的 `payload`，再补充公共登录字段，形成加密前的 `authorizationPayload`：

```javascript
const authorizationPayload = {
  ...payload,
  clientType: 'web',
  clientName: 'miioo',
  name: 'miioo',
  authScopes: {
    profile: true,
    phone: true,
    realName: false,
  },
  ...(directLogin ? { loginMode: 'direct' } : {}),
};
```

实际参与加密的是：

```javascript
JSON.stringify(authorizationPayload)
```

`directLogin` 当前由环境变量控制：

```text
VITE_ONELINK_LOGIN_MODE=direct
```

开启时：

```javascript
loginMode: 'direct'
```

关闭时，`authorizationPayload` 中不包含 `loginMode` 字段，不能传 `null`、空字符串或 `false`。

---

## 三、`payload` 的来源

`payload` 由 miioo 后端 `/api/auth/onelink/start` 返回，不是由 OneLinkAI 前端生成。

示例响应结构：

```json
{
  "authorizeUrl": "https://scenic.wanlian.cloud/authorize",
  "payload": {
    "url": "https://miioo.example.com/",
    "callback": "https://miioo.example.com/api/auth/callback/onelink?state=server-state",
    "timestamp": 123456,
    "state": "server-state"
  }
}
```

说明：

- `authorizeUrl` 是 OneLinkAI 授权地址；
- `payload` 中的字段由 miioo 后端生成或保留；
- 前端需要保留 `payload` 的全部原始字段；
- 前端不得覆盖、删除或改写后端返回的 `state`、`timestamp`、`callback`、`url` 等字段；
- 示例中的域名、时间和 `state` 仅用于展示结构，不是固定测试值。

---

## 四、字段说明

### 4.1 后端原始字段

| 字段 | 类型 | 是否必需 | 说明 |
| --- | --- | --- | --- |
| `url` | string | 是 | 后端返回的原始业务字段，前端原样保留 |
| `callback` | string | 是 | OneLinkAI 授权完成后的 miioo 回调地址 |
| `timestamp` | number | 是 | 后端返回的时间字段，前端原样保留 |
| `state` | string | 是 | 本次授权事务状态，必须与 `callback` 查询参数中的 `state` 一致 |

当前 `callback` 必须满足以下条件：

1. 协议必须是 `https:`；
2. 路径必须是 `/api/auth/callback/onelink`；
3. URL 中必须有一个且只有一个 `state` 查询参数；
4. `callback` 中的 `state` 必须与 `payload.state` 完全一致；
5. 不允许包含用户名、密码或 URL hash。

示例：

```text
https://miioo.example.com/api/auth/callback/onelink?state=server-state
```

### 4.2 miioo 补充的公共登录字段

| 字段 | 类型 | 示例 | 说明 |
| --- | --- | --- | --- |
| `clientType` | string | `"web"` | 当前客户端类型 |
| `clientName` | string | `"miioo"` | 当前客户端名称 |
| `name` | string | `"miioo"` | OneLinkAI 识别使用的应用名称 |
| `authScopes` | object | 见下文 | 本次申请的授权范围 |
| `loginMode` | string | `"direct"` | 仅在开启新版公共登录时加入 |

`authScopes` 固定为：

```json
{
  "profile": true,
  "phone": true,
  "realName": false
}
```

含义：

- `profile: true`：申请昵称和头像；
- `phone: true`：申请手机号；
- `realName: false`：不申请真实姓名。

---

## 五、加密前的完整数据示例

开启 `directLogin` 时，解密 `enc` 后应得到类似以下 JSON：

```json
{
  "url": "https://miioo.example.com/",
  "callback": "https://miioo.example.com/api/auth/callback/onelink?state=server-state",
  "timestamp": 123456,
  "state": "server-state",
  "clientType": "web",
  "clientName": "miioo",
  "name": "miioo",
  "authScopes": {
    "profile": true,
    "phone": true,
    "realName": false
  },
  "loginMode": "direct"
}
```

关闭 `directLogin` 时：

```json
{
  "url": "https://miioo.example.com/",
  "callback": "https://miioo.example.com/api/auth/callback/onelink?state=server-state",
  "timestamp": 123456,
  "state": "server-state",
  "clientType": "web",
  "clientName": "miioo",
  "name": "miioo",
  "authScopes": {
    "profile": true,
    "phone": true,
    "realName": false
  }
}
```

此时不得包含 `loginMode` 字段。

---

## 六、加密规则

当前使用 AES-GCM。

### 6.1 基础参数

| 项目 | 当前约定 |
| --- | --- |
| 明文 | `JSON.stringify(authorizationPayload)` 后的 UTF-8 内容 |
| 密钥 | 恰好 32 字节的原始 UTF-8 字符串 |
| 密钥处理 | 不截取、不补位 |
| 加密算法 | AES-GCM |
| IV | 每次加密随机生成 12 字节 |
| 认证标签 | 128 位，即 16 字节 |
| 输出格式 | `Base64(iv):Base64(authTag):Base64(ciphertext)` |
| URL 参数名 | `enc` |

注意：

- `iv` 必须每次重新随机生成，不能复用；
- 输出顺序是 `iv`、`authTag`、`ciphertext`；
- 不能把认证标签拼进密文后再输出；
- 三个字段使用标准 Base64，再由 URL 查询参数机制完成 URL 编码；
- 加解密密钥不能出现在 URL、日志或接口响应中；
- 测试密钥和正式密钥应隔离；
- 当前兼容实现使用前端环境变量提供密钥，其安全边界见下一节；
- 如果双方采用不同的密钥管理方式，必须先完成安全评审，再决定由哪一侧加密、哪一侧解密。

### 6.2 当前密钥配置方式及安全边界

miioo 2.5 当前通过前端环境变量注入密钥：

```text
VITE_DECRYPTION_KEY=<32字节密钥>
```

需要注意：

1. Vite 会把以 `VITE_` 开头的环境变量编译进前端构建产物；
2. 因此该密钥虽然不会直接显示在 URL 中，但具备获取 miioo 前端脚本能力的人能够从构建产物中找到它；
3. 这属于当前接口约定所要求的浏览器侧兼容实现，不等于密钥真正不可见；
4. 该密钥不能同时用于保护其他高敏感业务数据；
5. 测试环境和正式环境应使用不同密钥，已共用的应立即规划轮换；
6. 当前机制不能替代服务端之间的客户端认证、签名和防重放机制。

如果后续 OneLinkAI 要把真实用户身份传输给 miioo，长期方案不建议继续使用浏览器内置共享密钥。更安全的方案是：

- OneLinkAI 后端使用 miioo 公钥加密，miioo 后端使用私钥解密；
- 或在服务端完成 JWE/JWT 签名，浏览器只携带不透明票据；
- 或使用一次性授权码，由 miioo 后端调用 OneLinkAI 后端兑换身份。

本文仍完整说明当前 `enc` 协议，供现有 `/authorize` 链路对齐；测试密钥和正式密钥不得写入本文档。

---

## 七、当前加密参考实现

以下是 miioo 当前使用的实现，供对齐协议使用：

```javascript
function toBase64(bytes) {
  return btoa(
    Array.from(bytes, byte => String.fromCharCode(byte)).join(''),
  );
}

export async function encryptOnelinkPayload(
  data,
  keyString,
  webCrypto = globalThis.crypto,
) {
  if (typeof keyString !== 'string' || !keyString.trim()) {
    throw new Error('账号授权参数尚未配置，请先使用其他登录方式');
  }

  const keyBytes = new TextEncoder().encode(keyString);

  if (keyBytes.length !== 32) {
    throw new Error('账号授权参数配置有误，请联系管理员');
  }

  if (!webCrypto?.subtle) {
    throw new Error('当前环境不支持安全授权，请使用安全连接访问');
  }

  const key = await webCrypto.subtle.importKey(
    'raw',
    keyBytes,
    'AES-GCM',
    false,
    ['encrypt'],
  );

  const iv = webCrypto.getRandomValues(new Uint8Array(12));

  const encrypted = new Uint8Array(
    await webCrypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv,
        tagLength: 128,
      },
      key,
      new TextEncoder().encode(JSON.stringify(data)),
    ),
  );

  return [
    iv,
    encrypted.slice(-16),
    encrypted.slice(0, -16),
  ].map(toBase64).join(':');
}
```

`Web Crypto` 的 `AES-GCM` 加密结果默认把 16 字节认证标签附在密文末尾。

因此当前拆分方式是：

- `encrypted.slice(-16)`：认证标签；
- `encrypted.slice(0, -16)`：实际密文。

---

## 八、拼接授权链接

生成 `enc` 后，将它放入 OneLinkAI 授权地址：

```javascript
const enc = await encryptOnelinkPayload(
  authorizationPayload,
  keyString,
);

target.searchParams.set('enc', enc);
```

最终地址形式：

```text
https://scenic.wanlian.cloud/authorize?enc=<URL编码后的加密串>
```

注意：

- `target` 和 `authorizeUrl` 的协议必须是 `https:`；
- 授权地址的 origin 必须与允许的 OneLinkAI origin 一致；
- 授权地址不能包含用户名、密码或 hash；
- `enc` 由 `URLSearchParams` 自动做 URL 编码；
- 不要手工对冒号进行二次替换；
- 不要把 `enc` 再进行 Base64 编码。

---

## 九、完整前端参考流程

```javascript
const data = await startOnelinkRequest();

const authorizationPayload = {
  ...data.payload,
  clientType: 'web',
  clientName: 'miioo',
  name: 'miioo',
  authScopes: {
    profile: true,
    phone: true,
    realName: false,
  },
  ...(directLogin ? { loginMode: 'direct' } : {}),
};

const enc = await encryptOnelinkPayload(
  authorizationPayload,
  keyString,
);

const target = new URL(data.authorizeUrl);
target.searchParams.set('enc', enc);

window.location.assign(target.href);
```

这里的 `startOnelinkRequest()` 仅代表 miioo 后端发起接口，实际调用为：

```http
POST /api/auth/onelink/start
Content-Type: application/json

{
  "intent": "login"
}
```

---

## 十、联调验收点

OneLinkAI 解密 `enc` 后应确认：

1. 能解析为合法 JSON；
2. `clientType` 等于 `"web"`；
3. `clientName` 等于 `"miioo"`；
4. `name` 等于 `"miioo"`；
5. `authScopes.profile` 等于 `true`；
6. `authScopes.phone` 等于 `true`；
7. `authScopes.realName` 等于 `false`；
8. 直登模式下 `loginMode` 等于 `"direct"`；
9. 关闭直登模式时不存在 `loginMode`；
10. 后端原始字段 `url`、`callback`、`timestamp`、`state` 均被保留；
11. `state` 与 `callback` 中的 `state` 一致；
12. `AES-GCM` 认证标签校验失败时拒绝请求；
13. 相同明文重复加密时，由于随机 IV 不同，`enc` 也不会相同。

---

## 十一、需要 OneLinkAI 确认的事项

请 OneLinkAI 前后端确认：

- `/authorize?enc=...` 当前期望的解密实现是否与本文一致；
- AES-GCM 的 IV 长度是否为 12 字节；
- 认证标签长度是否为 16 字节；
- 是否能按 `iv:authTag:ciphertext` 顺序拆分；
- 是否按标准 Base64 解码；
- 解密后是否按 UTF-8 和 JSON 解析；
- 测试密钥是否已通过安全渠道配置到双方测试环境；
- 密钥是否做到不进入前端代码和浏览器日志；
- 生产密钥由谁保管、如何轮换以及如何吊销。

本文不包含实际加密密钥。测试密钥和正式密钥必须通过双方认可的安全渠道单独交付。
