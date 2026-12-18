import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { create } from 'zustand';

const code = await readFile(new URL('../src/stores/CompositionExportStore.js', import.meta.url), 'utf8');
const record = { projectId:'p', compositionId:'c', name:'第一集' };
async function setup() {
  const storage = new Map();
  const context = vm.createContext({ localStorage:{ getItem:key=>storage.get(key), setItem:(key,value)=>storage.set(key,value) } });
  const events = { files:[], generation:1, reads:0 };
  const deps = {
    create, getAuthSessionGeneration:()=>events.generation, getAuthSessionUserId:()=> 'user',
    validateCompositionRender:()=>{}, getErrorMessage:error=>error.message,
    readCompositionRender:async()=>{ events.reads++; return { state:'succeeded', assetId:'asset' }; },
    resolveCompositionRenderDownload:async task=>({download_url:task.assetId}),
    downloadResolvedAsset:async (resolve, options)=>{
      assert.equal((await resolve()).download_url,'asset');
      if (events.fail) throw new Error('下载失败');
      events.files.push(options.filename);
    },
    startDownloadFeedback:()=>({complete:()=>{},fail:()=>{}}),
  };
  const mod = new vm.SourceTextModule(code,{context});
  await mod.link(()=>new vm.SyntheticModule(Object.keys(deps),function(){
    for (const [name,value] of Object.entries(deps)) this.setExport(name,value);
  },{context}));
  await mod.evaluate();
  const state = mod.namespace.useCompositionExportStore.getState;
  const task = state().accept(record,{id:'render'});
  return {state,task,events};
}

test('新导出成功后自动下载，重新打开已完成记录不重复下载',async()=>{
  const {state,task,events}=await setup();
  await state().watch(task);
  assert.deepEqual(events.files,['第一集.mp4']);
  state().setAccount(null);
  state().restore('p');
  await state().watch(task);
  assert.equal(events.reads,1);
  assert.equal(state().tasks[0].downloadStarted,true);
  assert.equal(events.files.length,1);
});

test('刷新恢复先启动轮询，编辑器重复监听也仅下载一次',async()=>{
  const {state,task,events}=await setup();
  state().setAccount(null);
  state().restore('p');
  state().restore('p');
  await state().watch(task);
  assert.equal(events.reads,1);
  assert.deepEqual(events.files,['第一集.mp4']);
});

test('下载失败保留成片并允许手动重试',async()=>{
  const {state,task,events}=await setup();
  events.fail=true;
  await state().watch(task);
  assert.equal(state().tasks[0].status,'completed');
  assert.equal(state().tasks[0].downloadError,'下载失败');
  events.fail=false;
  await state().download(task.taskId);
  assert.equal(state().tasks[0].downloadError,null);
  assert.equal(events.files.length,1);
});

test('会话切换后忽略迟到的渲染成功通知',async()=>{
  const {state,task,events}=await setup();
  const pending=state().watch(task);
  events.generation++;
  await pending;
  assert.equal(events.files.length,0);
});
