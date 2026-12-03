import { useEffect, useState } from 'react';
import Button from '../ui/Button';
import { assetManagementApi as defaultAssetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { readDownloadTasks, rememberDownloadTask, writeDownloadTasks } from '../../utils/assetDownloadTasks';

async function resolveTask(reference, api) {
  let jobId = reference.jobId;
  if (!jobId && reference.operationId) {
    const operation = await api.operations.get(reference.operationId);
    const state = String(operation?.state || operation?.status || '').toLowerCase();
    if (['failed', 'error', 'cancelled', 'canceled'].includes(state)) return { id: reference.operationId, state: 'failed', error: operation.error };
    jobId = operation?.result?.download_job_id || operation?.result?.job_id || operation?.download_job_id;
    if (!jobId) return { id: reference.operationId, state: state || 'pending', operationReference: reference };
  }
  const task = await api.downloads.get(jobId);
  return { ...task, id: task?.id || jobId, jobId, operationReference: reference };
}

export default function AssetDownloadTasks({ accountKey, api = defaultAssetManagementApi }) {
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let timer;
    const read = async () => {
      const references = readDownloadTasks(accountKey);
      if (!references.length) { if (active) setTasks([]); return; }
      try {
        const results = await Promise.all(references.map((reference) => resolveTask(reference, api).catch((requestError) => ({ id: reference.jobId || reference.operationId, state: 'failed', error: { message: getErrorMessage(requestError) } }))));
        if (!active) return;
        setTasks(results); setError('');
        const normalized = results.map((item, index) => item.jobId ? { jobId: item.jobId } : item.operationReference || references[index]);
        writeDownloadTasks(accountKey, normalized);
        if (results.some((item) => ['queued', 'running', 'pending', 'processing'].includes(String(item.state || item.status).toLowerCase()))) timer = setTimeout(read, 1500);
      } catch (requestError) { if (active) setError(getErrorMessage(requestError, '下载任务读取失败')); }
    };
    const changed = (event) => { if (event.detail?.accountKey === accountKey) read(); };
    window.addEventListener('asset-download-task:changed', changed); read();
    return () => { active = false; clearTimeout(timer); window.removeEventListener('asset-download-task:changed', changed); };
  }, [accountKey, api]);

  async function openDownload(task) {
    const result = task.result?.download_url ? task.result : await api.downloads.link(task.jobId || task.id);
    const url = result?.download_url || result?.url;
    if (!url) { setError('服务端未返回有效下载地址'); return; }
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = result.archive_name || ''; anchor.click();
  }

  async function retry(task) {
    try { const next = await api.downloads.retry(task.jobId || task.id); rememberDownloadTask(accountKey, next); }
    catch (requestError) { setError(getErrorMessage(requestError, '重试失败')); }
  }

  if (!tasks.length && !error) return null;
  return <div className="border-b border-white/10 px-6 py-3"><div className="mb-2 text-sm text-white/65">下载任务</div>{error && <div className="mb-2 text-xs text-red-200">{error}</div>}<div className="space-y-2">{tasks.map((task) => { const state = String(task.state || task.status || '').toLowerCase(); return <div key={task.id} className="flex items-center gap-3 rounded-lg bg-white/[0.04] px-3 py-2 text-sm"><span className="min-w-0 flex-1 truncate">{task.result?.archive_name || task.name || '资产下载任务'}</span><span className="text-white/45">{['succeeded', 'completed'].includes(state) ? '准备完成' : ['failed', 'error'].includes(state) ? task.error?.message || '失败' : '正在打包'}</span>{['succeeded', 'completed'].includes(state) && <Button variant="link" onClick={() => openDownload(task)}>下载</Button>}{['failed', 'error'].includes(state) && task.retryable !== false && <Button variant="link" onClick={() => retry(task)}>重试</Button>}</div>; })}</div></div>;
}
