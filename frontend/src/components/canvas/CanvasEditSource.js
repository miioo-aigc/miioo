import { needsRefresh } from './CanvasPreviewRefresh.js';

// 编辑期间使用本地原图，避免再次绘制或保存时签名已经失效。
export async function loadCanvasEditSource(card, refresh, signal, request = fetch) {
  if (/^(blob|data):/i.test(card.imageUrl)) return card.imageUrl;
  let renew = needsRefresh(card, card.imageUrl) || !card.imageUrl ||
    [card.thumbnailUrl, card.thumbnail_url, card.previewUrl, card.preview_url].includes(card.imageUrl);
  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted();
    const view = renew ? await refresh(card, 'image') : card;
    signal.throwIfAborted();
    const url = renew ? view?.originalUrl || view?.original_url || view?.downloadUrl || view?.download_url : card.imageUrl;
    if (!url || needsRefresh(view, url)) throw new Error('未取得有效的原图地址，请重新打开图片编辑');
    try {
      const response = await request(url, { signal });
      if (!response.ok) throw new Error('原图请求失败');
      const blob = await response.blob();
      if (!blob.size || (blob.type && !blob.type.startsWith('image/') && blob.type !== 'application/octet-stream')) throw new Error('原图格式异常');
      signal.throwIfAborted();
      return URL.createObjectURL(blob);
    } catch (error) {
      if (signal.aborted || attempt) throw error;
      renew = true;
    }
  }
}
