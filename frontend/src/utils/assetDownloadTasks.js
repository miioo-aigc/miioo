const storageKey = (accountKey) => `miioo:asset-download-jobs:${accountKey}`;

export function readDownloadTasks(accountKey) {
  try {
    const tasks = JSON.parse(sessionStorage.getItem(storageKey(accountKey)) || '[]');
    return Array.isArray(tasks) ? tasks.map((task) => typeof task === 'string' ? { jobId: task } : task) : [];
  } catch {
    return [];
  }
}

export function writeDownloadTasks(accountKey, tasks) {
  sessionStorage.setItem(storageKey(accountKey), JSON.stringify(tasks.slice(0, 20)));
}

export function rememberDownloadTask(accountKey, task) {
  const jobId = task?.download_job_id || task?.job_id || (task?.operation_id ? null : task?.id);
  const operationId = task?.operation_id || null;
  if (!jobId && !operationId) return;
  const key = jobId ? `job:${jobId}` : `operation:${operationId}`;
  const current = readDownloadTasks(accountKey).filter((item) => (item.jobId ? `job:${item.jobId}` : `operation:${item.operationId}`) !== key);
  writeDownloadTasks(accountKey, [{ jobId, operationId }, ...current]);
  window.dispatchEvent(new CustomEvent('asset-download-task:changed', { detail: { accountKey } }));
}
