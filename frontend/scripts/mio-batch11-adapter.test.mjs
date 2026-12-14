import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/api/StoryboardV1Adapter.js', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replaceAll('export ', '');
const shot = { id:'s', projectId:'p', episodeId:'e', setId:'set', revision:3, shotNumber:7, durationSeconds:4, description:'旧', creationForm:{ references:[] } };
function setup(request = async () => ({}), snapshot = { set:{id:'set'}, shots:[shot] }, readCandidates = async()=>({revision:3,items:[{id:'c',assetId:'a',shotId:'s',mediaType:'image'}],finalVideoCandidateId:'v'})) {
 const calls=[];let generation=1;
 const env={requestJson:async(...args)=>{calls.push(args);return request(...args);},getAuthSessionGeneration:()=>generation,assertAuthSessionGeneration:value=>{if(value!==generation)throw new Error('会话已切换');},
 runProjectWrite:async(_s,_i,execute)=>execute({requestId:'stable'},()=>{}),readStoryboardVersion:async()=>snapshot,readShotCandidates:readCandidates,
 apiResolveMediaAssets:async({assetIds})=>({assets:assetIds.map(assetId=>({assetId,available:true,originalUrl:'https://media/'+assetId}))}),apiUploadMediaAsset(){},apiResolveMediaDownload(){},copyDramaShotWithCandidates(){}};
 const api=new Function(...Object.keys(env),source+';return {storyboardFields,listStoryboardV1,updateStoryboardV1,reorderStoryboardV1,finalStoryboardV1};')(...Object.values(env));
 return{api,calls,switchUser:()=>generation++};
}
test('字段映射保留空文本、对白清空和独立首尾帧，引用只传资产编号',()=>{
 const {api}=setup();const fields=api.storyboardFields({content:'',dialogues_json:[],gen_params:{creation_form:{video:{prompt:'',frame_prompt:'',refFirstFrame:{assetId:'first'},refLastFrame:null,refImages:[{assetId:'ref',type:'image'}],refVideos:[{assetId:'video',type:'video/mp4'}]}}},video_frame_prompt:''});
 assert.equal(fields.description,'');assert.deepEqual(fields.dialogues,[]);
 assert.equal(fields.creationForm.firstFrameAssetId,'first');assert.equal(fields.creationForm.lastFrameAssetId,null);
 assert.equal(fields.creationForm.videoFramePrompt,'');assert.equal(fields.creationForm.references.length,2);
 assert.equal(JSON.stringify(fields).includes('https:'),false);
 assert.throws(()=>api.storyboardFields({reference_images:[{url:'https://image'}]}),/资产编号/);
});
test('旧3秒镜头未改时长时不重写，改成不合法时长明确拒绝',()=>{
 const {api}=setup();assert.equal(api.storyboardFields({duration:3},{durationSeconds:3}).durationSeconds,undefined);
 assert.throws(()=>api.storyboardFields({duration:3},{durationSeconds:4}),/4到15/);
});
test('保存不把页面展示镜号覆盖独立镜号，清空描述确实提交',async()=>{
 const h=setup(async()=>({...shot,revision:4,description:''}));
 await h.api.listStoryboardV1('p',{episode_id:'e'});await h.api.updateStoryboardV1('p','s',{shot_number:1,content:''});
 assert.equal(h.calls[0][1].body.description,'');assert.equal(h.calls[0][1].body.shotNumber,undefined);assert.equal(h.calls[0][1].body.baseRevision,3);
});
test('可见部分排序保留未加载镜头，提交完整排列',async()=>{
 const shots=[shot,{...shot,id:'b'},{...shot,id:'c'}];
 const h=setup(async()=>({set:{id:'set'},shots}),{set:{id:'set',revision:8},shots});
 await h.api.reorderStoryboardV1('p','e',['b','s']);
 assert.deepEqual(h.calls[0][1].body.shotIds,['b','s','c']);assert.equal(h.calls[0][1].body.baseRevision,8);
});
test('图片视频直接切换只提交一次PUT并回读唯一新定稿',async()=>{
 for(const mediaType of ['image','video']) {
  let committed=false;
  const candidate={id:'c',assetId:'a',shotId:'s',mediaType};
  const h=setup(async(_url,options)=>{
   assert.equal(options.method,'PUT');assert.equal(options.body.baseRevision,3);assert.equal(options.body.mediaType,mediaType);
   committed=true;return{shotId:'s',mediaType,candidateId:'c',revision:4};
  },undefined,async()=>({revision:committed?4:3,items:[candidate],
   finalImageCandidateId:committed?(mediaType==='image'?'c':null):(mediaType==='video'?'old':null),
   finalVideoCandidateId:committed?(mediaType==='video'?'c':null):(mediaType==='image'?'old':null)}));
  const result=await h.api.finalStoryboardV1('p','s','c',true);
  assert.equal(result.is_finalized,true);assert.equal(h.calls.length,1);
 }
});
test('取消只发指定类型DELETE且冲突不重发',async()=>{
 const h=setup(async(_url,options)=>{assert.equal(options.method,'DELETE');assert.equal(options.body.candidateId,undefined);throw Object.assign(new Error('版本冲突'),{status:409});});
 await assert.rejects(h.api.finalStoryboardV1('p','s','c',false),/版本冲突/);assert.equal(h.calls.length,1);
});
