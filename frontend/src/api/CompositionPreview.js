import { authFetch } from './request';
import { throwResponseError } from './error';
import { displayRatio } from '../utils/CompositionTransform';
import { readCompositionAsset } from './CompositionAssets';
const BASE = import.meta.env.VITE_API_BASE_URL || '';

export async function apiCompositionPreview(assetId, { signal, create = false, projectId } = {}) {
  if(projectId){
    let asset;
    try { asset=await readCompositionAsset(projectId,assetId,{signal}); } catch(error) {
      if(error.name === 'AbortError' || (error.status && ![404].includes(error.status))) throw error;
      asset=await readCompositionAsset(null,assetId,{signal});
    }
    if(!asset.contentType?.startsWith('video/')) throw new Error('预览素材不是视频');
    const geometry={width:asset.width,height:asset.height,display_aspect_ratio:{num:asset.width,den:asset.height}};
    const url=asset.preview_video_url || asset.original_url || asset.file_url;
    return {asset_id:assetId,asset_type:'video',source_version:assetId,source:geometry,
      preview:{...geometry,status:url?'ready':'failed',url,error:url?null:{message:'视频播放地址不可用'}}};
  }
  const response = await authFetch(`${BASE}/api/assets/${encodeURIComponent(assetId)}/composition-preview`, {
    method: create ? 'POST' : 'GET', signal,
    ...(create ? { headers: { 'Content-Type': 'application/json' }, body: '{}' } : {}),
  });
  if (!response.ok) await throwResponseError(response, '预览视频暂不可用');
  const data = await response.json();
  if (String(data.asset_id) !== String(assetId) || data.asset_type !== 'video' || !data.source_version || !displayRatio(data.source)) {
    throw new Error('预览元数据无效');
  }
  const preview = data.preview;
  if (!['pending', 'processing', 'ready', 'failed'].includes(preview?.status)) throw new Error('预览状态无效');
  if (preview.status === 'ready' && (!preview.url || !displayRatio(preview)
    || Math.abs(displayRatio(preview) / displayRatio(data.source) - 1) > 0.000001)) {
    throw new Error('预览视频与原视频显示比例不一致');
  }
  return data;
}
