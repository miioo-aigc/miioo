import { apiUploadMediaAsset } from './MediaAssets.js';
import { getAuthSessionGeneration } from './request.js';
import { getImageReferenceId, getImageReferenceUrl, isManagedImageUrl } from './ImageReferences.js';

const pendingUploads = new Map();
let fileUploads = new WeakMap();
let uploadSession;
/** 只合并同一会话和目标的在途上传。完成后复用节点上的正式资产，临时文件不缓存旧票据。 */
export function ensureCanvasImageAsset(asset, { projectId, canvasId } = {}) {
  const session = getAuthSessionGeneration();
  if (session !== uploadSession) { pendingUploads.clear(); fileUploads = new WeakMap(); uploadSession = session; }
  if (getImageReferenceId(asset)) return Promise.resolve(asset);
  const url = getImageReferenceUrl(asset);
  if (!asset?.file && isManagedImageUrl(url)) return Promise.resolve(asset);
  const key = `${session}:${projectId || ''}:${canvasId || ''}:${url}`;
  // 尚未生成预览地址时，同名文件也可能来自不同节点，按文件对象隔离。
  let uploads = pendingUploads;
  if (!url && asset?.file instanceof File) {
    uploads = fileUploads.get(asset.file);
    if (!uploads) {
      uploads = new Map();
      fileUploads.set(asset.file, uploads);
    }
  }
  if (uploads.has(key)) return uploads.get(key);
  const pending = (async () => {
    let file = asset?.file;
    if (!file && (url.startsWith('blob:') || url.startsWith('data:image/'))) {
      const response = await fetch(url);
      if (!response.ok) throw new Error('参考图读取失败，请重新上传');
      const blob = await response.blob();
      file = new File([blob], asset?.name || '参考图', { type: blob.type || 'image/png' });
    }
    if (!(file instanceof File)) throw new Error('参考图地址已失效，请重新上传');
    if (session !== getAuthSessionGeneration()) throw new DOMException('登录状态已变化','AbortError');
    return uploadCanvasAsset(file, 'image', { projectId, canvasId });
  })();
  uploads.set(key, pending);
  const release = () => uploads.delete(key);
  pending.then(release, release);
  return pending;
}

const MEDIA_TYPES = new Set(['image','video','audio']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function firstValue(value, keys) {
  return keys.map((key) => value?.[key]).find((item) => item !== undefined && item !== null && item !== '') || null;
}

export function normalizeCanvasUploadedAsset(result, file, assetType) {
  const item = result?.asset || result?.image || result?.video || result?.audio || result;
  const assetId = firstValue(item, ['asset_id', 'assetId']) || firstValue(result, ['asset_id', 'assetId'])
    || firstValue(item, ['id']) || firstValue(result, ['id']);
  const url = firstValue(item, ['original_url', 'originalUrl', 'file_url', 'fileUrl'])
    || firstValue(result, ['original_url', 'originalUrl', 'file_url', 'fileUrl'])
    || firstValue(result, ['uploaded_url', 'uploadedUrl'])
    || firstValue(item, ['original_url', 'originalUrl', 'file_url', 'fileUrl', 'uploaded_url', 'uploadedUrl', 'url'])
    || firstValue(result, ['file_url', 'fileUrl', 'url']);
  if (typeof assetId !== 'string' || !UUID.test(assetId)) throw new Error('上传响应未提供合法的永久素材编号，不能保存画布');
  if (!isManagedImageUrl(url)) throw new Error('上传成功但服务端没有返回有效素材地址');
  return {
    ...item,
    asset_id: assetId,
    asset_type: assetType,
    name: item?.name || file.name,
    url,
    persistentUrl: url,
    originalUrl: url,
    previewUrl: firstValue(item, ['preview_url', 'previewUrl', 'thumbnail_url', 'thumbnailUrl']) || url,
    source: 'local-upload',
    uploadStatus: 'ready',
    uploadError: null,
  };
}

/** 先确认本人上传的原件，保存画布文档时建立画布持有。 */
export async function uploadCanvasAsset(file, assetType, { signal, projectId, canvasId } = {}) {
  if (!MEDIA_TYPES.has(assetType)) throw new Error(`不支持上传的画布资产类型：${assetType}`);
  if (projectId != null && (typeof projectId !== 'string' || !UUID.test(projectId))) {
    throw new Error('当前项目不是正式后端项目，不能上传永久素材；不会改存为个人素材');
  }
  const session = getAuthSessionGeneration();
  signal?.throwIfAborted();
  const uploaded = await apiUploadMediaAsset(file, { signal, ...(canvasId === undefined ? {} : { canvasId }) });
  signal?.throwIfAborted();
  if (session !== getAuthSessionGeneration()) throw new DOMException('登录状态已变化', 'AbortError');
  const item = uploaded?.asset || uploaded;
  const assetId = item?.assetId || item?.asset_id || uploaded?.assetId;
  if (!assetId || !UUID.test(assetId) || (item.status && !['ready','completed'].includes(item.status))) {
    throw new Error('画布素材上传尚未确认');
  }
  const mime = item.contentType || item.content_type;
  if (mime && !mime.startsWith(assetType + '/')) throw new Error('上传结果与当前节点类型不符');
  const originalUrl = item.originalUrl || item.original_url || item.playbackUrl || item.downloadUrl || item.url;
  const previewUrl = item.previewUrl || item.preview_url || item.playbackUrl || originalUrl;
  return normalizeCanvasUploadedAsset({ ...item, assetId, originalUrl, previewUrl }, file, assetType);
}
