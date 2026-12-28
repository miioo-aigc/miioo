import { requestJson, getAuthSessionUserId, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';

const memory = new Map();
const running = new Map();
export function readProjectWrite(scope) {
  const owner = getAuthSessionUserId();
  if (!owner) return null;
  const key = 'mio:project-write:' + encodeURIComponent(owner) + ':' + scope;
  let record = memory.get(key);
  try { record = JSON.parse(sessionStorage.getItem(key)) || record; } catch { /* 存储不可用保留内存结果 */ }
  return record ? structuredClone(record) : null;
}
export function runProjectWrite(scope, input, execute, { keepOnError } = {}) {
  const owner = getAuthSessionUserId();
  if (!owner) return Promise.reject(new Error('请登录后再操作'));
  const key = 'mio:project-write:' + encodeURIComponent(owner) + ':' + scope;
  const generation = getAuthSessionGeneration();
  const activeKey = generation + ':' + key;
  const fingerprint = JSON.stringify(input);
  if (running.has(activeKey)) {
    const active = running.get(activeKey);
    return active.fingerprint === fingerprint ? active.task : Promise.reject(new Error('上一次操作仍在处理中，请稍后重试'));
  }
  let record = memory.get(key);
  try { record = JSON.parse(sessionStorage.getItem(key)) || record; } catch { /* 存储不可用时保留内存保护 */ }
  if (record && record.fingerprint !== fingerprint) return Promise.reject(new Error('上一次操作结果尚未确认，请先使用原输入重试'));
  record ||= { fingerprint, requestId: crypto.randomUUID() };
  const save = () => {
    assertAuthSessionGeneration(generation);
    memory.set(key, record);
    try { sessionStorage.setItem(key, JSON.stringify(record)); } catch { /* 同上 */ }
  };
  const remove = () => {
    memory.delete(key);
    try { sessionStorage.removeItem(key); } catch { /* 同上 */ }
  };
  save();
  const task = Promise.resolve().then(async () => {
    assertAuthSessionGeneration(generation);
    try {
      const result = await execute(record, save);
      assertAuthSessionGeneration(generation);
      remove();
      return result;
    } catch (error) {
      // 明确拒绝时由调用方决定是否保留进度。网络、超时和服务错误仍保留原请求。
      if (generation === getAuthSessionGeneration() && error.status >= 400 && error.status < 500
        && ![408, 429].includes(error.status) && (!record.operation || error.operationTerminal)
        && !keepOnError?.(record, error)) remove();
      throw error;
    }
  }).finally(() => running.delete(activeKey));
  running.set(activeKey, { task, fingerprint });
  return task;
}
export function createProjectResource(scope, path, fields, requestId) {
  return runProjectWrite(scope, { ...fields, ...(requestId ? { requestId } : {}) }, async record => {
    const result = await requestJson(path, { method: 'POST', body: { ...fields, requestId: requestId || record.requestId } });
    if (!result?.id || !Number.isSafeInteger(result.revision) || result.revision < 1) throw new Error('创建结果尚未确认，请使用原输入重试');
    return result;
  });
}
