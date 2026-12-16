import { apiResolveMediaAssets } from './MediaAssets';
import { getAuthSessionGeneration, assertAuthSessionGeneration } from './request';
export async function readCompositionAssets(projectId, ids, { signal } = {}) {
  const generation=getAuthSessionGeneration();
  const unique=[...new Set(ids.filter(Boolean))],assets=[];
  for(let offset=0;offset<unique.length;offset+=100){
    const result=await apiResolveMediaAssets({...(projectId?{dramaProjectId:projectId}:{}),assetIds:unique.slice(offset,offset+100)},{signal});
    assertAuthSessionGeneration(generation);
    for(const item of result.assets || [])if(item.available&&item.originalUrl){
      const type=item.contentType?.startsWith('video/')?'video':item.contentType?.startsWith('audio/')?'audio':'image';
      assets.push({...item,id:item.assetId,asset_type:type,type,file_url:item.originalUrl,original_url:item.originalUrl,
        download_url:item.originalUrl,thumbnail_url:item.thumbnailUrl,poster_url:item.posterUrl,
        preview_video_url:item.previewVideoUrl,duration:item.durationSeconds,name:'',metadata_json:{}});
    }
  }return assets;
}
export async function readCompositionAsset(projectId,id,options) {
  const result=(await readCompositionAssets(projectId,[id],options))[0];
  if(!result)throw new Error('工程素材暂不可用，请检查项目授权');return result;
}
