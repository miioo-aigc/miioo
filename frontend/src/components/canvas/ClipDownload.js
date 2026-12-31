import { readClipDownload, startClipDownload } from '../../api/canvas';
import { getAuthRequestSignal, getAuthSessionGeneration } from '../../api/request';
import { downloadResolvedAsset } from '../../api/assetDownload';
import { startDownloadFeedback } from '../../utils/downloadFeedback';
import { jianyingDownloadHint, jianyingSaver } from '../../utils/JianyingDownload.js';
import { hideGlobalDownloadToast, showGlobalToast, startGlobalDownloadToast } from '../../stores/toastStore';

// 退出剪辑时保留进行中的任务。中断只暂存请求或任务编号，不缓存签名链接。
const pending = new Map();
const retriesBySession = new WeakMap();
function sessionRetries() {
  const session = getAuthRequestSignal();
  if (!retriesBySession.has(session)) retriesBySession.set(session, new Map());
  return retriesBySession.get(session);
}
export const clipDownloadKey = (canvasId, nodeId, format = 'mp4') =>
  JSON.stringify([getAuthSessionGeneration(), canvasId, nodeId, format]);

export function attachClipDownload(key, listener) {
  const task = pending.get(key);
  const interrupted = sessionRetries();
  if (task) {
    if (task.toast) hideGlobalDownloadToast(task.toast);
    task.toast = null;
    task.listener = listener;
    listener(task.state);
  } else if (interrupted.has(key)) {
    listener(interrupted.get(key));
  }
  return () => {
    const active = pending.get(key);
    if (active?.listener !== listener) return;
    active.listener = null;
    if (!active.feedback) {
      active.toast = startGlobalDownloadToast(active.state.downloading ? '正在下载成片' : '正在导出成片');
    }
  };
}

function fileFor(job, format, name) {
  if (job.status !== 'succeeded' || !job.downloadUrl) throw new Error('未获取到文件地址，请重试下载');
  const url = new URL(job.downloadUrl, window.location.origin);
  if (url.protocol !== 'https:' && url.origin !== window.location.origin) throw new Error('下载地址无效');
  const filename = format === 'jypack' ? job.filename : job.filename || `${name || '成片'}.mp4`;
  const extension = format === 'jypack' ? '.zip' : '.mp4';
  if (typeof filename !== 'string' || !filename.toLowerCase().endsWith(extension)) {
    throw new Error('导出文件名异常，请重试下载');
  }
  return { downloadUrl: url.href, name: filename.replace(/[\\/:*?"<>|\p{Cc}]/gu, '_') };
}

export function clipDownloadLabel(state, format) {
  const archive = format === 'jypack';
  if (archive && (state?.status === 'exporting' || state?.downloading)) return '正在准备剪映工程包';
  if (state?.downloadError) return archive ? '重试下载剪映工程包' : '重试下载成片';
  if (state?.error && (state.jobId || state.request)) return archive ? '继续导出剪映工程' : '继续导出成片';
  return archive ? '导出剪映格式' : '下载到本地';
}

export async function runClipDownload({ canvasId, nodeId, name, total, format = 'mp4' }, saveRevision, listener, previous) {
  const key = clipDownloadKey(canvasId, nodeId, format);
  if (pending.has(key)) return;
  const current = () => key === clipDownloadKey(canvasId, nodeId, format);
  const archive = format === 'jypack';
  const interrupted = sessionRetries();
  const resume = interrupted.get(key) ?? previous;
  interrupted.delete(key);
  const task = {
    listener,
    state: resume?.jobId || resume?.request ? resume : { name, total },
    feedback: archive ? startDownloadFeedback('正在准备剪映工程包') : null,
  };
  pending.set(key, task);
  function update(fields) {
    task.state = { ...task.state, ...fields };
    if (current()) task.listener?.(task.state);
  }
  const read = signal => readClipDownload(canvasId, task.state.jobId, signal, format);
  try {
    update({ status: 'exporting', downloading: false, error: null, downloadError: null, downloadStarted: false });
    const signal = getAuthRequestSignal(AbortSignal.timeout(30 * 60 * 1000));
    let result;
    if (task.state.jobId) {
      result = await read(signal);
    } else {
      if (!task.state.request) {
        const baseRevision = await saveRevision();
        if (!current()) return;
        update({ request: { baseRevision, requestId: crypto.randomUUID() } });
      }
      // 创建回执丢失时，手动重试沿用原保存版本和请求号。
      const { baseRevision, requestId } = task.state.request;
      result = await startClipDownload(canvasId, nodeId, baseRevision, { format, requestId, signal });
      if (!current()) return;
      update({ jobId: result.jobId, request: null });
    }
    while (['queued', 'processing'].includes(result.status)) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      if (!current()) return;
      signal.throwIfAborted();
      result = await read(signal);
    }
    if (!current()) return;
    if (result.status === 'failed') {
      update({ jobId: null });
      throw new Error(result.error?.message || (archive ? '剪映工程打包失败，请重试' : '成片合成失败，请检查素材后重试'));
    }
    if (result.status !== 'succeeded') throw new Error('导出状态未确认，请重试查询原任务');
    update({ status: 'completed', downloading: true });
    if (task.toast) startGlobalDownloadToast('正在下载成片', { id: task.toast });
    const downloadSignal = getAuthRequestSignal(AbortSignal.timeout(30 * 60 * 1000));
    await downloadResolvedAsset(async () => {
      const job = result ?? await read(downloadSignal);
      result = null;
      return fileFor(job, format, task.state.name);
    }, { signal: downloadSignal, save: archive ? jianyingSaver(downloadSignal) : undefined });
    update({ downloading: false, downloadStarted: true });
  } catch (error) {
    if (!current()) return;
    const expired = error.code === 'CLIP_EXPORT_EXPIRED' || error.status === 410;
    const refused = task.state.request && error.status >= 400 && error.status < 500 && error.status !== 408;
    const retry = !expired && !refused && error.code !== 'CLIP_EXPORT_NOT_FOUND';
    const download = retry && task.state.downloading;
    const message = error.name === 'TimeoutError'
      ? download ? '下载超时，请重试下载' : '查询超时，请重试原任务'
      : error.message || '导出失败，请重试';
    update({
      status: download ? 'completed' : 'failed', downloading: false,
      error: download ? null : message, downloadError: download ? message : null,
      ...(!retry && { jobId: null, request: null }),
    });
    if (task.state.jobId || task.state.request) interrupted.set(key, task.state);
  } finally {
    pending.delete(key);
    if (task.toast) hideGlobalDownloadToast(task.toast);
    await task.feedback?.complete();
    if (current() && (archive || !task.listener)) {
      const error = task.state.error || task.state.downloadError;
      const message = archive ? jianyingDownloadHint : '已启动下载，请在浏览器下载列表中查看';
      showGlobalToast(error || message, error ? 'error' : 'success');
    }
  }
}
