import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const source=readFileSync(new URL('../src/api/ScriptWorkspace.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replaceAll('export ','');
function setup(request){const calls=[],invalidations=[];const env={readScriptHistory:async()=>[],requestJson:async(...args)=>{calls.push(args);return request(...args);},getAuthSessionGeneration:()=>1,assertAuthSessionGeneration(){},runProjectWrite:async(_scope,_input,execute)=>execute({requestId:'stable'},()=>{}),invalidate:key=>invalidations.push(key),K:{script:id=>'s:'+id,projectOverview:id=>'o:'+id}};return {api:new Function(...Object.keys(env),source+';return {readScriptWorkspace,writeScriptText,readScriptStructure};')(...Object.values(env)),calls,invalidations};}
test('工作区读映射与空正文保存使用独立工作区修订',async()=>{const h=setup(async(_url,options)=>({stage:'dialogue',text:options?.method?'':'旧稿',revision:options?.method?9:8,conversationId:'c',activeTasks:[]}));const read=await h.api.readScriptWorkspace('p');assert.equal(read.script.draft_revision,8);assert.equal(read.script.content,'旧稿');const saved=await h.api.writeScriptText('p',{text:''});assert.equal(saved.script.content,'');assert.deepEqual(h.calls.at(-1)[1].body,{requestId:'stable',baseRevision:8,text:''});assert.equal(h.calls.at(-1)[0],'/api/v1/drama-projects/p/script/text');assert.equal(h.invalidations.length,2);});
test('读取错误与保存冲突原样传播，不自动重试或清缓存',async()=>{let count=0;const h=setup(async()=>{count++;throw Object.assign(new Error('冲突'),{status:409});});await assert.rejects(h.api.writeScriptText('p',{text:'新稿',baseRevision:8}),{status:409});assert.equal(count,1);assert.equal(h.invalidations.length,0);});
test('只将明确无结构错误转为空结构，其他错误不冒充空数据',async()=>{for(const code of ['STRUCTURE_REQUIRED','OTHER']){const h=setup(async()=>{throw Object.assign(new Error(code),{status:409,code});});if(code==='STRUCTURE_REQUIRED')assert.equal((await h.api.readScriptStructure('p'))._notFound,true);else await assert.rejects(h.api.readScriptStructure('p'));}});

test('结构任务使用工作区修订，任务状态及编号准确投影', async () => {
  const calls = [];
  const env = { readScriptHistory: async () => [], requestJson: async (url, options) => {
    calls.push({ url, ...options });
    if (options?.method) return { id: 'task', state: 'pending', projectId: 'p', baseRevision: 8 };
    return { stage: 'dialogue', text: '稿', revision: 8, structure: { revision: 3 } };
  }, getAuthSessionGeneration: () => 1, assertAuthSessionGeneration() {},
  runProjectWrite: async (_scope, _input, execute) => execute({ requestId: 'stable' }, () => {}),
  invalidate() {}, K: { script: () => 's', projectOverview: () => 'o' } };
  const api = new Function(...Object.keys(env), source + ';return {writeScriptOperation,projectScriptTask};')(...Object.values(env));
  const task = await api.writeScriptOperation('p', '/confirm', { modelRef: 'model' }, { task: true });
  assert.equal(task.task_id, 'task'); assert.equal(task.status, 'pending');
  assert.deepEqual(calls.at(-1).body, { modelRef: 'model', requestId: 'stable', baseRevision: 8 });
  for (const state of ['unknown', 'conflicted', 'succeeded']) assert.equal(api.projectScriptTask({ id: 't', state }).status, state);
  assert.throws(() => api.projectScriptTask({ id: 't', state: 'invalid' }));
});

test('结构快速读取不等待对话历史，默认读取仍恢复历史', async () => {
 const h=setup(async()=>({stage:'published',text:'定稿',revision:8,conversationId:'c',structure:{revision:3},activeTasks:[]}));
 const result=await h.api.readScriptWorkspace('p',{includeHistory:false});
 assert.equal(result.structure.revision,3);assert.equal(result.messages,undefined);
 assert.deepEqual((await h.api.readScriptWorkspace('p')).messages,[]);
});
