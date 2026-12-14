import { apiResolveMediaAssets } from './MediaAssets.js';
import { requestJson } from './request.js';

export const OVERVIEW_PAGE_LIMIT = 10;
/** 分类分页契约尚待后端交付；不调用旧接口或完整摘要冒充分页。 */
export async function apiReadOverviewCategory() {
  throw Object.assign(new Error('总览分类分页接口待后端补齐'), { code: 'OVERVIEW_PAGINATION_UNAVAILABLE' });
}

export async function apiRefreshOverviewMedia(media, { signal } = {}) {
  if (!media?.assetId || !media.projectId) throw new Error('项目媒体缺少稳定资产身份');
  const data = await apiResolveMediaAssets({ assetIds: [media.assetId], dramaProjectId: media.projectId }, { signal });
  const asset = data.assets?.find(item => item.assetId === media.assetId && item.available === true);
  if (!asset?.originalUrl) throw new Error('项目媒体暂不可用，请稍后重试');
  return { ...media, url: asset.originalUrl, original_url: asset.originalUrl, poster_url: asset.posterUrl || asset.thumbnailUrl,
    duration: asset.durationSeconds ?? media.duration };
}
export async function apiSaveOverviewMedia(media, targetFolderId, { signal, requestId } = {}) {
  if (media?.resource?.kind !== 'business_reference' || !media.resource.positionId) throw new Error('项目媒体缺少已确认的业务位置');
  return requestJson('/api/v1/personal-library/saves', { method: 'POST', signal,
    body: { requestId: requestId || crypto.randomUUID(), targetFolderId, sources: [media.resource] } });
}
