import { readClipDownload } from '../../api/canvas';
import { getAuthSessionGeneration } from '../../api/request';
import { downloadResolvedAsset } from '../../api/assetDownload';
import { hideGlobalDownloadToast, showGlobalToast, startGlobalDownloadToast } from '../../stores/toastStore';

// 只保留进行中的下载，重新进入同一剪辑节点时接回反馈。
const pending = new Map();
export const clipDownloadKey = (canvasId, nodeId) => JSON.stringify([getAuthSessionGeneration(), canvasId, nodeId]);

export function attachClipDownload(key, listener) {
  const task = pending.get(key);
  if (task) {
    if (task.toast) hideGlobalDownloadToast(task.toast);
    task.toast = null;
    task.listener = listener;
    listener(task.state);
  }
  return () => {
    const active = pending.get(key);
    if (active?.listener !== listener) return;
    active.listener = null;
    active.toast = startGlobalDownloadToast(active.state.downloading ? '正在下载成片' : '正在导出成片');
  };
}

export async function runClipDownload({ canvasId, nodeId, name, total }, submit, listener, previous) {
  const key = clipDownloadKey(canvasId, nodeId);
  if (pending.has(key)) return;
  const current = () => key === clipDownloadKey(canvasId, nodeId);
  const task = { listener, state: previous?.jobId ? previous : { name, total } };
  pending.set(key, task);
  function update(fields) {
    task.state = { ...task.state, ...fields };
    if (current()) task.listener?.(task.state);
  }
  let result;
  try {
    if (previous?.status !== 'completed') {
      update({ status: 'exporting', error: null });
      const signal = AbortSignal.timeout(30 * 60 * 1000);
      result = task.state.jobId ? await readClipDownload(canvasId, task.state.jobId, signal) : await submit();
      if (!current()) return;
      update({ jobId: result.jobId });
      while (['queued', 'processing'].includes(result.status)) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        if (!current()) return;
        signal.throwIfAborted();
        result = await readClipDownload(canvasId, task.state.jobId, signal);
      }
      if (result.status !== 'succeeded') {
        update({ jobId: null });
        throw new Error(result.error?.message || '成片合成失败，请检查素材后重试');
      }
    }
    if (!current()) return;
    update({ status: 'completed', downloading: true, downloadError: null });
    if (task.toast) startGlobalDownloadToast('正在下载成片', { id: task.toast });
    await downloadResolvedAsset(async () => {
      const job = result ?? await readClipDownload(canvasId, task.state.jobId);
      result = null;
      if (!job.downloadUrl) throw new Error('未获取到成片下载地址，请重试下载');
      const url = new URL(job.downloadUrl, window.location.origin);
      if (url.protocol !== 'https:' && url.origin !== window.location.origin) throw new Error('下载地址无效');
      return { downloadUrl: url.href };
    }, { filename: `${task.state.name || '成片'}.mp4` });
    update({ downloading: false, downloadStarted: true });
  } catch (error) {
    const message = error.name === 'TimeoutError' ? '查询超时，请重试查询原任务' : error.message || '导出失败，请重试';
    update(task.state.downloading ? { downloading: false, downloadError: message } : { status: 'failed', error: message });
  } finally {
    pending.delete(key);
    if (task.toast) hideGlobalDownloadToast(task.toast);
    if (current() && !task.listener) {
      const error = task.state.error || task.state.downloadError;
      showGlobalToast(error || '已启动下载，请在浏览器下载列表中查看', error ? 'error' : 'success');
    }
  }
}
