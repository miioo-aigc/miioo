const COUNT = 5;

function waitFor(video, event, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener(event, ready);
      video.removeEventListener('error', fail);
      signal.removeEventListener('abort', fail);
    };
    const ready = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(signal.reason || new Error('无法读取视频帧')); };
    const timer = setTimeout(fail, 8000);
    video.addEventListener(event, ready);
    video.addEventListener('error', fail);
    signal.addEventListener('abort', fail, { once: true });
  });
}

export async function extractFrames({ src, offset = 0, duration, speed = 1 }, signal) {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  try {
    signal.throwIfAborted();
    video.src = src;
    await waitFor(video, 'loadedmetadata', signal);
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 192 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d');
    const start = Math.max(0, Number(offset) || 0);
    const span = Math.max(0, Number(duration) || 0) * (speed > 0 ? speed : 1);
    const frames = [];
    for (let i = 0; i < COUNT; i++) {
      signal.throwIfAborted();
      const target = Math.min(start + span * (i + 0.5) / COUNT, Math.max(0, video.duration - 0.001));
      if (i === 0 || target !== video.currentTime) {
        video.currentTime = target;
        await waitFor(video, 'seeked', signal);
      }
      signal.throwIfAborted();
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(canvas.toDataURL('image/webp', 0.78));
    }
    return frames;
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}

// 每个工程视图独立缓存；相同原件的相同采样区间共享任务。
export function createFilmstrips(extract = extractFrames) {
  const cache = new Map();
  const jobs = new Map();
  let running = 0;
  function drain() {
    for (const [key, job] of jobs) {
      if (running >= 2) break;
      if (job.started) continue;
      job.started = true;
      running++;
      extract(job.clip, job.controller.signal).then(frames => {
        if (jobs.get(key) !== job) return;
        cache.set(key, frames);
        if (cache.size > 48) cache.delete(cache.keys().next().value);
        for (const show of job.listeners) show(frames);
      }, () => { /* 跨域、超时或取消时继续显示封面。 */ }).finally(() => {
        if (jobs.get(key) === job) jobs.delete(key);
        running--;
        drain();
      });
    }
  }
  return (clip, show) => {
    const key = JSON.stringify([clip.assetId || clip.src, clip.offset, clip.duration, clip.speed]);
    if (cache.has(key)) {
      const frames = cache.get(key);
      cache.delete(key);
      cache.set(key, frames);
      show(frames);
      return () => {};
    }
    if (!jobs.has(key)) jobs.set(key, { clip, listeners: new Set(), controller: new AbortController() });
    const job = jobs.get(key);
    job.listeners.add(show);
    drain();
    return () => {
      job.listeners.delete(show);
      if (!job.listeners.size && jobs.get(key) === job) {
        jobs.delete(key);
        job.controller.abort();
      }
    };
  };
}
