const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 展示地址和模型引用分离，编号使用本站认证素材主键。 */
export function resolveVideoReferenceUrl(asset) {
  if (!asset) return undefined;
  const certified = asset.assetRefUrl || asset.asset_ref_url;
  if (typeof certified === 'string' && /^asset:\/\/[^\s]+$/.test(certified.trim())) return certified.trim();
  return [asset.originalUrl, asset.original_url, asset.fileUrl, asset.file_url, asset.sourceUrl, asset.source_url, asset.url]
    .find(value => typeof value === 'string' && /^(https?:\/\/|\/(?!\/)|asset:\/\/)/.test(value.trim()))?.trim();
}

export function buildCanvasLiveMaterialPayload(assets = []) {
  const certified = assets.filter(asset => asset?.liveMaterialAssetId);
  if (!certified.length) return null;
  if (certified.some(asset => !UUID.test(asset.liveMaterialAssetId))) throw new Error('认证素材编号无效，请重新添加素材');
  const types = new Set(certified.map(asset => asset.groupType || asset.group_type).filter(Boolean).map(type => type === 'REAL' ? 'LivenessFace' : type));
  if (types.size > 1) throw new Error('不同认证类型的素材暂不能同时提交，请分别生成');
  const type = [...types][0];
  if (type && !['AIGC', 'LivenessFace'].includes(type)) throw new Error('认证素材类型无效，请重新添加素材');
  const groups = new Set(certified.map(asset => asset.groupId || asset.group_id));
  return {
    asset_ids: [...new Set(certified.map(asset => asset.liveMaterialAssetId))],
    ...(groups.size === 1 && [...groups][0] ? { group_id: [...groups][0] } : {}),
    ...(type ? { group_type: type } : {}),
  };
}
