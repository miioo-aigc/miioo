import {
  apiGetWechatPendingForQr, apiStartWechatQrSession, createWechatQrObserver,
} from '../../api/auth.js';
import { SHARED_COOKIE_SESSION_EVENT, WECHAT_COOKIE_RECHECK } from '../../api/request.js';
import { createSerialPolling } from '../../utils/serialPolling.js';

const RETURN_QR_KEY = 'mio:wechat-qr';
const QR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function readWechatReturnQrId(params, storage = sessionStorage) {
  const ids = params.getAll('qrcode_id');
  if (ids.length > 0) return ids.length === 1 && QR_ID.test(ids[0]) ? ids[0] : null;
  try {
    const qr = JSON.parse(storage.getItem(RETURN_QR_KEY));
    return qr && qr.expiresAt > Date.now() && QR_ID.test(qr.id) ? qr.id : null;
  } catch {
    return null;
  }
}

export function startWechatQrFlow({ onQr, onCandidate, onSuccess, onRecheckSession, onStatus }) {
  const controller = new AbortController();
  const { signal } = controller;
  let qrcodeId;
  let expiration;
  let observe;
  let phase = 'poll';
  let failures = 0;
  let recheckVersion = 0;
  let checkedVersion = 0;

  const callbackRecheck = event => {
    if (event.detail === WECHAT_COOKIE_RECHECK) recheckVersion++;
  };
  window.addEventListener(SHARED_COOKIE_SESSION_EVENT, callbackRecheck);

  const stop = () => {
    polling.stop();
    window.removeEventListener(SHARED_COOKIE_SESSION_EVENT, callbackRecheck);
    clearTimeout(expiration);
    controller.abort();
  };
  const finish = (message) => {
    stop();
    onStatus({ kind: 'refresh', message });
  };
  const polling = createSerialPolling({
    interval: 1000,
    task: async () => {
      if (phase === 'poll') {
        const version = recheckVersion;
        const result = await observe({ signal, verifySession: version !== checkedVersion });
        checkedVersion = version;
        if (result.status !== 'pending_confirm') return result;
        phase = result.status;
      }
      return { status: phase, candidate: await apiGetWechatPendingForQr(qrcodeId, { signal }) };
    },
    onResult: ({ status, identity, candidate }) => {
      failures = 0;
      switch (status) {
        case 'pending':
          onStatus({ kind: 'ready' });
          break;
        case 'confirmed':
          stop();
          onSuccess(identity);
          break;
        case 'pending_confirm':
          stop();
          onCandidate({ ...candidate, qrcodeId });
          break;
        case 'expired':
          finish('二维码已过期');
          break;
        case 'consumed':
          finish('本次授权结果已被读取，请重新获取二维码');
          onRecheckSession?.();
          break;
        case 'session_changed':
          finish('微信会话已变化，正在核对当前账号');
          onRecheckSession?.();
          break;
        default:
          finish('微信授权未完成，请重新扫码');
      }
    },
    onError: (error) => {
      if (signal.aborted) {
        stop();
        return;
      }
      if (phase === 'pending_confirm' && error.status === 401) {
        finish('本次二维码的微信授权已变化，请重新扫码');
        return;
      }
      if (error.status === 400 || error.status === 404 || error.code === 'WECHAT_QR_CANDIDATE_CHANGED') {
        finish(error.code === 'STATE_MISMATCH' ? '二维码会话已失效，请重新扫码' : error.message);
        return;
      }
      // Callback commits the QR before its response sets the browser's session cookie.
      if (error.status === 401) recheckVersion++;
      const message = error.status === 401 ? '正在等待微信登录会话，请稍候'
        : error.name === 'AbortError' ? '正在重新检查本次扫码' : error.message;
      if (++failures === 3) {
        polling.stop();
        onStatus({ kind: 'paused', message: error.status === 401 ? '微信登录会话尚未到达，可以继续检查本次扫码' : message });
      } else {
        onStatus({ kind: 'checking', message });
      }
    },
  });

  const retry = () => {
    if (signal.aborted || !qrcodeId || polling.isRunning()) return;
    failures = 0;
    recheckVersion++;
    onStatus({ kind: 'checking', message: '正在检查本次扫码结果' });
    polling.start();
  };

  void apiStartWechatQrSession({ signal }).then(result => {
    if (signal.aborted) return;
    qrcodeId = result.qrcode_id;
    try {
      sessionStorage.setItem(RETURN_QR_KEY, JSON.stringify({ id: qrcodeId, expiresAt: Date.now() + result.expire_seconds * 1000 }));
    } catch { /* The embedded flow can still verify the original QR in memory. */ }
    observe = createWechatQrObserver(qrcodeId);
    expiration = setTimeout(() => finish('二维码已过期'), result.expire_seconds * 1000);
    onQr(result.authorization_url);
    onStatus({ kind: 'ready' });
    polling.start();
  }).catch(error => {
    if (signal.aborted) return;
    if (error.name === 'AbortError') finish('登录会话已变化，请重新获取二维码');
    else if (error.code === 'WECHAT_CALLBACK_ORIGIN_MISMATCH') {
      stop();
      onStatus({ kind: 'unavailable', message: error.message });
    } else {
      finish(error.message);
    }
  });

  return { stop, retry };
}
