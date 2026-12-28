// 仅缓存短地址对应的采样包络，不持有原文件或解码缓冲区。
export function createWaveformCache() {
  const saved = new Map();
  const pending = new Map();
  let bytes = 0;
  const limit = 4 * 1024 * 1024;

  return function acquire(url, load) {
    const hit = saved.get(url);
    if (hit) {
      saved.delete(url);
      saved.set(url, hit);
      return { result: Promise.resolve(hit), release() {} };
    }
    let job = pending.get(url);
    if (!job || job.controller.signal.aborted) {
      // 波形属于辅助展示，繁忙时不排队持有节点，也不阻塞原生播放。
      if (!job && pending.size >= 2) return;
      // 旧解码可能无法中断，同源重播等它退出后再使用原并发名额。
      const previous = job?.result;
      const controller = new AbortController();
      job = { controller, users: 0 };
      pending.set(url, job);
      job.result = Promise.resolve(previous).then(() => {
        if (!controller.signal.aborted) return load(controller.signal);
      }).then(value => {
        if (!value || controller.signal.aborted) return;
        const size = value.levels.byteLength;
        if (url.length <= 4096 && size <= limit) {
          while (saved.size >= 24 || bytes + size > limit) {
            const oldest = saved.keys().next().value;
            bytes -= saved.get(oldest).levels.byteLength;
            saved.delete(oldest);
          }
          saved.set(url, value);
          bytes += size;
        }
        return value;
      }).catch(() => undefined).finally(() => {
        if (pending.get(url) === job) pending.delete(url);
      });
    }
    job.users++;
    let released = false;
    return {
      result: job.result,
      release() {
        if (released) return;
        released = true;
        if (--job.users === 0 && pending.get(url) === job) job.controller.abort();
      },
    };
  };
}

export const acquireWaveform = createWaveformCache();
