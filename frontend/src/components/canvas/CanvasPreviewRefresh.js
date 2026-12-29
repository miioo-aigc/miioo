import { getCanvasImagePreview, getCanvasOriginalImage } from './CanvasMediaSources.js';

export function needsRefresh(asset, url, now = Date.now()) {
  if (!url || /^(blob|data):/i.test(url)) return false;
  const params = new URLSearchParams(url.split('?')[1]?.split('#')[0] || '');
  const end = params.get('q-sign-time')?.split(';')[1];
  return end ? Number(end) * 1000 <= now + 5000 : asset?.expiresAt <= now + 5000;
}

export function canRefresh(asset, refresh) {
  return Boolean(refresh && (asset?.asset_id || asset?.assetId || asset?.liveMaterialAssetId));
}

// 每个加载会话只允许首次使用本地记录的地址，重试必须重新解析。
export function imageResolver(asset, refresh, original = false) {
  const src = original ? getCanvasOriginalImage(asset) : getCanvasImagePreview(asset);
  if (!canRefresh(asset, refresh) || /^(blob|data):/i.test(src)) return undefined;
  let first = true;
  return async (url) => {
    const cached = first && !needsRefresh(asset, url);
    first = false;
    if (cached) return url;
    const view = await refresh(asset, 'image');
    const next = original || url !== src ? getCanvasOriginalImage(view) : getCanvasImagePreview(view);
    if (!next || needsRefresh(view, next)) throw new Error('图片地址不可用');
    return next;
  };
}
