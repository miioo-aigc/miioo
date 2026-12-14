import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/api/SubjectBatchGeneration.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replaceAll('export ','');
function setup(extra={}) {
 const calls=[],record={requestId:'stable'};
 const env={requestJson:async(url,options)=>{calls.push({url,...options});return options?{id:'task',projectId:'p',state:'pending'}:{id:'p',revision:8};},
 runProjectWrite:async(_s,_i,fn)=>fn(record,()=>{}),apiListModels:async()=>[{model_id:'m',modelRef:'ref'}],getAuthSessionGeneration:()=>1,assertAuthSessionGeneration(){},
 readSubjectGenerationTask:async()=>({state:'succeeded',status:'completed',results:[{subject_id:'a',image_url:'/a'},{subject_id:'b',error:'失败'}]}),...extra};
 return {calls,record,api:new Function(...Object.keys(env),source+';return {submitSubjectBatch,observeSubjectBatch};')(...Object.values(env))};
}
test('批量使用项目修订，稳定模型、筛选和参数映射，禁止超过54项',async()=>{
 const h=setup();await h.api.submitSubjectBatch('p',{subject_ids:['a'],model:'m',only_undrafted:true,ratio:'16:9',resolution:'2K',generation_mode:'single'});
 assert.deepEqual(h.calls.at(-1).body,{requestId:'stable',baseRevision:8,modelRef:'ref',subjectIds:['a'],onlyWithoutPrimary:true,generationMode:'single',parameters:{size:'2K',aspect_ratio:'16:9'}});
 await assert.rejects(h.api.submitSubjectBatch('p',{subject_ids:Array.from({length:55},(_,i)=>String(i))}));
});
test('成功与失败逐项保留且只回调当前选择，无新生成请求',async()=>{
 const h=setup();const images=[],errors=[];let complete=0;
 await h.api.observeSubjectBatch('p',{subject_ids:['a','b'],model:'m'},{onSubjectImage:id=>images.push(id),onSubjectError:id=>errors.push(id),onComplete:()=>complete++});
 assert.deepEqual(images,['a']);assert.deepEqual(errors,['b']);assert.equal(complete,1);assert.equal(h.calls.filter(c=>c.method==='POST').length,1);
});
test('unknown不收尾为成功，部分成功先交付并保留原任务',async()=>{
 const h=setup({readSubjectGenerationTask:async()=>({state:'unknown',results:[{subject_id:'a',image_url:'/a'}]})});const images=[];let complete=false;
 await assert.rejects(h.api.observeSubjectBatch('p',{subject_ids:['a'],model:'m'},{onSubjectImage:id=>images.push(id),onComplete:()=>{complete=true;}}),{code:'TASK_UNKNOWN'});
 assert.deepEqual(images,['a']);assert.equal(complete,false);
});
test('受理编号写入恢复回调失败后，只查询原任务，不再POST',async()=>{
 const h=setup({readSubjectGenerationTask:async()=>({id:'task',projectId:'p',state:'running',results:[]})});
 const input={subject_ids:['a'],model:'m'};
 await assert.rejects(h.api.submitSubjectBatch('p',input,()=>{throw new Error('记录失败');}));
 await h.api.submitSubjectBatch('p',input);
 assert.equal(h.calls.filter(call=>call.method==='POST').length,1);
});
