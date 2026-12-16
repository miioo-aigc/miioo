import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite } from './projectWriteJournal.js';
import { compositionFromV1, compositionFieldsToV1 } from '../utils/CompositionV1Adapter.js';
const root = id => '/api/v1/drama-compositions/' + encodeURIComponent(id);
const episodeRoot = id => '/api/v1/drama-episodes/' + encodeURIComponent(id) + '/compositions';
const snapshots = new Map();
const lanes = new Map();
const key = id => getAuthSessionGeneration() + ':' + id;
function remember(raw, projectId, episodeId) {
  if (!raw?.id || raw.projectId !== projectId || (episodeId && raw.episodeId !== episodeId) || !Number.isSafeInteger(raw.revision)) throw new Error('剪辑草稿身份或修订异常');
  const view = compositionFromV1(raw); snapshots.set(key(raw.id),view); return view;
}
export async function listCompositionV1(projectId,episodeId) {
  if(!projectId||!episodeId)throw new Error('请从当前分集进入剪辑');
  const generation=getAuthSessionGeneration();
  const response=await requestJson(episodeRoot(episodeId));assertAuthSessionGeneration(generation);
  if(!Array.isArray(response?.items))throw new Error('草稿列表响应异常');
  return response.items.map(item=>remember(item,projectId,episodeId));
}
export async function readCompositionV1(projectId,id) {
  const generation=getAuthSessionGeneration();const raw=await requestJson(root(id));assertAuthSessionGeneration(generation);return remember(raw,projectId);
}
function serial(id,execute) {
  const scope=key(id),generation=getAuthSessionGeneration();
  const task=(lanes.get(scope)||Promise.resolve()).catch(()=>{}).then(()=>{assertAuthSessionGeneration(generation);return execute();});
  lanes.set(scope,task);task.finally(()=>{if(lanes.get(scope)===task)lanes.delete(scope);}).catch(()=>{});return task;
}
export async function updateCompositionV1(projectId,id,opts) {
  return serial(id,()=>runProjectWrite('composition-save:'+id,opts,async(record,save)=>{
    if(!record.body){const previous=snapshots.get(key(id))||await readCompositionV1(projectId,id);
      record.body={requestId:record.requestId,baseRevision:opts.baseRevision ?? previous.revision,...compositionFieldsToV1(opts,previous)};save();}
    const generation=getAuthSessionGeneration();
    const result=await requestJson(root(id),{method:'PATCH',body:record.body});assertAuthSessionGeneration(generation);
    return remember(result,projectId);
  }));
}
export async function createCompositionV1(projectId,opts) {
  if(!opts.episodeId)throw new Error('请先选择分集');
  return runProjectWrite('composition-create:'+projectId+':'+opts.episodeId,opts,async(record,save)=>{
    const generation=getAuthSessionGeneration();
    if(!record.created){record.created=await requestJson(episodeRoot(opts.episodeId),{method:'POST',body:{requestId:record.requestId,name:opts.name??'',
      ...(opts.resolution?{resolution:opts.resolution}:{}),...(opts.aspectRatio?{aspectRatio:opts.aspectRatio}:{})}});record.operation=record.created.id;save();}
    assertAuthSessionGeneration(generation);
    let draft=remember(record.created,projectId,opts.episodeId);
    const extra=Object.fromEntries(['timeline','libraryAssetIds','trackSettings','subtitleStyle'].filter(field=>Object.hasOwn(opts,field)).map(field=>[field,opts[field]]));
    if(Object.keys(extra).length){
      if(!record.initBody){record.initBody={requestId:crypto.randomUUID(),baseRevision:draft.revision,...compositionFieldsToV1(extra,draft)};save();}
      const initialized=await requestJson(root(draft.id),{method:'PATCH',body:record.initBody});assertAuthSessionGeneration(generation);
      draft=remember(initialized,projectId,opts.episodeId);
    }return draft;
  });
}
export async function copyCompositionV1(projectId,id,name) {
  return serial(id,()=>runProjectWrite('composition-copy:'+id,{name},async(record,save)=>{
    if(!record.body){const previous=snapshots.get(key(id))||await readCompositionV1(projectId,id);record.body={requestId:record.requestId,baseRevision:previous.revision,name};save();}
    const generation=getAuthSessionGeneration();
    const result=await requestJson(root(id)+'/copies',{method:'POST',body:record.body});assertAuthSessionGeneration(generation);
    return remember(result,projectId);
  }));
}
export async function deleteCompositionV1(projectId,id) {
  return serial(id,()=>runProjectWrite('composition-delete:'+id,{projectId,id},async(record,save)=>{
    if(!record.body){const previous=snapshots.get(key(id))||await readCompositionV1(projectId,id);record.body={requestId:record.requestId,baseRevision:previous.revision};save();}
    const generation=getAuthSessionGeneration();
    const result=await requestJson(root(id),{method:'DELETE',body:record.body});assertAuthSessionGeneration(generation);
    if(result?.id!==id||result.deleted!==true)throw new Error('删除结果尚未确认');snapshots.delete(key(id));return result;
  }));
}
