import { mediaReferenceIds } from '../utils/mediaReferenceIds.js';
import { apiResolveMediaAssets } from './MediaAssets.js';
import { getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';

/** 签名按资产和认证素材各自去重。一个输入可以同时承担多个用途，展示仍按原始槽位展开。 */
export async function resolveDramaReferences(projectId, references, { signal } = {}) {
  const generation = getAuthSessionGeneration();
  const ids = mediaReferenceIds(references);
  const response = await apiResolveMediaAssets({ dramaProjectId: projectId, ...ids }, { signal });
  assertAuthSessionGeneration(generation);
  if (!Array.isArray(response?.assets) || (ids.materialIds.length && !Array.isArray(response.materials))) {
    throw new Error('项目参考素材响应异常');
  }
  const assets = new Map(response.assets.map(item => [item.assetId, item]));
  const materials = new Map(response.materials?.map(item => [item.materialId, item]));
  return references.flatMap(ref => {
    const item = ref.materialId ? materials.get(ref.materialId) : assets.get(ref.assetId);
    if (item?.available !== true) return [];
    const mediaType = ref.mediaType || item.contentType?.split('/')[0] || 'image';
    const { originalUrl, thumbnailUrl, posterUrl, previewVideoUrl, filename, size, previewUnavailable } = item;
    const url = mediaType === 'video' ? previewVideoUrl || originalUrl : originalUrl;
    return [{ ...ref, mediaType, url, originalUrl, thumbnailUrl, posterUrl, previewVideoUrl, filename, size, previewUnavailable }];
  });
}
