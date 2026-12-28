import { collectCanvasResultAssetIds } from './CanvasNodeResults.js';
import { readCanvasResultDocument } from './CanvasResultDocument.js';
import { normalizeCanvasLiveMaterialAvailability } from './CanvasLiveMaterialAvailability.js';

function mediaUrl(value, normalizeMediaUrl) {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const candidate = value.trim();
  try {
    const parsed = new URL(candidate, 'https://canvas.invalid/');
    if (!['http:', 'https:'].includes(parsed.protocol) || candidate.startsWith('//') || candidate.includes('\\')) return undefined;
    // 相对路径从服务根目录恢复，不能跟随当前画布路由。
    const absolute = /^[a-z][a-z0-9+.-]*:/i.test(candidate);
    return normalizeMediaUrl(absolute ? candidate : `${parsed.pathname}${parsed.search}${parsed.hash}`);
  } catch {
    return undefined;
  }
}

/** 媒体地址只在加载后注入运行态，保存时由文档适配器剥离。 */
export async function resolveCanvasDocumentAssets(canvasId, nodes, resolve, { signal, normalizeMediaUrl = (value) => value } = {}) {
  const histories = nodes.map((node) => {
    const state = readCanvasResultDocument(node.type, node.data);
    return state === undefined ? null : collectCanvasResultAssetIds(state);
  });
  const ids = [...new Set(nodes.flatMap((node, index) => node.data?.asset?.liveMaterialAssetId ? [] : histories[index] ?? [node.data?.asset?.asset_id]).filter(Boolean))];
  const liveIds = [...new Set(nodes.map(node => node.data?.asset?.liveMaterialAssetId).filter(Boolean))];
  const liveViews = new Map();
  for (let offset = 0; offset < liveIds.length; offset += 180) {
    const batch = liveIds.slice(offset, offset + 180);
    try {
      const response = await resolve(canvasId, [], { signal, liveMaterialAssetIds: batch });
      if (!Array.isArray(response?.live_material_items)) throw new Error('虚拟认证素材解析响应缺少素材列表');
      for (const id of batch) {
        const view = response.live_material_items.find(item => item.live_material_asset_id === id) || {};
        const status = normalizeCanvasLiveMaterialAvailability(view);
        const url = status.canPreview ? mediaUrl(view.preview_url, normalizeMediaUrl) : undefined;
        const ready = Boolean(url && ['image', 'video'].includes(view.media_type));
        liveViews.set(id, { liveMaterialAssetId: id, availability: ready ? 'ready' : status.mediaAvailability,
          groupId: view.group_id, groupType: view.group_type,
          assetRefUrl: status.canGenerate && String(view.asset_ref_url || '').startsWith('asset://') ? view.asset_ref_url : undefined,
          referenceAvailability: status.referenceAvailability, mediaAvailability: ready ? 'ready' : status.mediaAvailability,
          generationAvailability: status.generationAvailability, generationReason: status.generationReason,
          canReference: status.canReference, canPreview: ready, canGenerate: status.canGenerate,
          ...(ready ? { asset_type: view.media_type, name: view.title, url, previewUrl: url,
            originalUrl: mediaUrl(view.original_url, normalizeMediaUrl),
            thumbnailUrl: mediaUrl(view.thumbnail_url, normalizeMediaUrl), posterUrl: mediaUrl(view.poster_url, normalizeMediaUrl) } : {}) });
      }
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error;
      for (const id of batch) {
        const status = normalizeCanvasLiveMaterialAvailability({}, { resolveError: true });
        liveViews.set(id, { liveMaterialAssetId: id, availability: 'unavailable', resolveError: true,
          referenceAvailability: status.referenceAvailability, mediaAvailability: status.mediaAvailability,
          generationAvailability: status.generationAvailability, generationReason: status.generationReason,
          canReference: status.canReference, canPreview: false, canGenerate: false });
      }
    }
  }
  const views = new Map();
  for (let offset = 0; offset < ids.length; offset += 200) {
    const batch = ids.slice(offset, offset + 200);
    const requestedAt = Date.now();
    const response = await resolve(canvasId, batch, { signal });
    if (!Array.isArray(response?.items)) throw new Error('素材解析响应缺少约定的素材列表');
    for (const id of batch) {
      // 部分后端将缺失/无权素材单独放在编号列表中；不可用素材保留身份，不能阻断整张画布。
      const view = response.items.find((item) => item?.asset_id === id)
        || (response.forbidden_ids?.includes(id) ? { asset_id: id, availability: 'forbidden' }
          : response.missing_ids?.includes(id) ? { asset_id: id, availability: 'missing' } : null);
      if (!view || !['ready', 'trashed', 'forbidden', 'missing', 'unavailable'].includes(view.availability)) throw new Error('素材解析响应缺少完整的可用状态');
      const visible = ['ready', 'trashed'].includes(view.availability);
      const url = visible ? [view.playback_url, view.original_url, view.download_url, view.preview_url].map((value) => mediaUrl(value, normalizeMediaUrl)).find(Boolean) : undefined;
      if (visible && !url) throw new Error('画布素材恢复失败：可用素材缺少有效媒体地址，已停止加载以保护原内容');
      // 台词只由素材域提供：解析响应没有该字段时保持省略，行为与补齐前一致。
      const transcript = visible && view.media_type === 'audio' && typeof view.transcript === 'string' ? view.transcript.trim() : '';
      views.set(id, { asset_id: id, asset_type: view.media_type, availability: view.availability,
        ...(visible ? { originalUrl: mediaUrl(view.original_url, normalizeMediaUrl) || mediaUrl(view.download_url, normalizeMediaUrl) } : {}),
        ...(visible ? { name: view.title, url, thumbnailUrl: mediaUrl(view.thumbnail_url, normalizeMediaUrl), previewUrl: mediaUrl(view.preview_url, normalizeMediaUrl), posterUrl: mediaUrl(view.poster_url, normalizeMediaUrl),
          width: view.width, height: view.height, duration_ms: view.duration_ms,
          ...(Number.isFinite(view.expires_in) && view.expires_in >= 0 ? {
            expires_in: view.expires_in, expiresAt: requestedAt + view.expires_in * 1000,
          } : {}),
          ...(transcript ? { transcript } : {}) } : {}) });
    }
  }
  return nodes.map((node, index) => {
    const liveId = node.data?.asset?.liveMaterialAssetId;
    if (liveId) {
      const view = liveViews.get(liveId);
      const ready = view?.availability === 'ready' && view.asset_type === node.type;
      const preserved = { ...view, liveMaterialAssetId: liveId, asset_type: node.type, source: node.data.asset.source };
      return { ...node, data: { ...node.data, assetUnavailable: !ready, assetResolveError: Boolean(view?.resolveError),
        liveMaterialGenerationReason: view?.canGenerate === false ? view.generationReason : '',
        asset: ready ? preserved : { ...preserved, url: undefined, previewUrl: undefined } } };
    }
    const view = views.get(node.data?.asset?.asset_id);
    if (histories[index] && histories[index].some((id) => views.get(id).asset_type !== undefined
      && views.get(id).asset_type !== node.type)) throw new Error('解析素材类型与节点结果类型不一致');
    if (!view && !histories[index]) return node;
    return { ...node, data: { ...node.data,
      ...(histories[index] ? { resultAssetViews: Object.fromEntries(histories[index].map((id) =>
        [id, { ...views.get(id), asset_type: node.type }])) } : {}),
      ...(view ? { asset: { ...view,
        asset_type: view.asset_type || node.data.asset.asset_type, source: node.data.asset.source } } : {}),
    } };
  });
}
