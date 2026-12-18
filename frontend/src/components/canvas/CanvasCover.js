export function canvasCoverChange(project) {
  const { coverCandidates, coverVersion, coverSourceId, coverAssetId } = project;
  if (!Number.isSafeInteger(coverVersion) || coverVersion < 0 || !Array.isArray(coverCandidates)) return null;
  let latest = null;
  for (const candidate of coverCandidates) {
    // 不完整的快照不能用来推断删除，也不能让较早完成的图片抢先覆盖视频。
    if (!candidate?.sourceId || !['image', 'video'].includes(candidate.mediaType)
      || !Number.isFinite(Date.parse(candidate.completedAt))) return null;
    if (!latest || Date.parse(candidate.completedAt) > Date.parse(latest.completedAt)
      || (Date.parse(candidate.completedAt) === Date.parse(latest.completedAt) && candidate.sourceId > latest.sourceId)) {
      latest = candidate;
    }
  }
  const asset = latest?.mediaType === 'video' ? latest.firstFrameAssetId : latest?.assetId;
  if (latest && !asset) return null;
  if ((coverSourceId ?? null) === (latest?.sourceId ?? null) && (coverAssetId ?? null) === (asset ?? null)) return null;
  return { expectedCoverVersion: coverVersion, coverAssetId: asset ?? null,
    coverSourceId: latest?.sourceId ?? null, coverSourceCompletedAt: latest?.completedAt ?? null };
}
