const TERMINAL_SUCCESS = new Set(['succeeded', 'success', 'completed', 'complete', 'partial_success']);
const TERMINAL_FAILURE = new Set(['failed', 'error', 'cancelled', 'canceled']);

export function operationState(value) {
  return String(value?.state || value?.status || '').trim().toLowerCase();
}

export async function waitForAssetOperation(operationId, read, { signal, interval = 1200, attempts = 100 } = {}) {
  if (!operationId) throw new Error('服务端未返回操作编号');
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (signal?.aborted) throw new DOMException('操作已取消', 'AbortError');
    const operation = await read(operationId, { signal });
    if (signal?.aborted) throw new DOMException('操作已取消', 'AbortError');
    const state = operationState(operation);
    if (TERMINAL_SUCCESS.has(state)) return operation.result ?? operation;
    if (TERMINAL_FAILURE.has(state)) throw Object.assign(new Error(operation.error?.message || operation.message || '后台操作失败'), { assetOperationTerminal: true });
    await new Promise((resolve, reject) => {
      const onAbort = () => { clearTimeout(timer); reject(new DOMException('操作已取消', 'AbortError')); };
      const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, interval);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }
  throw new Error('后台仍在处理中，请稍后从任务列表继续查询，不要重复提交');
}

export function unwrapAssetOperation(result) {
  return result?.operation_id ? { pending: true, operationId: result.operation_id } : { pending: false, value: result?.result ?? result };
}
