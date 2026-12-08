import { getToken, getAuthSessionGeneration } from '../api/request.js';

// Identity only scopes notifications; authorization stays on the server.
export function assetEventOwner() {
  try {
    const encoded = getToken()?.split('.')[1];
    const data = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
    return String(data.sub || data.user_id || '');
  } catch { return ''; }
}

const CHANNEL_NAME = 'miioo:asset-management';
let channel;

function getChannel() {
  if (!channel && 'BroadcastChannel' in window) channel = new BroadcastChannel(CHANNEL_NAME);
  return channel;
}

export function publishAssetChange(domain, detail = {}) {
  const payload = { domain, detail, ownerId: assetEventOwner(), at: Date.now() };
  window.dispatchEvent(new CustomEvent('asset-management:changed', { detail: payload }));
  getChannel()?.postMessage(payload);
}

export function subscribeAssetChanges(handler) {
  const session = getAuthSessionGeneration();
  const isCurrent = () => session === getAuthSessionGeneration();
  const localHandler = (event) => { if (isCurrent() && event.detail.ownerId === assetEventOwner()) handler(event.detail); };
  const remoteHandler = (event) => {
    const owner = assetEventOwner();
    if (isCurrent() && owner && event.data?.ownerId === owner) handler(event.data);
  };
  const visibilityHandler = () => { if (isCurrent() && document.visibilityState === 'visible') handler({ domain: 'focus', at: Date.now() }); };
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
