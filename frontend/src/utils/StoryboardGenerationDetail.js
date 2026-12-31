/** 仅匹配当前镜头的真实历史，不使用当前创作配置。 */
export function findCandidateHistory(candidate, items) {
  const assetId = candidate.assetId || candidate.asset_id;
  if (!assetId) return null;
  const matches = items.filter(item => item.assetId === assetId
    && item.mediaType === (candidate.mediaType || candidate.media_type)
    && (candidate.outputIndex == null || item.outputIndex === candidate.outputIndex));
  // 候选是领域任务编号，历史是原生任务编号，不能直接比较 taskId。
  return matches.length === 1 ? matches[0] : null;
}

export function historyReferenceAssets(snapshot = {}) {
  const p = snapshot?.parameters || {};
  return [
    ...(Array.isArray(p.imageAssetIds) ? p.imageAssetIds.map(assetId => ({ assetId, mediaType: 'image' })) : []),
    ...(Array.isArray(p.references) ? p.references.filter(ref => ref.assetId || ref.materialId) : []),
    ...(p.firstFrameAssetId ? [{ assetId: p.firstFrameAssetId, mediaType: 'image', role: 'first_frame' }] : []),
    ...(p.lastFrameAssetId ? [{ assetId: p.lastFrameAssetId, mediaType: 'image', role: 'last_frame' }] : []),
  ];
}

export function applyCandidateHistory(candidate, history, assets = []) {
  if (!history) return candidate;
  const snapshot = history.sourceSnapshot || {};
  const p = snapshot.parameters || {};
  const params = {};
  for (const key of ['resolution', 'size', 'ratio', 'aspect_ratio', 'generateAudio']) {
    if (p[key] != null) params[key === 'generateAudio' ? 'generate_audio' : key] = p[key];
  }
  const model = snapshot.modelName || snapshot.modelRef || snapshot.modelId;
  if (model) params.model = model;
  if (p.durationSeconds != null) params.duration = p.durationSeconds;
  if (p.mode) params.reference_mode = p.mode;
  const key = item => item.materialId ? 'material:' + item.materialId : item.assetId;
  const byId = new Map(assets.filter(item => item.available).map(item => [key(item), item]));
  const bindings = historyReferenceAssets(snapshot).flatMap(ref => {
    const asset = byId.get(key(ref));
    return asset?.originalUrl ? [{ ...ref, url: asset.originalUrl,
      role: ref.role || 'reference_image', media_type: ref.mediaType || asset.mediaType,
      thumbnail_url: asset.thumbnailUrl, poster_url: asset.posterUrl }] : [];
  });
  return { ...candidate, historyId: history.historyId,
    ...(history.completedAt ? { created_at: history.completedAt } : {}),
    metadata: { ...(candidate.metadata || {}), gen_params: params, asset_bindings: bindings },
  };
}
