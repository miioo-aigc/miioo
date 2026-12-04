export function videoFrameDestination(pathname) {
  const path = pathname.replace(/\/+$/, '');
  // Shared legacy editors save generated history; view it in assets, not an unlinked conversation.
  if (path === '/workspace/create' || path === '/workspace/assets') return '/workspace/assets?module=history&type=image';
  return null;
}

export function openVideoFrameDestination(href) {
  if (href !== '/workspace/assets?module=history&type=image') return;
  window.history.pushState({}, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
