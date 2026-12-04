const CHANNEL_NAME = 'miioo:asset-management';
let channel;

function getChannel() {
  if (!channel && 'BroadcastChannel' in window) channel = new BroadcastChannel(CHANNEL_NAME);
  return channel;
}

export function publishAssetChange(domain, detail = {}) {
  const payload = { domain, detail, at: Date.now() };
  window.dispatchEvent(new CustomEvent('asset-management:changed', { detail: payload }));
  getChannel()?.postMessage(payload);
}

export function subscribeAssetChanges(handler) {
  const localHandler = (event) => handler(event.detail);
  const remoteHandler = (event) => handler(event.data);
  const visibilityHandler = () => { if (document.visibilityState === 'visible') handler({ domain: 'focus', at: Date.now() }); };
  const current = getChannel();
  window.addEventListener('asset-management:changed', localHandler);
  window.addEventListener('focus', visibilityHandler);
  document.addEventListener('visibilitychange', visibilityHandler);
  current?.addEventListener('message', remoteHandler);
  return () => {
    window.removeEventListener('asset-management:changed', localHandler);
    window.removeEventListener('focus', visibilityHandler);
    document.removeEventListener('visibilitychange', visibilityHandler);
    current?.removeEventListener('message', remoteHandler);
  };
}
