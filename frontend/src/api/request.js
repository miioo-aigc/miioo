import { readCookieResponseError as readMioResponseError } from './error.js';
import { clearAllCache } from '../utils/cache.js';
import { normalizeImageForm } from '../utils/ImageFileFormat.js';

export const SHARED_COOKIE_SESSION_EVENT = 'auth:shared-cookie-changed';
export const WECHAT_COOKIE_RECHECK = 'wechat-callback';
const COOKIE_STAMP_KEY = 'mio:cookie-session-stamp';
const COOKIE_LOCK = 'mio:cookie-session-transactions';
let authGeneration = 0;
let authSession = null;
let authRequests = new AbortController();
let cookieStamp = null;
let changingCookie = false;
let needsSessionRead = false;

function readCookieStamp() {
  try {
    return localStorage.getItem(COOKIE_STAMP_KEY);
  } catch {
    return cookieStamp;
  }
}

function writeCookieStamp(reason) {
  const version = crypto.randomUUID();
  cookieStamp = reason === WECHAT_COOKIE_RECHECK ? `${reason}:${version}` : version;
  try {
    localStorage.setItem(COOKIE_STAMP_KEY, cookieStamp);
  } catch {
    // Browser storage can be disabled; the current window still tracks its session.
  }
}

export function notifyWechatCookieRecheck() {
  writeCookieStamp(WECHAT_COOKIE_RECHECK);
}

export function notifyCookieRecheck() { writeCookieStamp(); }

function refreshCookieIdentity(reason) {
  needsSessionRead = true;
  publishAuthSession(null);
  window.dispatchEvent(new CustomEvent(SHARED_COOKIE_SESSION_EVENT, { detail: reason }));
}

function synchronizeCookieSession() {
  const next = readCookieStamp();
  if (next === cookieStamp) return false;
  cookieStamp = next;
  refreshCookieIdentity(next?.startsWith(`${WECHAT_COOKIE_RECHECK}:`) ? WECHAT_COOKIE_RECHECK : undefined);
  return true;
}

cookieStamp = readCookieStamp();
if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === COOKIE_STAMP_KEY) synchronizeCookieSession();
  });
  window.addEventListener('focus', synchronizeCookieSession);
}

// Remove the retired browser credentials on upgrade.
try {
  for (let index = localStorage.length - 1; index >= 0; index--) {
    const key = localStorage.key(index);
    if (/^(?:refresh_)?token$/.test(key)) localStorage.removeItem(key);
  }
} catch {
  // The session works even when browser storage is unavailable.
}

export function getAuthSessionGeneration() {
  return authGeneration;
}

export function getAuthSessionUserId() {
  return authSession?.userId ?? null;
}

export function hasAuthSession() {
  return authSession !== null;
}

// Unmigrated pages still import this name for a truthiness check.
export const getToken = hasAuthSession;

export function assertAuthSessionGeneration(generation) {
  synchronizeCookieSession();
  if (generation !== authGeneration) {
    throw new DOMException('登录状态已变化，请重新操作', 'AbortError');
  }
}

function renewAuthRequests() {
  authRequests.abort();
  authRequests = new AbortController();
}

export function getAuthRequestSignal(signal) {
  return signal ? AbortSignal.any([signal, authRequests.signal]) : authRequests.signal;
}

function withCookieLock(mode, signal, operation) {
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request(COOKIE_LOCK, { mode, signal }, operation) : operation();
}

export function observeCookieSession(operation, signal) {
  const generation = authGeneration;
  return withCookieLock('shared', signal, async () => {
    assertAuthSessionGeneration(generation);
    const result = await operation();
    assertAuthSessionGeneration(generation);
    return result;
  });
}

export function changeCookieSession(operation, signal) {
  const generation = authGeneration;
  return withCookieLock('exclusive', signal, async () => {
    assertAuthSessionGeneration(generation);
    if (changingCookie) throw new Error('登录会话正在变化，请稍后重试');
    changingCookie = true;
    renewAuthRequests();
    let dispatched = false;
    let publish = true;
    try {
      return await operation(signal, () => { dispatched = true; });
    } catch (error) {
      // A request can commit before its body arrives. Recheck the cookie without replaying the write.
      const outcomeUnknown = dispatched && (error.status === undefined || error.status >= 500);
      publish = outcomeUnknown || (dispatched && error.status === 401);
      throw error;
    } finally {
      changingCookie = false;
      if (publish) writeCookieStamp();
      if (publish && generation === authGeneration) refreshCookieIdentity();
    }
  });
}

function publishAuthSession(identity) {
  renewAuthRequests();
  authSession = identity;
  authGeneration++;
  clearAllCache();
  window.dispatchEvent(new CustomEvent('auth:session-changed'));
}

export function setAuthSession(identity) {
  needsSessionRead = false;
  if (authSession?.userId === identity.userId && authSession?.sessionId === identity.sessionId) return;
  publishAuthSession(identity);
}

export function clearAuthSession({ notify = false, error } = {}) {
  const hadSession = hasAuthSession();
  if (hadSession || error) publishAuthSession(null);
  if (notify && error && hadSession && !changingCookie) writeCookieStamp();
  if (notify && hadSession) window.dispatchEvent(new CustomEvent('auth:logout', { detail: error }));
}

async function request(url, options, { reportWrite, authLibraryResponse, sessionScoped = true, cookieChange, anonymous = false } = {}) {
  const generation = authGeneration;
  const isWrite = !['GET', 'HEAD', 'OPTIONS'].includes((options.method ?? 'GET').toUpperCase());
  if (sessionScoped) {
    assertAuthSessionGeneration(generation);
    if (!cookieChange && (changingCookie || (isWrite && needsSessionRead && !anonymous))) {
      throw new DOMException('登录会话正在变化', 'AbortError');
    }
  }
  const signal = sessionScoped ? getAuthRequestSignal(options.signal) : options.signal;
  signal?.throwIfAborted();
  const headers = new Headers(options.headers);
  const pathForEdit = new URL(url, 'http://localhost').pathname;
  const editorMatch = isWrite && pathForEdit.match(/^\/api\/v1\/canvases\/([^/]+)(?:$|\/(?:nodes|executions)\/|\/(?:executions|purge)$)/);
  const editor = editorMatch && canvasEditors.get(editorMatch[1]);
  if (editor?.writable && !editor.writable()) {
    editor.lost();
    throw new Error('画布编辑权限尚未恢复，请稍后重试');
  }
  if (editor) headers.set('X-Canvas-Editor', editor.token);
  headers.delete('Authorization');
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response;
  try {
    if (isWrite) cookieChange?.();
    response = await fetch(url, { ...options, headers, signal, credentials: 'include' });
  } catch (cause) {
    if (sessionScoped) assertAuthSessionGeneration(generation);
    if (cause.name === 'AbortError' || signal?.aborted) throw cause;
    throw Object.assign(new Error(cause.message, { cause }), { isNetworkError: true });
  }

  signal?.throwIfAborted();
  if (sessionScoped) assertAuthSessionGeneration(generation);
  const sessionEndpoint = /^\/api\/(?:v1\/|auth\/)/.test(new URL(url, 'http://localhost').pathname);
  if (response.status === 401 && sessionEndpoint && sessionScoped && !anonymous && authSession !== null) {
    const error = await readMioResponseError(response, { authLibraryResponse });
    signal?.throwIfAborted();
    if (sessionScoped) assertAuthSessionGeneration(generation);
    if (generation === authGeneration) clearAuthSession({ notify: true, error });
    throw error;
  }

  if (editor && response.status === 409) {
    const payload = await response.clone().json().catch(() => null);
    if (payload?.error?.code === 'CANVAS_EDIT_LOST') editor.lost();
  }
  if (response.ok && reportWrite && isWrite && !pathForEdit.endsWith('/edit-lease') && !url.includes('/storage-usage/reminders/ack')) {
    window.dispatchEvent(new CustomEvent('storage:write-success'));
  }
  return response;
}

// Existing uploads and streaming callers retain access to the raw response.
export function authFetch(url, options = {}) {
  const generation = authGeneration;
  const send = async () => {
    assertAuthSessionGeneration(generation);
    if (options.body instanceof FormData) {
      options = { ...options, body: await normalizeImageForm(options.body) };
      assertAuthSessionGeneration(generation);
    }
    return request(url, options, { reportWrite: true });
  };
  return !['GET', 'HEAD', 'OPTIONS'].includes((options.method || 'GET').toUpperCase())
    ? withCookieLock('shared', getAuthRequestSignal(options.signal), send) : send();
}

export const authFetchForm = authFetch;

export const getVerifiedUserId = getAuthSessionUserId;
export function getCurrentAuthSignal(signal) { return getAuthRequestSignal(signal); }

export function authFetchStream(url, options = {}) {
  return authFetch(url, options);
}

export async function requestJson(url, { body, authLibraryResponse, sessionScoped = true, cookieChange, cookieRead, anonymous, ...options } = {}) {
  const generation = authGeneration;
  if (sessionScoped) options.signal = getAuthRequestSignal(options.signal);
  if (body !== undefined) {
    options.headers = new Headers(options.headers);
    options.headers.set('Content-Type', 'application/json');
    options.body = JSON.stringify(body);
  }
  const send = () => {
    if (sessionScoped) assertAuthSessionGeneration(generation);
    return request(url, options, { authLibraryResponse, sessionScoped, cookieChange, anonymous });
  };
  // Hold the browser's shared lock through a scoped write so another tab cannot replace its cookie during dispatch.
  const guarded = sessionScoped && !cookieChange && (cookieRead || (options.method !== undefined && options.method !== 'GET'));
  const response = await (guarded ? withCookieLock('shared', options.signal, send) : send());
  if (!response.ok) {
    const error = await readMioResponseError(response, { authLibraryResponse });
    options.signal?.throwIfAborted();
    if (sessionScoped) assertAuthSessionGeneration(generation);
    throw error;
  }
  const result = response.status === 204 ? undefined : await response.json();
  options.signal?.throwIfAborted();
  if (sessionScoped) assertAuthSessionGeneration(generation);
  return result;
}

// 兼容旧页面的状态判断，不暴露或生成 Bearer 凭证。
export const clearTokens = clearAuthSession;
export function getRefreshToken() { return null; }
export function setTokens() { throw new Error('此登录方式尚未接入新会话，请使用手机号验证码登录'); }
export function authHeaders() { return { 'Content-Type': 'application/json' }; }
export async function refreshAccessToken() {
  const identity = await observeCookieSession(async () => {
    const session = await requestJson('/api/auth/get-session', { authLibraryResponse: true, sessionScoped: false });
    if (session === null) return null;
    let value;
    try { value = await requestJson('/api/v1/me', { sessionScoped: false }); }
    catch (error) { if (error.status === 401) return null; throw error; }
    if (!value?.userId || !value?.sessionId) throw new Error('登录身份响应不完整');
    return value;
  });
  if (identity === null) { clearAuthSession({ notify: true }); return false; }
  setAuthSession(identity);
  return true;
}
import { canvasEditors } from './canvasEditors.js';
