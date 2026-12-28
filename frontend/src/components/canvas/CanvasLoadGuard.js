// 仅用于首次打开。即使底层读取不响应取消，也不能让迟到的结果进入保存会话。
export async function loadCanvasStage(controller, timeoutMs, stage, read) {
  const { signal } = controller;
  signal.throwIfAborted();
  let onAbort;
  const cancelled = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
  });
  const timer = setTimeout(() => controller.abort(new Error(`${stage}超时，已停止保存，请返回重试`)), timeoutMs);
  try {
    const result = await Promise.race([read(signal), cancelled]);
    signal.throwIfAborted();
    return result;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
  }
}
