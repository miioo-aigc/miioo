const storageKey = (accountKey) => `miioo:asset-download-jobs:${accountKey}`;
export const downloadTaskState = (task) => String(task?.state || task?.status || '').toLowerCase();
export const downloadTaskReady = (task) => ['succeeded', 'success', 'completed'].includes(downloadTaskState(task));
export const downloadTaskFailed = (task) => ['failed', 'error', 'cancelled', 'canceled', 'expired'].includes(downloadTaskState(task));

export async function resolveDownloadTask(reference, api) {
  let jobId = reference.jobId;
  try {
    if (!jobId && reference.operationId) {
      const operation = await api.operations.get(reference.operationId);
      if (downloadTaskFailed(operation)) return { id: reference.operationId, state: downloadTaskState(operation), error: operation.error, retryable: false, operationReference: reference };
      jobId = operation?.result?.download_job_id || operation?.result?.job_id || operation?.download_job_id;
      if (!jobId) return { id: reference.operationId, state: 'pending', operationReference: reference, queryError: downloadTaskReady(operation) ? '操作已结束但未返回下载任务编号，请继续查询' : null };
    }
    if (!jobId) throw new Error('下载任务编号缺失');
    const task = await api.downloads.get(jobId);
    return { ...task, id: jobId, jobId, operationReference: { jobId } };
  } catch (error) {
    return { id: jobId || reference.operationId, jobId, state: 'query_error', queryError: error.message || '暂时无法获取进度', operationReference: jobId ? { jobId } : reference };
  }
}

export function readDownloadTasks(accountKey) {
  try {
    const tasks = JSON.parse(sessionStorage.getItem(storageKey(accountKey)) || '[]');
    return Array.isArray(tasks) ? tasks.map((task) => typeof task === 'string' ? { jobId: task } : task) : [];
  } catch {
    return [];
  }
}

export function writeDownloadTasks(accountKey, tasks) {
  try { sessionStorage.setItem(storageKey(accountKey), JSON.stringify(tasks)); } catch { /* Storage can be disabled by the browser. */ }
}

export function rememberDownloadTask(accountKey, task) {
  const jobId = task?.download_job_id || task?.job_id || (task?.operation_id ? null : task?.id);
  const operationId = task?.operation_id || null;
  if (!jobId && !operationId) return;
  const key = jobId ? `job:${jobId}` : `operation:${operationId}`;
  const current = readDownloadTasks(accountKey).filter((item) => (item.jobId ? `job:${item.jobId}` : `operation:${item.operationId}`) !== key);
  writeDownloadTasks(accountKey, [{ jobId, operationId, ...(task.toastId ? { toastId: task.toastId } : {}) }, ...current]);
  window.dispatchEvent(new CustomEvent('asset-download-task:changed', { detail: { accountKey } }));
}
