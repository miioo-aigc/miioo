import { retryUpload, isExistingObject } from './uploadRetry.js';
import { normalizeImageUpload } from '../utils/ImageFileFormat.js';
import { publishAssetChange } from '../utils/assetManagementEvents.js';
import { requestJson, getAuthRequestSignal, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';

/** 通用资产直传：Cookie 仅用于本站票据和确认，不发送给对象存储。 */
export async function apiUploadMediaAsset(file, { signal, canvasId } = {}) {
  if (!file || !Number.isSafeInteger(file.size) || file.size < 1 || file.size > 1073741824) {
    throw new Error('文件大小必须在 1 字节至 1 GiB 之间');
  }
  const generation = getAuthSessionGeneration();
  const scopedSignal = getAuthRequestSignal(signal);
  const check = () => { scopedSignal.throwIfAborted(); assertAuthSessionGeneration(generation); };
  check();
  file = await normalizeImageUpload(file);
  check();
  if (!file.name || !file.type) throw new Error('文件缺少名称或媒体类型');
  const ticket = await requestJson('/api/v1/assets/uploads', {
    method: 'POST', body: { filename: file.name, contentType: file.type, size: file.size, uploadLease: true, ...(canvasId === undefined ? {} : { canvasId }) }, signal: scopedSignal,
  });
  check();
  if (!ticket?.assetId || !ticket.uploadUrl || !ticket.uploadHeaders) throw new Error('上传凭证响应异常');
  await retryUpload(async () => {
    check();
    const response = await fetch(ticket.uploadUrl, {
      method: 'PUT', headers: ticket.uploadHeaders, body: file, credentials: 'omit', signal: scopedSignal,
    }).catch(error => {
      if (error instanceof TypeError) throw Object.assign(new Error('文件上传网络异常', { cause: error }), { isNetworkError: true });
      throw error;
    });
    if (!response.ok) {
      const fileExists = response.status === 409 && isExistingObject(await response.text());
      throw Object.assign(new Error('文件上传失败，请重新上传'), { status: response.status, fileExists });
    }
  }, scopedSignal);
  check();
  const asset = await requestJson('/api/v1/assets/' + encodeURIComponent(ticket.assetId) + '/complete', {
    method: 'POST', body: {}, signal: scopedSignal,
  });
  check();
  if (asset?.assetId !== ticket.assetId || asset.status !== 'ready') throw new Error('上传结果尚未确认，请重试');
  if (typeof window !== 'undefined') publishAssetChange('storage');
  return asset;
}

export function apiResolveMediaAssets({ assetIds, materialIds, canvasId, dramaProjectId, historyId }, { signal } = {}) {
  return requestJson('/api/v1/assets/resolve', {
    method: 'POST', body: { assetIds, ...(materialIds ? { materialIds } : {}),
      ...(canvasId ? { canvasId } : {}), ...(dramaProjectId ? { dramaProjectId } : {}), ...(historyId ? { historyId } : {}) }, signal,
  });
}

export function apiResolveMediaDownload(source, { signal } = {}) {
  return requestJson('/api/v1/downloads/resolve', { method: 'POST', body: { source }, signal });
}
