const pending = new Map();
export function resolveVideoOnce(key, load) {
  if (!pending.has(key)) pending.set(key, Promise.resolve().then(load).finally(() => pending.delete(key)));
  return pending.get(key);
}

export function createVideoRecovery({ element, refresh, expiresIn, play, pause, reload, now = Date.now }) {
  const expiry = seconds => Number.isFinite(seconds) ? now() + seconds * 1000 : Infinity;
  let until = expiry(expiresIn);
  let ticket = 0;
  let wanted = false;
  let attempted = false;
  let waiting = false;
  async function renew() {
    const id = ++ticket;
    const video = element();
    if (!video) return;
    waiting = attempted = true;
    const position = video.ended ? 0 : video.currentTime;
    let asset;
    try { asset = await refresh(); } catch { /* 网络异常时仍允许重新加载原地址一次。 */ }
    if (id !== ticket || !wanted || video !== element()) return;
    waiting = false;
    if (asset?.url) {
      video.src = asset.url;
      until = expiry(asset.expires_in);
    }
    if (reload) reload();
    else video.load();
    if (position > 0) {
      try { video.currentTime = position; } catch { /* 尚不可定位时从头播放。 */ }
    }
    return play({ automatic: false });
  }
  function start(options, force = false) {
    wanted = true;
    if (waiting) return;
    attempted = false;
    if (force || element()?.error || now() + 5000 >= until) return renew();
    return play(options);
  }
  function cancel() {
    ticket++;
    wanted = waiting = false;
    pause();
  }
  function failed() {
    if (wanted && !attempted) return renew();
  }
  return { start, cancel, failed };
}
