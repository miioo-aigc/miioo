import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create } from 'zustand';
const apiText=readFileSync(new URL('../src/api/CompositionRenderV1.js',import.meta.url),'utf8');
const storeText=readFileSync(new URL('../src/stores/CompositionExportStore.js',import.meta.url),'utf8');
const accepted={id:'render',projectId:'p',compositionId:'c',episodeId:'e',state:'pending'};
function apiHarness() {
  const records=new Map(),calls=[];let fail=true;
  const request=async(path,options)=>{calls.push({path,body:options?.body});if(fail){fail=false;throw new TypeError('断网');}return {...accepted,requestId:options.body.requestId,baseRevision:options.body.baseRevision};};
  const journal=async(scope,input,execute)=>{const record=records.get(scope)||{requestId:'stable',fingerprint:JSON.stringify(input)};records.set(scope,record);const result=await execute(record,()=>{});records.delete(scope);return result;};
  const runtime=apiText.slice(apiText.indexOf('const root')).replaceAll('export ','');
  const api=new Function('requestJson','getAuthSessionGeneration','assertAuthSessionGeneration','runProjectWrite','readProjectWrite','apiResolveMediaAssets',runtime+';return {submitCompositionRender,validateCompositionRender};')(request,()=>1,()=>{},journal,scope=>records.get(scope),async()=>({assets:[]}));
  return {api,calls,records};
}
test('提交不确定时保留原修订及requestId，再点导出不换成新修订',async()=>{
  const {api,calls}=apiHarness();
  await assert.rejects(api.submitCompositionRender('p','c',2,()=>{}));
  let saved;await api.submitCompositionRender('p','c',9,value=>{saved=value;});
  assert.equal(saved.id,'render');assert.deepEqual(calls[0].body,calls[1].body);assert.equal(calls[1].body.baseRevision,2);
});
test('受理记录保存失败保留原写日志，错误工程或渲染编号不能通过校验',async()=>{
  const {api,records}=apiHarness();
  await assert.rejects(api.submitCompositionRender('p','c',2));
  await assert.rejects(api.submitCompositionRender('p','c',2,()=>{throw new Error('存储失败');}));
  assert.equal(records.size,1);
  assert.throws(()=>api.validateCompositionRender({...accepted,compositionId:'other'},'p','c'));
  assert.throws(()=>api.validateCompositionRender(accepted,'p','c','other'));
});
function storeHarness(read) {
  const disk=new Map(),downloads=[];let owner='owner',generation=1;
  const runtime=storeText.slice(storeText.indexOf('export function exportProgress')).replaceAll('export ','');
  const store=new Function('create','readCompositionRender','resolveCompositionRenderDownload','validateCompositionRender','getAuthSessionUserId','getAuthSessionGeneration','downloadResolvedAsset','getErrorMessage','startDownloadFeedback','localStorage','setTimeout',runtime+';return useCompositionExportStore;')(
    create,read,async()=>({download_url:'/signed'}),value=>value,()=>owner,()=>generation,
    async resolve=>downloads.push(await resolve()),error=>error.message,()=>({complete:async()=>{},fail:async()=>{}}),
    {getItem:key=>disk.get(key),setItem:(key,value)=>disk.set(key,value)},callback=>setImmediate(callback));
  return {store,disk,downloads,switchOwner:()=>{owner='other';generation++;}};
}
test('unknown持续查询同渲染直到成功，完成只下载一次，持久记录不含短期URL',async()=>{
  let queries=0;
  const h=storeHarness(async()=>({...accepted,state:++queries===1?'unknown':'succeeded',assetId:'asset'}));
  const record=h.store.getState().accept({projectId:'p',compositionId:'c',name:'成片'},accepted);
  await h.store.getState().watch(record);
  assert.equal(queries,2);assert.equal(h.downloads.length,1);assert.equal(h.store.getState().tasks[0].status,'completed');
  assert.ok(![...h.disk.values()][0].includes('/signed'));
});
test('刷新恢复只查原渲染，成功后下载一次，再次恢复已完成记录不重复下载',async()=>{
  let queries=0;const h=storeHarness(async()=>{queries++;return {...accepted,state:'succeeded',assetId:'asset'};});
  h.store.getState().accept({projectId:'p',compositionId:'c',name:'成片'},accepted);
  h.store.setState({tasks:[]});h.store.getState().restore('p');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(queries,1);
  assert.equal(h.downloads.length,1);
  assert.equal(h.store.getState().tasks[0].status,'completed');
  h.store.setState({tasks:[]});
  h.store.getState().restore('p');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.store.getState().tasks[0].downloadStarted,true);
  assert.equal(queries,1);
  assert.equal(h.downloads.length,1);
});
test('切换账号后迟到任务不能自动下载或回写',async()=>{
  let complete;const h=storeHarness(()=>new Promise(resolve=>{complete=resolve;}));
  const record=h.store.getState().accept({projectId:'p',compositionId:'c'},accepted);
  const task=h.store.getState().watch(record);h.switchOwner();
  complete({...accepted,state:'succeeded',assetId:'asset'});await task;
  assert.equal(h.downloads.length,0);h.store.getState().restore('p');assert.deepEqual(h.store.getState().tasks,[]);
});
