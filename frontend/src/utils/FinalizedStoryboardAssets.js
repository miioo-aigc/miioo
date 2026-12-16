import { apiGetStoryboards, apiListStoryboardMediaCandidates } from '../api/storyboard';
import { normalizeImageUrl } from './imageUrl';
import { readCompositionAssets } from '../api/CompositionAssets';
import { compositionAssetCoverUrls } from './CompositionAssetCover';
import { compositionMediaSource } from './CompositionMediaSource';

function mediaKey(type, url) {
  if (!url) return null;
  const normalized = normalizeImageUrl(url);
  const path = normalized.replace(/^https?:\/\/[^/]+(?=\/uploads\/)/i, '');
  return `${type}:${path}`;
}

export async function resolveFinalizedStoryboardAssets(projectId, finalized) {
  const ids=finalized.map(({media})=>media.assetId || media.asset_id).filter(Boolean);
  const resolved=await readCompositionAssets(projectId,ids);
  const byId=new Map(resolved.map(item=>[item.id,item]));
  const assets=finalized.flatMap(({media,shot})=>{const item=byId.get(media.assetId || media.asset_id);return item?[{...item,name:media.name || `分镜${shot.shot_number}定稿素材`,metadata_json:{storyboard_id:shot.id,shot_number:shot.shot_number},duration:item.duration ?? media.duration}]:[];});
  return {assets,unavailable:finalized.length-assets.length};
}

export function finalizedMediaToAsset({ media, shot }) {
  const assetId = media.assetId ?? media.asset_id ?? media.metadata?.asset_id ?? media.metadata?.assetId;
  const source = compositionMediaSource(media);
  if (!assetId || !source) return null;
  return {
    id: assetId,
    asset_type: media.mediaType ?? media.media_type,
    name: media.name || `分镜${shot.shot_number ?? shot.sort_order ?? ''}定稿素材`,
    file_url: source,
    thumbnail_url: compositionAssetCoverUrls(media)[0] || null,
    coverUrls: compositionAssetCoverUrls(media),
    poster_url: media.posterUrl ?? media.poster_url,
    download_url: media.downloadUrl ?? media.download_url,
    duration: media.duration ?? media.metadata?.duration,
    ratio: media.ratio,
    resolution: media.resolution,
    metadata_json: { ...media.metadata, storyboard_id: shot.id, shot_number: shot.shot_number, storyboard_media_url: media.url },
  };
}

export async function getMissingCompositionAssets(timeline, availableAssets, libraryAssetIds = [], projectId) {
 const present=new Set(availableAssets.map(item=>item.id));
 const missing=[...libraryAssetIds,...(timeline || []).map(item=>item.clip_id)].filter(id=>id&&!present.has(id));
 return (await readCompositionAssets(projectId,missing)).map(item=>({...item,manuallyAdded:true}));
}

export async function getFinalizedStoryboardMedia(projectId, episodeId) {
  const storyboards = await apiGetStoryboards(projectId, { episode_id: episodeId });
  const finalized = [];
  for (let start = 0; start < storyboards.length; start += 6) {
    const batch = await Promise.all(storyboards.slice(start, start + 6).map(async (shot) => {
      const candidates = await apiListStoryboardMediaCandidates(projectId, shot.id);
      return candidates.filter((media) => media.isFinalized === true || media.is_finalized === true)
        .map((media) => ({ media, shot }));
    }));
    finalized.push(...batch.flat());
  }
  return finalized;
}

export function selectFinalizedStoryboardAssets(assets, finalized, episodeId) {
  const assetIds = new Set();
  const mediaUrls = new Set();
  finalized.forEach(({ media, shot }) => {
    if (episodeId && String(shot.episode_id ?? shot.episodeId) !== String(episodeId)) return;
    const assetId = media.assetId ?? media.asset_id ?? media.metadata?.asset_id ?? media.metadata?.assetId;
    if (assetId) assetIds.add(String(assetId));
    if (media.url) mediaUrls.add(mediaKey(media.mediaType ?? media.media_type, media.url));
  });
  return assets.filter((asset) => asset.manuallyAdded || assetIds.has(String(asset.id))
    || mediaUrls.has(mediaKey(asset.asset_type, asset.storyboardMediaUrl || asset.fileUrl)));
}
