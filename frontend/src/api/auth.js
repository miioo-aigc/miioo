import {
  assertAuthSessionGeneration, changeCookieSession, clearAuthSession, getAuthSessionGeneration,
  getAuthSessionUserId, notifyWechatCookieRecheck, observeCookieSession, refreshAccessToken, requestJson,
} from './request.js';
export { clearTokens } from './request.js';

function postAuth(action, body, { signal, cookieChange, anonymous } = {}, authLibraryResponse = false) {
  return requestJson(`/api/auth/${action}`, {
    method: 'POST', body, signal, authLibraryResponse, cookieChange, anonymous,
  });
}

function readSession(signal, cookieRead) {
  return requestJson('/api/auth/get-session', { signal, authLibraryResponse: true, cookieRead });
}

export function apiGetSession({ signal } = {}) {
  return readSession(signal, true);
}

export async function apiGetSessionIdentity({ signal } = {}) {
  const session = await apiGetSession({ signal });
  if (session === null) return null;
  return requestJson('/api/v1/me', { signal });
}

export function apiSendPhoneBindingCode(phoneNumber, options) {
  return postAuth('phone-binding/send-otp', { phoneNumber }, options);
}

export function apiConfirmPhoneBinding(phoneNumber, code, options) {
  return postAuth('phone-binding/confirm', { phoneNumber, code }, options);
}

export function apiSendRebindPhoneCode(phoneNumber, options) {
  return postAuth('phone-rebind/send-otp', { phoneNumber }, options);
}

export function apiRebindPhone(phoneNumber, code, options) {
  return postAuth('phone-rebind/confirm', { phoneNumber, code }, options);
}

export function apiSendAccountDeletionCode(options) {
  return postAuth('account-deletion/send-otp', {}, options);
}

export function apiListSessions({ signal } = {}) {
  return requestJson('/api/auth/list-sessions', {
    signal, authLibraryResponse: true, cookieRead: true,
  });
}

export function apiRevokeSession(token, { signal } = {}) {
  return postAuth('revoke-session', { token }, { signal }, true);
}

export function apiRevokeOtherSessions(options) {
  return postAuth('revoke-other-sessions', {}, options, true);
}

export function apiRevokeSessions(options) {
  return postAuth('revoke-sessions', {}, options, true);
}

export function apiSendCode(phone, { signal } = {}) {
  return requestJson('/api/auth/phone-number/send-otp', {
    method: 'POST', body: { phoneNumber: phone }, signal, anonymous: true, authLibraryResponse: true,
  });
}

export async function apiVerifyCodeLogin({ phone, code }, { isCurrent = () => true } = {}) {
  if (!isCurrent()) throw new DOMException('登录流程已失效', 'AbortError');
  return changeCookieSession(async (signal, cookieChange) => {
    if (!isCurrent()) throw new DOMException('登录流程已失效', 'AbortError');
    const result = await requestJson('/api/auth/phone-number/verify', {
      method: 'POST', body: { phoneNumber: phone, code }, signal, cookieChange, authLibraryResponse: true,
    });
    if (result?.status !== true) throw new Error('服务端未确认登录，请重新核对会话');
    // Cookie 写入可能已发生；关闭弹窗后也要使旧身份失效，下一次只复核会话。
    clearAuthSession();
    return result;
  });
}

export async function apiLogout() {
  return changeCookieSession(async (signal, cookieChange) => {
    const result = await requestJson('/api/auth/sign-out', {
      method: 'POST', body: {}, signal, cookieChange, authLibraryResponse: true,
    });
    if (result?.success !== true) throw new Error('退出结果尚未确认，请刷新核对后重试');
    clearAuthSession({ notify: true });
    return result;
  });
}

let restorePromise;
let restoreGeneration;
export function apiRestoreSession() {
  const generationAtStart = getAuthSessionGeneration();
  if (restorePromise && restoreGeneration === generationAtStart) return restorePromise;
  restoreGeneration = generationAtStart;
  const pending = Promise.resolve().then(async () => {
    if (generationAtStart !== getAuthSessionGeneration()) throw new DOMException('登录状态已变化', 'AbortError');
    if (!(await refreshAccessToken())) return null;
    restoreGeneration = getAuthSessionGeneration();
    const generation = getAuthSessionGeneration();
    const profile = await requestJson('/api/v1/me/profile?view=display');
    if (generation !== getAuthSessionGeneration()) {
      throw new DOMException('登录状态已变化', 'AbortError');
    }
    if (!profile || profile.userId !== getAuthSessionUserId()) throw new Error('账号资料与会话身份不一致，请刷新重试');
    return { ...profile, id: profile.userId, nickname: profile.name, avatar_url: profile.avatarUrl || '',
      phone: profile.maskedPhoneNumber, phone_bound: Boolean(profile.maskedPhoneNumber), display_id: profile.displayId, wechat_bound: profile.wechatBound,
      onelink_bound: profile.onelinkBound };
  }).finally(() => { if (restorePromise === pending) restorePromise = null; });
  restorePromise = pending;
  return restorePromise;
}

export const apiGetCurrentUser = apiRestoreSession;
export const sendVerificationCode = apiSendCode;
export function loginWithPhone(phone, code, options) { return apiVerifyCodeLogin({ phone, code }, options); }

// 现有页面不提供密码登录；旧导出保留明确边界，不推测手机号密码映射。
export async function apiLogin() { throw new Error('请使用手机号验证码登录'); }
export async function apiRegister() { throw new Error('请使用手机号验证码注册或登录'); }

const WECHAT_QR_CREATE_LOCK = 'mio:wechat-qr-create';
let qrCreateQueue = Promise.resolve();

function assertWechatAuthorizationUrl(authorizationUrl, origin) {
  let url;
  let callback;
  try {
    url = new URL(authorizationUrl);
    callback = new URL(url.searchParams.get('redirect_uri'));
  } catch {
    throw new Error('微信授权地址无效，请重新获取二维码');
  }
  if (url.origin !== 'https://open.weixin.qq.com' || url.pathname !== '/connect/qrconnect') {
    throw new Error('微信授权地址无效，请重新获取二维码');
  }
  if (callback.origin !== origin || callback.pathname !== '/api/auth/callback/wechat') {
    throw Object.assign(new Error('微信回调与当前页面不同源。请使用已映射到本地服务的测试域打开页面。'), {
      code: 'WECHAT_CALLBACK_ORIGIN_MISMATCH',
    });
  }
}

function startWechatAuthorization(send, signal) {
  const generation = getAuthSessionGeneration();
  const create = async () => {
    signal?.throwIfAborted();
    assertAuthSessionGeneration(generation);
    // Once sent, wait for the browser to process Set-Cookie before another authorization.
    // Aborting the view must not let a late response replace the next OAuth state cookie.
    const result = await send();
    signal?.throwIfAborted();
    assertAuthSessionGeneration(generation);
    return result;
  };
  const locks = globalThis.navigator?.locks;
  if (locks) return locks.request(WECHAT_QR_CREATE_LOCK, { mode: 'exclusive', signal }, create);
  const pending = qrCreateQueue.then(create, create);
  qrCreateQueue = pending;
  return pending;
}

export async function apiStartWechatQrSession({ signal, origin = window.location.origin } = {}) {
  const result = await startWechatAuthorization(() => requestJson('/api/auth/wechat/qr-session', {
    method: 'POST', body: {}, sessionScoped: false, authLibraryResponse: true,
  }), signal);
  assertWechatAuthorizationUrl(result.authorization_url, origin);
  return result;
}

export async function apiStartWechatBinding({ callbackURL, signal, origin = window.location.origin } = {}) {
  const result = await startWechatAuthorization(() => postAuth('link-social', { provider: 'wechat', callbackURL }, {}, true), signal);
  if (result?.redirect !== false) throw new Error('微信授权响应无效，请重新获取二维码');
  assertWechatAuthorizationUrl(result.url, origin);
  return result.url;
}

export function apiPollWechatQrSession(qrcodeId, { signal } = {}) {
  return requestJson(`/api/auth/wechat/qr-session/${encodeURIComponent(qrcodeId)}/poll`, {
    signal, authLibraryResponse: true,
  });
}

export async function apiGetWechatPendingForQr(qrcodeId, { signal } = {}) {
  const candidate = await requestJson('/api/auth/wechat/pending', { signal, authLibraryResponse: true });
  // The pending cookie is shared across tabs. The QR poll matches that cookie
  // against this exact QR, even if another callback completed after the first poll.
  const { status } = await apiPollWechatQrSession(qrcodeId, { signal });
  if (status !== 'pending_confirm') {
    throw Object.assign(new Error('本次二维码的微信授权已变化，请重新扫码'), {
      code: 'WECHAT_QR_CANDIDATE_CHANGED',
    });
  }
  return candidate;
}

export function apiSendWechatPendingOtp(phoneNumber, { signal } = {}) {
  return postAuth('wechat/pending/send-otp', { phoneNumber }, { signal, anonymous: true }, true);
}

export function createWechatQrObserver(qrcodeId) {
  let confirmedSessionId;
  return async ({ signal, verifySession = false } = {}) => {
    if (confirmedSessionId === undefined && !verifySession) {
      const poll = await apiPollWechatQrSession(qrcodeId, { signal });
      if (poll.status !== 'confirmed') return poll;
      // A callback can finish before its iframe announces the new cookie.
      // A receipt without an earlier snapshot can only trigger a fresh session read.
      notifyWechatCookieRecheck();
      return { status: 'session_changed' };
    }

    return observeCookieSession(async () => {
      if (confirmedSessionId === undefined) {
        const session = await readSession(signal, false);
        const poll = await apiPollWechatQrSession(qrcodeId, { signal });
        if (poll.status !== 'confirmed') return poll;
        // The poll is consumed once. Keep its earlier session ID for read-only
        // retries, and never assign a later cookie to this QR result.
        confirmedSessionId = session?.session.id ?? null;
      }
      const identity = await requestJson('/api/v1/me', { signal });
      notifyWechatCookieRecheck();
      return identity.sessionId === confirmedSessionId
        ? { status: 'confirmed', identity }
        : { status: 'session_changed' };
    }, signal);
  };
}

function confirmWechatPending(body, { signal } = {}) {
  return changeCookieSession(async (scopedSignal, cookieChange) => {
    const result = await postAuth('wechat/pending/confirm', body, { signal: scopedSignal, cookieChange }, true);
    const identity = await requestJson('/api/v1/me', { signal: scopedSignal, cookieChange });
    if (identity.userId !== result.userId) throw new Error('微信登录会话已变化，请重新登录');
    return identity;
  }, signal);
}

export function apiCreateWechatAccount(candidateToken, options) {
  return confirmWechatPending({ action: 'create', candidateToken }, options);
}

export function apiLinkWechatAccount({ candidateToken, phoneNumber, code }, options) {
  return confirmWechatPending({ action: 'link_existing', candidateToken, phoneNumber, code }, options);
}

export function apiLinkWechatRecentAccount(candidateToken, options) {
  return confirmWechatPending({ action: 'link_existing', candidateToken }, options);
}
