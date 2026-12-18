import { rememberSubjectSnapshot } from '../src/utils/SubjectHistorySnapshot.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/api/DramaSubjects.js', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replaceAll('export ', '');
function setup(request) {
 const calls=[];
 const env={ rememberSubjectSnapshot, requestJson:async(...args)=>{calls.push(args);return request(...args);},getAuthSessionUserId:()=> 'owner',readSubjectGenerationPreferences:()=>({}),saveSubjectGenerationPreferences(){},getAuthSessionGeneration:()=>1, assertAuthSessionGeneration(){},
 createProjectResource(){throw new Error('未注入');},apiResolveMediaAssets:async({assetIds})=>({assets:assetIds.map(assetId=>({assetId,available:true,originalUrl:'https://media/'+assetId}))})};
 return {calls,api:new Function(...Object.keys(env),source+';return {readSubjectList,readSubjectEditor,readSubjectCandidates,writeSubjectMedia,updateSubjectRecord,setSubjectPrimaryByCandidate};')(...Object.values(env))};
}
const subject={id:'s',projectId:'p',kind:'character',name:'角色',description:'描述',displayPrompt:'提示',revision:4,primaryCandidateId:'c',references:[{assetId:'ref',primary:true}]};
const candidates={revision:4,primaryCandidateId:'c',items:[{id:'c',assetId:'image',subjectId:'s',source:'generated'}]};
test('主体详情保持候选身份、稳定资产身份和独立参考图',async()=>{
 const h=setup(async url=>url.endsWith('/candidates')?candidates:subject);
 const detail=await h.api.readSubjectEditor('p','s');
 assert.equal(detail.prompt,'提示');assert.equal(detail.primary_image.id,'c');assert.equal(detail.primary_image.assetId,'image');
 assert.equal(detail.candidate_images.length,1);assert.equal(detail.reference_images[0].id,'ref');
 assert.equal(detail.primary_image.image_url,'https://media/image');
});
test('不同修订的候选和主体不能拼成可编辑快照',async()=>{
 const h=setup(async url=>url.endsWith('/candidates')?{...candidates,revision:5}:subject);
 await assert.rejects(h.api.readSubjectEditor('p','s'),/主体内容已变化/);
});
test('列表使用kind和episodeId，只有定稿候选可作封面',async()=>{
 const h=setup(async url=>url.endsWith('/candidates')?candidates:{items:[subject]});
 const list=await h.api.readSubjectList('p',{type:'character',episode_id:'e'});
 assert.match(h.calls[0][0],/kind=character&episodeId=e/);assert.equal(list[0].primary_image_url,'https://media/image');
});
test('主体归属错误、损坏列表必须报错',async()=>{
 await assert.rejects(setup(async()=>({items:[{...subject,projectId:'other'}]})).api.readSubjectList('p'));
 await assert.rejects(setup(async()=>({})).api.readSubjectList('p'));
});

test('配置组只保存生成模式，不提交模型比例分辨率',async()=>{
 const h=setup(async(_url,options)=>options?.method?{...subject,revision:5,generationMode:options.body.generationMode}:subject);
 await h.api.updateSubjectRecord('p','s',{name:'新名',gen_config:{model:'m',ratio:'16:9',resolution:'2K',generation_mode:'three_view'}});
 assert.deepEqual(h.calls.at(-1)[1].body,{baseRevision:4,name:'新名',generationMode:'three_view'});
});
test('仅本次选项不发保存请求，未知字段仍拒绝',async()=>{
 const h=setup(async()=>subject);
 assert.equal((await h.api.updateSubjectRecord('p','s',{gen_config:{model:'m',ratio:'16:9'}})).localOptionsOnly,true);
 assert.equal(h.calls.length,0);
 await assert.rejects(h.api.updateSubjectRecord('p','s',{gen_config:{unknown:'x'}}));
});

test('自动定稿按原任务候选身份写入，不依赖签名地址',async()=>{
 const h=setup(async(url,options)=>options?.method==='PUT'?{revision:5}:({...candidates,primaryCandidateId:null}));
 await h.api.setSubjectPrimaryByCandidate('p','s','c');
 const write=h.calls.find(call=>call[1]?.method==='PUT');
 assert.equal(write[1].body.candidateId,'c');assert.equal(write[1].body.baseRevision,4);
 await assert.rejects(h.api.setSubjectPrimaryByCandidate('p','s','missing'),/原任务候选已不存在/);
});
