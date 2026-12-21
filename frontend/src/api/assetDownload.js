import { authFetch, getAuthSessionGeneration } from './request';
import { throwResponseError, getResponseErrorCode } from './error';
import { downloadBlob } from '../utils/downloadBlob';

const expiredCodes = new Set(['DOWNLOAD_TOKEN_EXPIRED', 'DOWNLOAD_LINK_EXPIRED', 'SIGNED_URL_EXPIRED', 'TOKEN_EXPIRED']);
export function isDownloadLinkExpired(error) {
  const code = error?.code || getResponseErrorCode(error?.rawPayload);
  return expiredCodes.has(String(code || '').toUpperCase());
}

function fetchDownloadFile(url, options) {
  const currentOrigin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
  const target = new URL(url, currentOrigin);
  return target.origin === currentOrigin ? authFetch(url, options)
    : fetch(url, { ...options, credentials: 'omit' });
}

/** Resolve on click; renew once only for an explicit expiry response. No preview fallback. */
export async function downloadResolvedAsset(resolve, { filename = '下载文件', signal, fetchFile = fetchDownloadFile, save = downloadBlob } = {}) {
  const generation = getAuthSessionGeneration();
  const check = () => {
    if (signal?.aborted || generation !== getAuthSessionGeneration()) throw new DOMException('下载已取消或账号已切换', 'AbortError');
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    check();
    try {
      const response = await resolve();
      check();
      const value = response?.result ?? response;
      const url = value?.download_url || value?.downloadUrl || value?.url;
      if (!url) throw new Error('服务端未返回有效下载地址');
      const result = await fetchFile(url, { signal });
      if (attempt === 0 && result.status === 403 && value.downloadUrl) continue;
      if (!result.ok) await throwResponseError(result, result.status === 404 || result.status === 410
        ? '下载文件已不存在或已清理，请重新导出或打包' : result.status === 403 ? '没有下载权限或下载凭证不可用' : '文件下载失败，请重试');
      const blob = await result.blob();
      check();
      if (Number.isSafeInteger(value.size) && blob.size !== value.size) throw new Error('下载文件大小不匹配，请重试');
      await save(blob, value.name || value.archive_name || filename);
      return;
    } catch (error) {
      if (attempt === 0 && isDownloadLinkExpired(error)) continue;
      throw error;
    }
  }
}
