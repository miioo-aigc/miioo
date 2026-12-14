import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source=readFileSync(new URL('../src/api/SubjectGeneration.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replaceAll('export ','');
function setup(request, extra={}) {
 const record={requestId:'stable'}, calls=[];
 const env={requestJson:async(...args)=>{calls.push(args);return request(...args);},
 runProjectWrite:async(_s,_i,execute)=>execute(record,()=>{}),readProjectWrite:()=>record,
 apiListModels:async()=>[{modelRef:'ref',model_id:'old'}],readSubjectRecord:async()=>({revision:4,displayPrompt:'已存'}),
 updateSubjectRecord:async()=>({revision:5}),readSubjectCandidates:async()=>({items:[{id:'candidate',assetId:'asset',taskId:'task',image_url:'/image'},{id:'other',taskId:'another'}]}),...extra};
 return {record,calls,api:new Function(...Object.keys(env),source+';return {generateSubject,readSubjectGenerationTask};')(...Object.values(env))};
}
test('生成冻结模型引用、修订与参数，未知受理原参重放且不发送提示词或参考URL',async()=>{
 let fail=true;const h=setup(async()=>{if(fail)throw new Error('断网');return{id:'task',projectId:'p',state:'pending'};});
 const input={model:'old',prompt:'新词',ratio:'16:9',size:'2K',generation_mode:'three_view',reference_images:['/ref']};
 await assert.rejects(h.api.generateSubject('p','s',input));fail=false;await h.api.generateSubject('p','s',input);
 assert.deepEqual(h.calls[0][1].body,h.calls[1][1].body);
 assert.deepEqual(h.calls[0][1].body,{requestId:'stable',baseRevision:5,modelRef:'ref',generationMode:'three_view',parameters:{size:'2K',aspect_ratio:'16:9'}});
});
test('原任务查询只接受回执中的候选且校验任务血缘',async()=>{
 const h=setup(async()=>({id:'task',projectId:'p',state:'succeeded',output:[{subjectId:'s',candidateIds:['candidate','other']}]}));
 const result=await h.api.readSubjectGenerationTask('p','task');assert.equal(result.status,'completed');assert.equal(result.results.length,1);assert.equal(result.results[0].id,'candidate');
 assert.equal(h.calls.length,1);assert.equal(h.calls[0][1],undefined);
});
test('未知任务保留可恢复状态，明确失败带终态，跨项目回执拒绝',async()=>{
 for(const state of ['unknown','failed','conflicted']) {
  const h=setup(async()=>({id:'task',projectId:'p',state,errorCode:'FAILED'}));
  await assert.rejects(h.api.readSubjectGenerationTask('p','task'),error=>state==='unknown'?error.code==='TASK_UNKNOWN':error.taskTerminal===true);
 }
 await assert.rejects(setup(async()=>({id:'task',projectId:'other',state:'pending'})).api.readSubjectGenerationTask('p','task'));
});
