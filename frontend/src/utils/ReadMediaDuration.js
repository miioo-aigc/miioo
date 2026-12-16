export function readMediaDuration(file, type, { signal } = {}) {
  if (!['video', 'audio'].includes(type)) return Promise.resolve(null);
  if (signal?.aborted) return Promise.reject(new DOMException('已停止读取媒体', 'AbortError'));
  return new Promise((resolve, reject) => {
    const media = document.createElement(type);
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (duration, error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      media.onloadedmetadata = null;
      media.onerror = null;
      media.removeAttribute('src');
      media.load();
      URL.revokeObjectURL(url);
      if (error) reject(error);
      else resolve(Number.isFinite(duration) && duration > 0 ? duration : null);
    };
    const abort = () => finish(null, new DOMException('已停止读取媒体', 'AbortError'));
    const timer = setTimeout(() => finish(null), 10000);
    media.preload = 'metadata';
    media.onloadedmetadata = () => finish(media.duration);
    media.onerror = () => finish(null);
    signal?.addEventListener('abort', abort, { once: true });
    media.src = url;
  });
}
