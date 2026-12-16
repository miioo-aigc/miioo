import { compositionAssetCoverUrls } from './CompositionAssetCover';
import { compositionMediaSource } from './CompositionMediaSource';
import { normalizeImageUrl } from './imageUrl';

/** 素材箱本地上传与资产库选择共用的视图适配，不修改原件身份。 */
export function normalizeCompositionImportedAsset(raw, file, sourceType) {
  const asset = raw?.asset || raw?.data || raw;
  const type = asset?.asset_type || asset?.type || sourceType;
  const covers = compositionAssetCoverUrls({ ...asset, asset_type: type });
  const source = compositionMediaSource({ ...asset, asset_type: type });
  return {
    ...asset,
    manuallyAdded: true,
    id: asset?.assetId || asset?.asset_id || asset?.id,
    asset_type: type,
    name: asset?.name || file?.name || '未命名素材',
    fileUrl: source,
    videoUrl: type === 'video' ? source : null,
    url: normalizeImageUrl(asset?.thumbnail_url || asset?.thumbnailUrl || asset?.poster_url
      || (type === 'image' ? asset?.file_url || asset?.url : null)),
    thumbnailUrl: covers[0] || null,
    coverUrls: covers,
    posterUrl: normalizeImageUrl(asset?.poster_url || asset?.posterUrl),
    duration: asset?.duration ?? asset?.metadata_json?.duration ?? null,
  };
}
