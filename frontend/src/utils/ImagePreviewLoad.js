const IMAGE_READY = 'miioo-image-preview-ready';
const previewEvents = new WeakMap();

// 同一窗口共享事件入口；只向使用该主图或回退图的会话分发成功通知。
function subscribePreview(network, session) {
  let hub = previewEvents.get(network);
  if (!hub) {
    const sessions = new Set();
    const automatic = new Set();
    const byUrl = new Map();
    const offline = () => sessions.forEach(item => item.offline());
    const online = () => sessions.forEach(item => item.online());
    const focused = () => automatic.forEach(item => item.focused());
    const visible = () => automatic.forEach(item => item.visible());
    const ready = event => byUrl.get(event.imageUrl)?.forEach(item => item.wake(event.imageUrl));
    hub = { sessions, automatic, byUrl, offline, online, focused, visible, ready };
    previewEvents.set(network, hub);
    network.addEventListener('offline', offline);
    network.addEventListener('online', online);
  }
  hub.sessions.add(session);
  if (session.automaticRecovery) {
    if (!hub.automatic.size) {
      network.addEventListener('focus', hub.focused);
      network.addEventListener(IMAGE_READY, hub.ready);
      network.document?.addEventListener('visibilitychange', hub.visible);
    }
    hub.automatic.add(session);
    for (const url of session.urls) {
      if (!hub.byUrl.has(url)) hub.byUrl.set(url, new Set());
      hub.byUrl.get(url).add(session);
    }
  }
  return () => {
    if (!hub.sessions.delete(session)) return;
    if (hub.automatic.delete(session)) {
      for (const url of session.urls) {
        const listeners = hub.byUrl.get(url);
        listeners.delete(session);
        if (!listeners.size) hub.byUrl.delete(url);
      }
      if (!hub.automatic.size) {
        network.removeEventListener('focus', hub.focused);
        network.removeEventListener(IMAGE_READY, hub.ready);
        network.document?.removeEventListener('visibilitychange', hub.visible);
      }
    }
    if (!hub.sessions.size) {
      network.removeEventListener('offline', hub.offline);
      network.removeEventListener('online', hub.online);
      previewEvents.delete(network);
    }
  };
}

/** 页面内成功通知，不缓存资源地址或跨账号持久化。 */
export function reportImagePreviewReady(url, network = window) {
  const event = new Event(IMAGE_READY);
  event.imageUrl = url;
  network.dispatchEvent(event);
}

/** 有界等待和代次隔离；全自动恢复由调用方显式开启。 */
export function createImagePreviewLoad({ src, fallbackSrc, resolveSrc, onChange, timeoutMs = 30000, network = window, automaticRecovery = false, continuousRecovery = false, retryDelays = [800, 2400], recoveryCooldownMs = 30000 }) {
  let stopped = false;
  let attempt = 0;
  let current;
  let timer;
  let recoveryTimer;
  let blobUrl;
  let status = 'loading';
  let source = src;
  let wasOffline = network.navigator?.onLine === false;
  let recoveryPending = false;
  let autoUsed = false;
  let retries = 0;
  let lastWake = -Infinity;
  let queued = false;
  const document = network.document;
  function schedule(delay) {
    if (queued || stopped) return;
    queued = true;
    recoveryTimer = setTimeout(() => {
      queued = false;
      if (network.navigator?.onLine !== false) start();
    }, delay + Math.random() * 400);
  }
  function wake(url) {
    if (stopped || status !== 'error' || network.navigator?.onLine === false || Date.now() - lastWake < recoveryCooldownMs) return;
    lastWake = Date.now();
    retries = 0;
    source = url || src;
    clearTimeout(recoveryTimer);
    queued = false;
    schedule(150);
  }
  function release() {
    clearTimeout(timer);
    current?.abort();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = undefined;
  }
  function recover() {
    if (automaticRecovery) {
      if (network.navigator?.onLine === false || retryDelays.length === 0) return;
      if (continuousRecovery || retries < retryDelays.length) {
        const delayIndex = Math.min(retries, retryDelays.length - 1);
        retries++;
        schedule(retryDelays[delayIndex]);
      }
      return;
    }
    if (stopped || autoUsed || !recoveryPending || status !== 'error' || network.navigator?.onLine === false) return;
    autoUsed = true;
    recoveryPending = false;
    recoveryTimer = setTimeout(() => start(), 150 + Math.random() * 850);
  }
  function start() {
    if (stopped) return;
    clearTimeout(recoveryTimer);
    release();
    queued = false;
    const id = ++attempt;
    const controller = new AbortController();
    current = controller;
    status = 'loading';
    let resolved = '';
    const active = () => !stopped && id === attempt && !controller.signal.aborted;
    const publish = (resolvedSrc = '', message = '') => onChange({
      attempt: id, status, resolvedSrc, message,
      onLoad: () => finish('loaded'), onError: () => finish('error'),
    });
    function finish(next, message = '图片加载失败') {
      if (!active() || status !== 'loading') return;
      clearTimeout(timer);
      status = next;
      if (next === 'error') {
        controller.abort();
        if (fallbackSrc && source !== fallbackSrc) { source = fallbackSrc; start(); return; }
        publish('', message);
        recover();
      } else {
        publish(resolved);
        if (automaticRecovery) reportImagePreviewReady(source, network);
      }
    }
    publish();
    // timeoutMs 为空时把判错权交给图片请求自身；适用于允许弱网长时间加载的场景。
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timer = setTimeout(() => finish('error', '图片加载超时'), timeoutMs);
    }
    Promise.resolve().then(() => {
      if (!active()) return null;
      return resolveSrc ? resolveSrc(source, { signal: controller.signal }) : source;
    }).then(url => {
      if (!active()) {
        if (resolveSrc && typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url);
        return;
      }
      if (!url) { finish('error'); return; }
      resolved = url;
      if (resolveSrc && url.startsWith('blob:')) blobUrl = url;
      publish(url);
    }).catch(() => finish('error'));
  }
  function offline() { wasOffline = true; }
  function online() {
    if (automaticRecovery) { wake(); return; }
    if (!wasOffline || autoUsed) return;
    wasOffline = false;
    recoveryPending = true;
    recover();
  }
  function visible() { if (document?.visibilityState === 'visible') wake(); }
  function focused() { if (document?.visibilityState !== 'hidden') wake(); }
  const unsubscribe = subscribePreview(network, {
    offline, online, focused, visible, wake, automaticRecovery,
    urls: fallbackSrc && fallbackSrc !== src ? [src, fallbackSrc] : [src],
  });
  return {
    start,
    retry() { if (status === 'error') start(); },
    dispose() {
      stopped = true;
      release();
      clearTimeout(recoveryTimer);
      unsubscribe();
    },
  };
}
