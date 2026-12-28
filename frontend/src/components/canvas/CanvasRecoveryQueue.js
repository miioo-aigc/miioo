// 只分批放行挂载，不接管资源地址、请求或缓存。
export function createRecoveryQueue(schedule, cancel, limit = 4) {
  const pending = new Set();
  let frame = null;
  function flush() {
    frame = null;
    for (let i = 0; i < limit && pending.size; i++) {
      const next = pending.values().next().value;
      pending.delete(next);
      next();
    }
    if (pending.size && frame === null) frame = schedule(flush);
  }
  return (start) => {
    pending.add(start);
    if (frame === null) frame = schedule(flush);
    return () => {
      if (pending.delete(start) && !pending.size && frame !== null) {
        cancel(frame);
        frame = null;
      }
    };
  };
}

export const enqueueRecovery = createRecoveryQueue(
  callback => requestAnimationFrame(callback), id => cancelAnimationFrame(id),
);
