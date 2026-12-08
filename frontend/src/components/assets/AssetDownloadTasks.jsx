import { useEffect } from 'react';
import { downloadResolvedAsset } from '../../api/assetDownload';
import { assetManagementApi as defaultApi } from '../../api/assetManagement';
import { getAuthSessionGeneration } from '../../api/request';
import { readDownloadTasks, writeDownloadTasks, resolveDownloadTask, downloadTaskReady, downloadTaskFailed } from '../../utils/assetDownloadTasks';
import { startGlobalDownloadToast, hideGlobalDownloadToast, showGlobalToast } from '../../stores/toastStore';

/** Persistent toast replaces the page panel; a ready archive downloads automatically. */
export default function AssetDownloadTasks({ accountKey, api = defaultApi }) {
  useEffect(() => {
    let active = true;
    let reading = false;
    let timer;
    let failures = 0;
    const generation = getAuthSessionGeneration();
    const controller = new AbortController();
    const toasts = new Map();
    const current = () => active && generation === getAuthSessionGeneration();
    const identity = ref => ref.jobId ? 'job:' + ref.jobId : 'operation:' + ref.operationId;
    const remove = ref => writeDownloadTasks(accountKey, readDownloadTasks(accountKey).filter(item => identity(item) !== identity(ref)));
    const read = async () => {
      if (reading || !current()) return;
      reading = true;
      clearTimeout(timer);
      try {
        for (const reference of readDownloadTasks(accountKey)) {
          if (!current()) break;
          const key = identity(reference);
          const toastId = toasts.get(key) || startGlobalDownloadToast('正在打包···', { id: reference.toastId });
          toasts.set(key, toastId);
          const task = await resolveDownloadTask(reference, api);
          if (!current()) break;
          if (task.queryError) { failures++; continue; }
          if (downloadTaskFailed(task)) {
            remove(reference); hideGlobalDownloadToast(toastId); toasts.delete(key);
            showGlobalToast(task.error?.message || '打包失败或任务已失效，请重新下载', 'error');
          } else if (downloadTaskReady(task)) {
            startGlobalDownloadToast('正在下载···', { id: toastId });
            try {
              await downloadResolvedAsset(() => api.downloads.link(task.jobId), { signal: controller.signal, filename: task.result?.archive_name || task.name || '资产下载.zip' });
              if (current()) { remove(reference); showGlobalToast('已启动下载', 'success'); }
            } catch (error) {
              if (current()) { remove(reference); showGlobalToast(error.message || '下载失败，请重新点击下载', 'error'); }
            } finally { hideGlobalDownloadToast(toastId); toasts.delete(key); }
          }
        }
      } finally {
        reading = false;
        if (current() && readDownloadTasks(accountKey).length) timer = setTimeout(read, Math.min(30000, 1500 * 2 ** Math.min(failures, 4)));
        if (!current()) { for (const id of toasts.values()) hideGlobalDownloadToast(id); toasts.clear(); }
      }
    };
    const changed = event => { if (event.detail?.accountKey === accountKey) void read(); };
    window.addEventListener('asset-download-task:changed', changed);
    window.addEventListener('online', read);
    void read();
    return () => {
      active = false; controller.abort(); clearTimeout(timer);
      window.removeEventListener('asset-download-task:changed', changed); window.removeEventListener('online', read);
      for (const id of toasts.values()) hideGlobalDownloadToast(id);
    };
  }, [accountKey, api]);
  return null;
}
