import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

function storage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
}

const localStorage = storage();
const sessionStorage = storage();
const navigation = [];
globalThis.localStorage = localStorage;
globalThis.sessionStorage = sessionStorage;
globalThis.window = Object.assign(new EventTarget(), {
  localStorage,
  sessionStorage,
  location: {
    origin: 'https://mio.example',
    href: 'https://mio.example/',
    assign: value => navigation.push(value),
  },
  history: {
    replaceState(_state, _title, value) { this.href = value; },
  },
});
globalThis.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
globalThis.CustomEvent = class extends Event {
  constructor(type, options = {}) { super(type); this.detail = options.detail; }
};
globalThis.crypto.randomUUID ||= () => '00000000-0000-4000-8000-000000000001';

let calls = [];
let replies = [];
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  const reply = replies.shift();
  if (!reply) throw new Error(`测试未配置请求响应：${options.method || 'GET'} ${url}`);
  return typeof reply === 'function' ? reply(url, options) : Response.json(reply);
};

function mock(repliesValue) {
  replies = [...repliesValue];
  calls = [];
  return calls;
}

const requestBody = call => call.options.body === undefined ? undefined : JSON.parse(call.options.body);

const jsonError = (status, code, message) => () => Response.json(
  { error: { code, message, requestId: 'batch02-request' } },
  { status, headers: { 'X-Request-Id': 'batch02-request' } },
);

const vite = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});

try {
  const auth = await vite.ssrLoadModule('/src/api/auth.js');
  const user = await vite.ssrLoadModule('/src/api/user.js');
  const request = await vite.ssrLoadModule('/src/api/request.js');
  const onelink = await vite.ssrLoadModule('/src/api/OnelinkAuth.js');
  const onelinkFlow = await vite.ssrLoadModule('/src/utils/OnelinkLoginFlow.js');

  test('手机号绑定、换绑和注销使用新 Cookie 契约字段', async () => {
    request.setAuthSession({ userId: 'user-a', sessionId: 'session-a' });
    let sent = mock([{ status: true }, { status: true }, { status: true }, { status: true }, { status: true }]);
    await auth.apiSendPhoneBindingCode('13800138000');
    await auth.apiConfirmPhoneBinding('13800138000', '123456');
    await auth.apiSendRebindPhoneCode('13900139000');
    await auth.apiRebindPhone('13900139000', '654321');
    await auth.apiSendAccountDeletionCode();
    assert.deepEqual(sent.map(call => [call.options.method ?? 'GET', call.url, requestBody(call)]), [
      ['POST', '/api/auth/phone-binding/send-otp', { phoneNumber: '13800138000' }],
      ['POST', '/api/auth/phone-binding/confirm', { phoneNumber: '13800138000', code: '123456' }],
      ['POST', '/api/auth/phone-rebind/send-otp', { phoneNumber: '13900139000' }],
      ['POST', '/api/auth/phone-rebind/confirm', { phoneNumber: '13900139000', code: '654321' }],
      ['POST', '/api/auth/account-deletion/send-otp', {}],
    ]);
    assert.ok(sent.every(call => call.options.credentials === 'include'));

    sent = mock([[], { status: true }, { status: true }, { status: true }]);
    await auth.apiListSessions();
    await auth.apiRevokeSession('session-other');
    await auth.apiRevokeOtherSessions();
    await auth.apiRevokeSessions();
    assert.deepEqual(sent.map(call => [call.options.method ?? 'GET', call.url, requestBody(call)]), [
      ['GET', '/api/auth/list-sessions', undefined],
      ['POST', '/api/auth/revoke-session', { token: 'session-other' }],
      ['POST', '/api/auth/revoke-other-sessions', {}],
      ['POST', '/api/auth/revoke-sessions', {}],
    ]);
  });

  test('微信入口只接收官方同源授权地址，并从 Cookie 会话读取登录结果', async () => {
    const authorizationUrl = 'https://open.weixin.qq.com/connect/qrconnect?appid=wx-test&redirect_uri=' +
      encodeURIComponent('https://mio.example/api/auth/callback/wechat') + '&state=state-a&scope=snsapi_login';
    let sent = mock([{ qrcode_id: 'qr-a', authorization_url: authorizationUrl, expire_seconds: 300 }]);
    const started = await auth.apiStartWechatQrSession();
    assert.equal(started.qrcode_id, 'qr-a');
    assert.deepEqual(sent.map(call => [call.options.method ?? 'GET', call.url, requestBody(call)]), [
      ['POST', '/api/auth/wechat/qr-session', {}],
    ]);

    sent = mock([{ status: true, action: 'create', userId: 'user-a' }, { userId: 'user-a', sessionId: 'session-a' }]);
    const identity = await auth.apiCreateWechatAccount('candidate-a');
    assert.deepEqual(identity, { userId: 'user-a', sessionId: 'session-a' });
    assert.deepEqual(sent.map(call => [call.url, requestBody(call)]), [
      ['/api/auth/wechat/pending/confirm', { action: 'create', candidateToken: 'candidate-a' }],
      ['/api/v1/me', undefined],
    ]);
  });

  test('微信绑定使用 link-social，绑定结果通过资料回读确认', async () => {
    request.setAuthSession({ userId: 'user-a', sessionId: 'session-a' });
    const authorizationUrl = 'https://open.weixin.qq.com/connect/qrconnect?appid=wx-test&redirect_uri=' +
      encodeURIComponent('https://mio.example/api/auth/callback/wechat') + '&state=state-b&scope=snsapi_login';
    const sent = mock([{ redirect: false, url: authorizationUrl }]);
    const url = await auth.apiStartWechatBinding({ callbackURL: '/auth/wechat/link-complete' });
    assert.equal(url, authorizationUrl);
    assert.deepEqual(JSON.parse(sent[0].options.body), {
      provider: 'wechat', callbackURL: '/auth/wechat/link-complete',
    });
  });

  test('万联登录保存非凭证流程并向服务端回传本站 returnPath', async () => {
    request.setAuthSession({ userId: 'user-a', sessionId: 'session-a' });
    const sent = mock([{ url: 'https://issuer.invalid/authorize?enc=opaque' }]);
    await onelink.startOnelinkLogin({ intent: 'login' });
    const flow = onelinkFlow.getActiveOnelinkFlow();
    assert.ok(flow?.id);
    assert.equal(sent[0].url, '/api/auth/onelink/start');
    assert.deepEqual(JSON.parse(sent[0].options.body), {
      intent: 'login', returnPath: onelinkFlow.onelinkReturnPath(flow.id),
    });
    assert.equal(localStorage.getItem('mio:onelink-flow').includes('enc='), false);
    assert.equal(navigation.at(-1), 'https://issuer.invalid/authorize?enc=opaque');
  });

  test('万联候选读取、验证码、当前账号绑定和取消使用显式字段，不把 access_token 写入页面', async () => {
    const flowId = '42f7eb90-c792-4b9b-bc23-1f73489fc115';
    onelinkFlow.rememberOnelinkFlow({ id: flowId, intent: 'login', expiresAt: Date.now() + 600000 });
    request.setAuthSession({ userId: 'user-a', sessionId: 'session-a' });

    let sent = mock([
      { status: 'candidate_ready', intent: 'login', candidateToken: 'candidate-a', onelinkSubMasked: 'su***01', expiresAt: '2099-12-31T00:00:00Z' },
      { status: 'candidate_ready', intent: 'login', candidateToken: 'candidate-a', onelinkSubMasked: 'su***01', expiresAt: '2099-12-31T00:00:00Z' },
      { status: true },
    ]);
    await onelink.apiGetOnelinkPending(flowId);
    await onelink.apiSendOnelinkExistingOtp(flowId, 'candidate-a', '13800138000');
    assert.deepEqual(sent.map(call => [call.url, requestBody(call)]), [
      ['/api/auth/onelink/pending', undefined],
      ['/api/auth/onelink/pending', undefined],
      ['/api/auth/onelink/existing/send-otp', { phoneNumber: '13800138000' }],
    ]);

    onelinkFlow.rememberOnelinkFlow({ id: flowId, intent: 'bind', expiresAt: Date.now() + 600000 });
    sent = mock([{ status: true, action: 'bind_current', userId: 'user-a' }]);
    await onelink.apiBindCurrentOnelinkAccount(flowId, 'candidate-c');
    assert.deepEqual(requestBody(sent[0]), {
      action: 'bind_current', candidateToken: 'candidate-c',
    });

    onelinkFlow.rememberOnelinkFlow({ id: flowId, intent: 'login', expiresAt: Date.now() + 600000 });
    sent = mock([{ ok: true }]);
    await onelink.apiCancelOnelink(flowId);
    assert.deepEqual(requestBody(sent[0]), {});
    assert.equal(onelinkFlow.getActiveOnelinkFlow(), null);
  });

  test('万联回跳只接收白名单结果并移除 access_token 等未知参数', async () => {
    const flowId = '30f15507-c71f-4b92-8c46-febc11f3cec9';
    onelinkFlow.rememberOnelinkFlow({ id: flowId, intent: 'login', expiresAt: Date.now() + 600000 });
    window.location.href = 'https://mio.example' +
      onelinkFlow.onelinkReturnPath(flowId) +
      '&onelink_result=choose_account&access_token=leak';
    assert.deepEqual(onelinkFlow.captureOnelinkCallback(window), { result: 'invalid_state' });

    onelinkFlow.rememberOnelinkFlow({ id: flowId, intent: 'login', expiresAt: Date.now() + 600000 });
    window.location.href = 'https://mio.example' +
      onelinkFlow.onelinkReturnPath(flowId) +
      '&onelink_result=choose_account';
    assert.deepEqual(onelinkFlow.captureOnelinkCallback(window), {
      flowId, intent: 'login', result: 'choose_account',
    });
  });

  test('资料 PATCH 与解绑只发送新契约字段', async () => {
    request.setAuthSession({ userId: 'user-a', sessionId: 'session-a' });
    let sent = mock([
      { userId: 'user-a', name: '新昵称', avatarAssetId: null, avatarUrl: null },
      { status: true },
      { userId: 'user-a', wechatBound: false, onelinkBound: false, name: '新昵称' },
    ]);
    await user.apiUpdateProfile({ name: '新昵称', avatarAssetId: null });
    await user.apiUnbindWechat();
    assert.deepEqual(sent.map(call => [call.options.method ?? 'GET', call.url, requestBody(call)]), [
      ['PATCH', '/api/v1/me/profile?view=display', { name: '新昵称', avatarAssetId: null }],
      ['DELETE', '/api/v1/me/wechat', undefined],
      ['GET', '/api/v1/me/profile?view=display', undefined],
    ]);
  });

  test('头像先私有直传和 complete，再写入 avatarAssetId', async t => {
    request.setAuthSession({ userId: 'user-a', sessionId: 'session-a' });
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
    const file = new File([png], 'avatar.png', { type: 'image/png' });
    globalThis.createImageBitmap = async () => ({ close() {} });
    t.after(() => { delete globalThis.createImageBitmap; });
    const sent = mock([
      {
        assetId: 'asset-a',
        uploadUrl: 'https://cos.invalid/upload',
        uploadHeaders: { 'x-cos-acl': 'private', 'x-cos-forbid-overwrite': 'true' },
      },
      new Response(null, { status: 200 }),
      { assetId: 'asset-a', status: 'ready' },
    ]);
    assert.equal(await user.apiPrepareAvatar(file), 'asset-a');
    assert.deepEqual(sent.map(call => [call.options.method, call.url]), [
      ['POST', '/api/v1/assets/uploads'],
      ['PUT', 'https://cos.invalid/upload'],
      ['POST', '/api/v1/assets/asset-a/complete'],
    ]);
    assert.equal(sent[0].options.headers.has('authorization'), false);
    assert.deepEqual({ ...sent[1].options.headers }, {
      'x-cos-acl': 'private', 'x-cos-forbid-overwrite': 'true',
    });
  });

  test('注销失败保留会话，成功才广播退出', async () => {
    request.setAuthSession({ userId: 'user-a', sessionId: 'session-a' });
    mock([jsonError(503, 'AUTH_UNAVAILABLE', '暂不可用')]);
    await assert.rejects(user.apiDeleteAccount('123456'), { status: 503, code: 'AUTH_UNAVAILABLE' });
    assert.equal(request.getAuthSessionUserId(), null);

    request.setAuthSession({ userId: 'user-b', sessionId: 'session-b' });
    let loggedOut = 0;
    window.addEventListener('auth:logout', () => { loggedOut += 1; }, { once: true });
    mock([{ status: true, finalizedAt: '2026-12-09T00:00:00Z' }]);
    await user.apiDeleteAccount('123456');
    assert.equal(request.hasAuthSession(), false);
    assert.equal(loggedOut, 1);
  });

  test('注销验证码未成功发送时不提交 DELETE', async () => {
    const profileSource = await import('node:fs/promises').then(fs => fs.readFile(
      new URL('../src/components/ProfileModal.jsx', import.meta.url), 'utf8',
    ));
    const start = profileSource.indexOf('  const handleConfirm = async () => {', profileSource.indexOf('function DeleteVerifyDialog'));
    const body = profileSource.slice(start, profileSource.indexOf('\n  return (', start));
    let submitted = 0;
    const handler = new Function(
      'sendingRef', 'maskedPhone', 'code', 'setCodeError', 'run', 'onConfirm',
      body + '\nreturn handleConfirm;',
    )(
      { current: false, sent: false }, '138****8000', '123456', () => {}, async fn => fn(),
      async () => { submitted += 1; },
    );
    await handler();
    assert.equal(submitted, 0);
  });
} finally {
  await vite.close();
}
