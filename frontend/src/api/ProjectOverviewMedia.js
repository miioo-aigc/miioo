import { apiResolveMediaAssets } from './MediaAssets.js';
import { requestJson } from './request.js';

export const OVERVIEW_PAGE_LIMIT = 10;
export async function apiReadOverviewCategory({ projectId, section, episodeId, cursor, signal }) {
  const query = new URLSearchParams({ section, limit: String(OVERVIEW_PAGE_LIMIT) });
  const shots = section === 'storyboards';
  if (shots && episodeId != null) query.set('episodeId', episodeId);
  if (cursor) query.set('cursor', cursor);
  const page = await requestJson(`/api/v1/drama-projects/${encodeURIComponent(projectId)}/overview/media?${query}`, { signal });
  if (!Array.isArray(page?.items) || page.items.length > OVERVIEW_PAGE_LIMIT) throw new Error('资产分页数据异常');
  const sources = page.items.map(item => shots ? item.finalizedMedia : item);
  const assetIds = [...new Set(sources.map(source => source?.assetId).filter(Boolean))];
  const resolved = assetIds.length ? await apiResolveMediaAssets({ assetIds, dramaProjectId: projectId }, { signal }) : { assets: [] };
  const files = new Map(resolved.assets.filter(file => file.available).map(file => [file.assetId, file]));
  const items = page.items.map((item, index) => {
    const source = sources[index];
    const file = files.get(source?.assetId);
    const media = source ? { ...source, projectId, media_type: source.mediaType, original_url: file?.originalUrl,
      poster_url: file?.posterUrl || file?.thumbnailUrl, duration: file?.durationSeconds ?? source.durationMs / 1000 } : null;
    return shots ? { ...item, episode_id: item.episodeId, finalized_media: media } : { ...media, version_name: item.versionName };
  });
  return { items, nextCursor: page.nextCursor };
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
