import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule } from 'node:vm';

function storage() {
  const values = new Map();
  return { get length() { return values.size; }, key: i => [...values.keys()][i] ?? null,
    getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,String(v)), removeItem: k => values.delete(k) };
}
globalThis.localStorage = storage();
globalThis.sessionStorage = storage();
globalThis.crypto ||= { randomUUID };
globalThis.window = new EventTarget();
globalThis.CustomEvent ||= class extends Event { constructor(type, init = {}) { super(type); this.detail = init.detail; } };
let handlers = [];
let calls = [];
globalThis.fetch = (url, options) => {
  const call = { url, options }; calls.push(call);
  const handler = handlers.shift();
  if (!handler) throw new Error('测试没有配置这次请求的响应');
  return typeof handler === 'function' ? handler(call) : Response.json(handler);
};
const context = createContext({ localStorage, sessionStorage, window, crypto, CustomEvent,
  Event, Headers, Response, URL, DOMException, AbortController, AbortSignal, console,
  fetch: (...args) => globalThis.fetch(...args) });
const modules = new Map();
async function load(url) {
  if (modules.has(url)) return modules.get(url);
  const module = new SourceTextModule(await readFile(new URL(url), 'utf8'), { context, identifier: url,
    initializeImportMeta(meta) { meta.env = { VITE_API_BASE_URL: '' }; } });
  modules.set(url, module);
  await module.link((specifier, parent) => load(new URL(specifier, parent.identifier).href));
  return module;
}
const authModule = await load(new URL('../src/api/auth.js', import.meta.url).href);
await authModule.evaluate();
const auth = authModule.namespace;
const errorApi = modules.get(new URL('../src/api/error.js', import.meta.url).href).namespace;
const request = modules.get(new URL('../src/api/request.js', import.meta.url).href).namespace;
const cache = modules.get(new URL('../src/utils/cache.js', import.meta.url).href).namespace;
function mockFetch(next) { handlers = [...next]; calls = []; return calls; }

const errorResponse = (status, code, message) => () => Response.json({ error: { code, message, requestId: 'request-1' } }, { status });

test('所有请求移除 Bearer 并携带 Cookie；匿名 OTP 的 401 不清理当前 Cookie 会话', async () => {
  request.setAuthSession({ userId: 'user-a', sessionId: 'session-a' });
  const calls = mockFetch([errorResponse(401, 'SMS_UNAVAILABLE', '短信暂不可用')]);
  await assert.rejects(auth.apiSendCode('13800138000'), { status: 401 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/auth/phone-number/send-otp');
  assert.equal(calls[0].options.credentials, 'include');
  assert.equal(calls[0].options.headers.has('authorization'), false);
  assert.equal(request.hasAuthSession(), true);
});

test('手机号验证只发送契约字段，成功回执后不读取或保存令牌', async () => {
  const calls = mockFetch([{ status: true }]);
  const result = await auth.apiVerifyCodeLogin({ phone: '13800138000', code: '123456' });
  assert.equal(result.status, true);
  assert.equal(calls[0].url, '/api/auth/phone-number/verify');
  assert.deepEqual(JSON.parse(calls[0].options.body), { phoneNumber: '13800138000', code: '123456' });
  assert.equal(calls[0].options.headers.has('authorization'), false);
  assert.equal(localStorage.getItem('token'), null);
  assert.equal(localStorage.getItem('refresh_token'), null);
  assert.equal(request.getAuthSessionUserId(), null);
});

test('退出被明确拒绝时保留会话，未知结果不重发并要求复核', async () => {
  request.setAuthSession({ userId: 'user-a', sessionId: 'session-a' });
  const calls = mockFetch([errorResponse(400, 'INVALID_INPUT', '退出被拒绝')]);
  await assert.rejects(auth.apiLogout(), { status: 400 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/auth/sign-out');
  assert.equal(request.getAuthSessionUserId(), 'user-a');
  const uncertain = mockFetch([errorResponse(503, 'AUTH_UNAVAILABLE', '暂不可用')]);
  await assert.rejects(auth.apiLogout(), { status: 503 });
  assert.equal(uncertain.length, 1);
  assert.equal(request.getAuthSessionUserId(), null);
});

test('会话 get-session 为 null 时不读取身份；有效会话按 Cookie→me→profile 恢复', async () => {
  let calls = mockFetch([() => Response.json(null)]);
  assert.equal(await auth.apiRestoreSession(), null);
  assert.deepEqual(calls.map(call => call.url), ['/api/auth/get-session']);

  calls = mockFetch([
    { session: { id: 'session-a' }, user: { id: 'ignored' } },
    { userId: 'user-a', sessionId: 'session-a' },
    { userId: 'user-a', displayId: 'miioo_TEST', name: '测试', avatarAssetId: null, avatarUrl: null, maskedPhoneNumber: null },
  ]);
  const profile = await auth.apiRestoreSession();
  assert.deepEqual(calls.map(call => call.url), ['/api/auth/get-session', '/api/v1/me', '/api/v1/me/profile?view=display']);
  assert.equal(profile.id, 'user-a');
  assert.equal(profile.nickname, '测试');
  assert.equal(request.getAuthSessionUserId(), 'user-a');
  assert.ok(calls.every(call => call.options.credentials === 'include' && !call.options.headers.has('authorization')));
});

test('过期身份 401 清理会话和缓存；资料接口错误保留可诊断信息', async () => {
  request.setAuthSession({ userId: 'user-a', sessionId: 'session-a' });
  cache.setCache('private', 'value', { medium: 'memory' });
  let calls = mockFetch([{ session: { id: 'session-a' } }, errorResponse(401, 'UNAUTHORIZED', '会话已失效')]);
  assert.equal(await auth.apiRestoreSession(), null);
  assert.equal(request.getAuthSessionUserId(), null);
  assert.equal(cache.peekCache('private', 'memory'), undefined);

  calls = mockFetch([{ session: { id: 'session-a' } }, { userId: 'user-a', sessionId: 'session-a' }, errorResponse(503, 'AUTH_UNAVAILABLE', '稍后重试')]);
  await assert.rejects(auth.apiRestoreSession(), error => error.status === 503 && error.code === 'AUTH_UNAVAILABLE' && error.message === '稍后重试');
  assert.equal(request.getAuthSessionUserId(), 'user-a');
});

test('Mio 错误和认证库平铺错误都保留状态码与机器码', async () => {
  const mio = await errorApi.readCookieResponseError(new Response(JSON.stringify({ error: { code: 'ORIGIN_DENIED', message: '来源未放行', requestId: 'rid' } }), { status: 403, headers: { 'X-Request-Id': 'rid' } }));
  assert.equal(mio.status, 403); assert.equal(mio.code, 'ORIGIN_DENIED'); assert.equal(mio.message, '来源未放行');
  const library = await errorApi.readCookieResponseError(new Response(JSON.stringify({ code: 'INVALID_OTP', message: '验证码错误' }), { status: 400 }), { authLibraryResponse: true });
  assert.equal(library.status, 400); assert.equal(library.code, 'INVALID_OTP'); assert.equal(library.message, '验证码错误');
});

test('上一账号迟到的成功与 401 都不能污染新会话', async () => {
  for (const status of [200, 401]) {
    request.setAuthSession({ userId: 'a', sessionId: 'sa' });
    let finish;
    mockFetch([() => new Promise(resolve => { finish = resolve; })]);
    const reading = request.requestJson('/api/v1/me/profile');
    request.setAuthSession({ userId: 'b', sessionId: 'sb' });
    finish(Response.json({ userId: 'a' }, { status }));
    await assert.rejects(reading, { name: 'AbortError' });
    assert.equal(request.getAuthSessionUserId(), 'b');
  }
});

test('跨标签 Cookie 通知立即隔离旧请求，复核身份前禁止业务写入', async () => {
  request.setAuthSession({ userId: 'a', sessionId: 'sa' });
  const generation = request.getAuthSessionGeneration();
  const signal = request.getAuthRequestSignal();
  localStorage.setItem('mio:cookie-session-stamp', 'another-tab');
  window.dispatchEvent(new Event('focus'));
  assert.equal(signal.aborted, true);
  assert.ok(request.getAuthSessionGeneration() > generation);
  assert.equal(request.getAuthSessionUserId(), null);
  const writes = mockFetch([]);
  await assert.rejects(request.requestJson('/api/v1/example', { method: 'POST', body: {} }), { name: 'AbortError' });
  assert.equal(writes.length, 0);
  request.setAuthSession({ userId: 'b', sessionId: 'sb' });
});

test('同一身份恢复不清理缓存，恢复并发合并，退出只发一次且清理会话', async () => {
  request.setAuthSession({ userId: 'b', sessionId: 'sb' });
  cache.setCache('same-user', 'keep', { medium: 'memory' });
  const reads = mockFetch([{ session: {} }, { userId: 'b', sessionId: 'sb' }, { userId: 'b', name: '用户乙' }]);
  const first = auth.apiRestoreSession();
  assert.equal(auth.apiRestoreSession(), first);
  await first;
  assert.equal(reads.length, 3);
  assert.equal(cache.peekCache('same-user', 'memory'), 'keep');
  const logout = mockFetch([{ success: true }]);
  await auth.apiLogout();
  assert.equal(logout.length, 1);
  assert.equal(logout[0].options.body, '{}');
  assert.equal(request.hasAuthSession(), false);
  assert.equal(cache.peekCache('same-user', 'memory'), undefined);
});
