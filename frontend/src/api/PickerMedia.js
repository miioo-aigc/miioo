import { requestJson } from './request.js';
import { apiResolveMediaAssets } from './MediaAssets.js';

function previewFields(preview) {
  return { original_url: preview?.originalUrl, preview_url: preview?.previewVideoUrl || preview?.originalUrl,
    thumbnail_url: preview?.thumbnailUrl || preview?.posterUrl, content_type: preview?.contentType };
}

/** 只供统一选择器读取；资产库写操作仍由后续批次迁移。 */
export async function apiReadPickerPage({ source, type = 'all', folderId, search, cursor, signal } = {}) {
  const query = new URLSearchParams({ limit: '50' });
  if (cursor) query.set('cursor', cursor);
  let path;
  if (source === 'history') {
    if (type !== 'all') query.set('mediaType', type);
    path = '/api/v1/asset-history';
  } else {
    if (search?.trim()) { path = '/api/v1/personal-library/search'; query.set('q', search.trim()); }
    else { path = '/api/v1/personal-library/nodes'; if (folderId) query.set('folderId', folderId); }
  }
  const page = await requestJson(path + '?' + query, { signal });
  if (!Array.isArray(page?.items)) throw new Error('素材列表响应异常');
  const files = source === 'history' ? [] : page.items.filter(item => item.kind === 'item');
  const ids = [...new Set(files.map(item => item.assetId))];
  const resolved = ids.length ? await apiResolveMediaAssets({ assetIds: ids }, { signal }) : { assets: [] };
  const previews = new Map(resolved.assets.map(item => [item.assetId, item]));
  return {
    next_cursor: page.nextCursor,
    // 面包屑组件已绘制根目录，路径中只保留实际文件夹。
    breadcrumb: folderId ? (page.breadcrumbs || [])
      .filter(item => item.folderId != null && item.folderId !== '')
      .map(item => ({ ...item, id: item.folderId })) : [],
    items: page.items.map(item => {
      if (item.kind === 'folder') return { ...item, id: item.folderId, node_type: 'folder' };
      const history = source === 'history';
      const preview = history ? item.preview : previews.get(item.assetId);
      return { ...item, id: history ? item.historyId : item.libraryItemId,
        node_type: 'item', name: history ? item.displayName : item.name, media_type: item.mediaType,
        asset_id: item.assetId, media_id: item.assetId, available: history ? item.available : preview?.available === true,
        media: { id: item.assetId, ...previewFields(preview), content_type: item.contentType || item.mediaType },
      };
    }),
  };
}

export async function apiRefreshPickerSelection(items, { signal } = {}) {
  const ids = [...new Set(items.map(item => item.assetId || item.asset_id).filter(Boolean))];
  if (!ids.length) return items;
  const resolved = await apiResolveMediaAssets({ assetIds: ids }, { signal });
  const byId = new Map(resolved.assets.map(item => [item.assetId, item]));
  return items.map(item => {
    const id = item.assetId || item.asset_id;
    const media = byId.get(id);
    if (!media?.available || !media.originalUrl) throw new Error('所选素材已不可用，请重新选择');
    return { ...item, id, asset_id: id, assetId: id,
      url: media.originalUrl, fullUrl: media.originalUrl, fileUrl: media.originalUrl,
      thumbnail_url: media.thumbnailUrl || media.posterUrl,
    };
  });
}
