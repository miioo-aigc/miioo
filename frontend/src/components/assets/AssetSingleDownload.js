import { downloadResolvedAsset } from '../../api/assetDownload';
import { startGlobalDownloadToast, hideGlobalDownloadToast } from '../../stores/toastStore';

export async function downloadWithFeedback(resolve, options) {
  const id = startGlobalDownloadToast('正在下载···');
  const close = () => hideGlobalDownloadToast(id);
  options.signal?.addEventListener('abort', close, { once: true });
  try {
    return await downloadResolvedAsset(resolve, options);
  } finally {
    options.signal?.removeEventListener('abort', close);
    close();
  }
}
