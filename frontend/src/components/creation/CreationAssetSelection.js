export function isSeedanceCertifiedAsset(asset) {
  return Boolean(asset?.materialId || asset?.material_id || asset?.liveMaterialAssetId
    || asset?.isLiveMaterial || asset?.isAigcMaterial || asset?.isSeedanceMaterial || asset?.isSeedanceCertifiedMaterial
    || asset?.is_live_material || asset?.is_aigc_material || asset?.is_seedance_certified_material
    || String(asset?.groupType || asset?.group_type).toUpperCase() === 'AIGC');
}

export function validCreationAssetId(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : undefined;
}

export function publicMediaUrl(...values) {
  return values.find(value => typeof value === 'string' && value.trim() && !/^asset:/i.test(value.trim()))?.trim() || null;
}

export function normalizeSeedanceCertifiedAsset(asset) {
  if (!isSeedanceCertifiedAsset(asset)) return null;
  const materialId = validCreationAssetId(asset.liveMaterialAssetId || asset.materialId || asset.material_id || asset.id);
  const groupType = asset.groupType || asset.group_type;
  const video = /^video/i.test(asset.asset_type || asset.assetType || asset.mediaType || asset.type);
  const sourceUrl = publicMediaUrl(asset.sourceUrl, asset.source_url);
  const fileUrl = publicMediaUrl(asset.fileUrl, asset.file_url);
  const imageUrl = publicMediaUrl(sourceUrl, fileUrl, asset.url, asset.previewUrl, asset.preview_url);
  const videoUrl = video ? publicMediaUrl(asset.mediaUrl, asset.media_url, asset.videoUrl, asset.video_url, sourceUrl, fileUrl, asset.url) : null;
  const posterUrl = video ? publicMediaUrl(asset.posterUrl, asset.poster_url, asset.thumbnailUrl, asset.thumbnail_url,
    asset.coverUrl, asset.cover_url, asset.firstFrameUrl, asset.first_frame_url) : null;
  return {
    isAsset: true, isLiveMaterial: true, isSeedanceMaterial: true, isSeedanceCertifiedMaterial: true,
    isAigcMaterial: Boolean(asset.isAigcMaterial || asset.is_aigc_material || String(groupType).toUpperCase() === 'AIGC'),
    materialId, assetId: materialId, groupId: asset.groupId || asset.group_id, groupType,
    assetRefUrl: asset.assetRefUrl || asset.asset_ref_url, sourceUrl, fileUrl,
    url: video ? videoUrl : imageUrl, videoUrl, posterUrl, previewUrl: video ? posterUrl : imageUrl,
    name: asset.name || '认证素材', type: video ? 'video/mp4' : 'image/jpeg', size: 0,
  };
}
