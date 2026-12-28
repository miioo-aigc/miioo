const pending = new Map();
export function resolveVideoOnce(key, load) {
  if (!pending.has(key)) pending.set(key, Promise.resolve().then(load).finally(() => pending.delete(key)));
  return pending.get(key);
}

// 只关联画布内存中的素材，不将临时地址写入文档或撤销历史。
const renewed = new WeakMap();
export function rememberPreviewPlayback(asset, url) {
  if (!asset || !url || videoSource(asset) === url) return;
  // 预览播放成功并不延长签名有效期，也不能覆盖更新的续期结果。
  const current = renewed.get(asset);
  if (current && videoSource(asset)) return;
  if (asset.expiresAt <= Date.now() + 5000) return;
  renewed.set(asset, { url, expiresAt: asset.expiresAt });
}
export function videoSource(asset, now = Date.now()) {
  const source = renewed.get(asset) ?? asset;
  return source?.expiresAt <= now + 5000 ? undefined : source?.url;
}

export function createVideoRecovery({ element, refresh, asset, expiresIn, play, pause, reload, now = Date.now }) {
  const original = asset ?? { expiresAt: now() + expiresIn * 1000 };
  let ticket = 0;
  let wanted = false;
  let attempted = false;
  let triedOriginal = false;
  let waiting = null;
  async function renew() {
    const id = ++ticket;
    const video = element();
    if (!video) return;
    waiting = video;
    attempted = true;
    const position = video.ended ? 0 : video.currentTime;
    let asset;
    try { asset = await refresh(); } catch { /* 允许用户再次发起续期。 */ }
    if (id !== ticket) return;
    waiting = null;
    if (!wanted || video !== element()) return;
    if (asset?.url) {
      const failedUrl = video.getAttribute ? video.getAttribute('src') : video.src;
      const url = !triedOriginal && asset.url === failedUrl && asset.originalUrl ? asset.originalUrl : asset.url;
      triedOriginal ||= url !== asset.url;
      renewed.set(original, { url, originalUrl: asset.originalUrl, expiresAt: asset.expiresAt ?? now() + asset.expires_in * 1000 });
    }
    const url = videoSource(original, now());
    if (!url) return false;
    video.src = url;
    if (reload) reload();
    else video.load();
    if (position > 0) {
      try { video.currentTime = position; } catch { /* 尚不可定位时从头播放。 */ }
    }
    return play({ automatic: false });
  }
  function tryOriginal(video) {
    const source = renewed.get(original) ?? original;
    if (triedOriginal || !source.originalUrl || !videoSource(original, now())) return false;
    const bound = video.getAttribute ? video.getAttribute('src') : video.src;
    if (bound !== source.url || source.originalUrl === bound) return false;
    triedOriginal = true;
    const position = video.ended ? 0 : video.currentTime;
    video.src = source.originalUrl;
    if (reload) reload();
    else video.load();
    if (position > 0) {
      try { video.currentTime = position; } catch { /* 尚不可定位时从头播放。 */ }
    }
    return true;
  }
  function start(options, force = false) {
    wanted = true;
    const video = element();
    if (!video || waiting === video) return;
    if (!asset) original.url ??= video.src;
    if (waiting) { ticket++; waiting = null; }
    attempted = false;
    triedOriginal = false;
    const url = videoSource(original, now());
    const bound = video.getAttribute ? video.getAttribute('src') : video.src;
    if ((force || video.error) && tryOriginal(video)) return play({ automatic: false });
    if (!url || ((force || video.error) && (!bound || bound === url))) return renew();
    if (bound !== url) {
      const position = video.ended ? 0 : video.currentTime;
      video.src = url;
      if (reload && (force || video.error)) {
        reload();
        options = { ...options, automatic: false };
      } else video.load();
      if (position > 0) video.currentTime = position;
    }
    return play(options);
  }
  function cancel() {
    ticket++;
    wanted = false;
    waiting = null;
    pause();
  }
  function failed() {
    if (!wanted || waiting) return;
    const video = element();
    if (video && tryOriginal(video)) return play({ automatic: false });
    if (!attempted) return renew();
  }
  return { start, cancel, failed };
}
