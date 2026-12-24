const delays = [1000, 2000, 4000];
const temporary = new Set([408, 429, 500, 502, 503, 504]);

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });
}

// Only replay the same signed PUT. Ticket creation and completion stay outside this loop.
export async function retryUpload(send, signal) {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      const result = await send();
      signal?.throwIfAborted();
      return result;
    } catch (error) {
      signal?.throwIfAborted();
      if (error.name === 'AbortError') throw error;
      // A lost response followed by COS FileAlreadyExists still needs server confirmation.
      if (attempt > 0 && error.status === 409 && error.fileExists) return;
      if (!temporary.has(error.status) && !error.isNetworkError && error.name !== 'TimeoutError') throw error;
      if (attempt === delays.length) {
        throw Object.assign(new Error('网络不稳定，上传失败，请重试', { cause: error }), {
          status: error.status, isNetworkError: true,
        });
      }
      await wait(delays[attempt], signal);
    }
  }
}

export function isExistingObject(body) {
  return /<Code>\s*FileAlreadyExists\s*<\/Code>/.test(body);
}
