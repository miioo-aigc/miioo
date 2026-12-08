import { startGlobalDownloadToast, hideGlobalDownloadToast, showGlobalToast } from '../../stores/toastStore';
import { rememberDownloadTask } from '../../utils/assetDownloadTasks';

export async function createAssetZipDownload(api, resources, accountKey, ticket) {
  const toastId = startGlobalDownloadToast('正在打包···');
  const cancel = () => hideGlobalDownloadToast(toastId);
  ticket.signal?.addEventListener('abort', cancel, { once: true });
  try {
    const task = await api.downloads.create(resources);
    if (!ticket.isCurrent()) { hideGlobalDownloadToast(toastId); return; }
    if (!task?.id && !task?.job_id && !task?.download_job_id && !task?.operation_id) throw new Error('服务端未返回打包任务编号，请重试');
    rememberDownloadTask(accountKey, { ...task, toastId });
  } catch (error) {
    hideGlobalDownloadToast(toastId);
    if (ticket.isCurrent()) showGlobalToast(error.message || '打包失败，请重试', 'error');
  } finally {
    ticket.signal?.removeEventListener('abort', cancel);
  }
}
