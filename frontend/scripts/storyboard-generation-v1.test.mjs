import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/api/StoryboardGenerationV1.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replaceAll('export ','');
function setup(){const calls=[];const env={requestJson:async(...args)=>{calls.push(args);return{id:'t',projectId:'p',state:'pending'};},runProjectWrite:async(_s,_i,execute)=>execute({requestId:'stable'},()=>{}),apiListModels:async()=>[{modelRef:'ref',is_default:true}],readStoryboardVersion:async()=>({set:{revision:7}})};return{calls,api:new Function(...Object.keys(env),source+';return {submitStoryboardGeneration,readStoryboardGenerationTask,projectStoryboardTask};')(...Object.values(env))};}
test('抽分镜使用分集v1入口、稳定默认文本模型及分镜修订',async()=>{const h=setup();await h.api.submitStoryboardGeneration('p',{episode_id:'e'});assert.equal(h.calls[0][0],'/api/v1/drama-episodes/e/storyboard/generations');assert.deepEqual(h.calls[0][1].body,{requestId:'stable',modelRef:'ref',baseSetRevision:7});});
test('查询走项目任务域，失败冲突明确结束、unknown保留',async()=>{const h=setup();await h.api.readStoryboardGenerationTask('p','t');assert.equal(h.calls[0][0],'/api/v1/drama-projects/p/tasks/t');assert.equal(h.api.projectStoryboardTask({id:'t',projectId:'p',state:'conflicted',errorCode:'REVISION_CONFLICT'},'p').status,'failed');assert.throws(()=>h.api.projectStoryboardTask({id:'t',projectId:'p',state:'unknown'},'p'),/尚未确认/);assert.throws(()=>h.api.projectStoryboardTask({id:'t',projectId:'other',state:'succeeded'},'p'),/身份/);});

test('unknown回执先保留原任务编号，再反馈未确认',async()=>{
 const record={requestId:'stable'};
 const env={requestJson:async()=>({id:'original',projectId:'p',state:'unknown'}),runProjectWrite:async(_s,_i,execute)=>execute(record,()=>{}),apiListModels:async()=>[{modelRef:'ref',is_default:true}],readStoryboardVersion:async()=>({set:null})};
 const api=new Function(...Object.keys(env),source+';return {submitStoryboardGeneration};')(...Object.values(env));
 await assert.rejects(api.submitStoryboardGeneration('p',{episode_id:'e'}),/尚未确认/);assert.equal(record.taskId,'original');
});
