import test from 'node:test';
import assert from 'node:assert/strict';
import {clipTextKey,serializeClip,syncClips} from '../src/components/canvas/ClipProject.js';

test('来源线只保存视频来源，删除工程不会删除成片或留下绑定',()=>{
  const clip={id:'c',type:'clip',position:{x:0,y:0},data:{clip:{sources:[],segments:[]}}};
  const video={id:'v',type:'video',position:{x:500,y:0},data:{clipSourceId:'c'}};
  const doc=serializeCanvasDocument([clip,video],[{type:'clipSource',source:'c',target:'v'}]);
  assert.deepEqual(doc.businessBindings,[]);
  assert.equal(doc.records.find(r=>r.id==='v').props.clipSourceId,'c');
  assert.equal(serializeCanvasDocument([video]).records[0].props.clipSourceId,undefined);
});

test('恢复需要手动触发，响应丢失时仅重新查询',async()=>{
  const job={canvasId:'c',nodeId:'n',executionId:'e',targetNodeId:'v',operation:'clip.render',status:'failed',canRecover:true};
  let count=0, state;
  const manager=createClipExports({canvasId:'c',signal:new AbortController().signal,current:()=>true,toast:()=>{},update:s=>state=s,
    recover:async()=>{count++;throw new Error('断网');},get:async()=>({...job,status:'succeeded'}),sync:async id=>id==='v'});
  manager.resume(job);
  assert.equal(count,0);
  await state.retry();
  assert.equal(state.phase,'unknown');
  await state.retry();
  assert.equal(state.phase,'done');
  assert.equal(count,1);
});
import {createClipExports} from '../src/components/canvas/ClipExports.js';
import {serializeCanvasDocument,readCanvasDocument} from '../src/components/canvas/CanvasDocument.js';

test('剪辑工程往返保留手动连线、字幕和版本，不保存预览字段',()=>{
  const key = clipTextKey('原文🎬');
  assert.equal(key,'e4032010572b5b7b');
  const clip = {sources:[{sourceId:'t',key}],segments:[{id:'sub',sourceId:'t',track:'S1',type:'subtitle',text:'编辑后',start:2,duration:3,name:'临时',sourceUrl:'https://example.com',style:{x:42}}]};
  const referenceInputs = [{sourceId:'t',slot:3,manual:true}];
  const document = serializeCanvasDocument([{id:'t',type:'text',position:{x:0,y:0},data:{content:'原文🎬'}},{id:'c',type:'clip',position:{x:10,y:0},data:{clip,referenceInputs}}]);
  const data = syncClips(readCanvasDocument({document}).nodes).find(n=>n.id==='c').data;
  assert.deepEqual(data.referenceInputs,referenceInputs);
  assert.deepEqual(data.clip,serializeClip(clip));
  assert.equal(data.clip.segments[0].text,'编辑后');
  assert.equal(data.clip.segments[0].name,undefined);
  assert.equal(document.businessBindings[0].order,0);
});

test('媒体投影仅保留工程协议字段',()=>{
  const segment = {type:'video',track:'V1',duration:5,start:0,id:'v',sourceId:'src',volume:0.5,hasAudio:true};
  assert.deepEqual(serializeClip({segments:[{...segment,sourceDuration:6,assetId:'temp',visualTransform:null,sourceUrl:'temp'}]}).segments,[segment]);
});

const tick = () => new Promise(resolve=>setImmediate(resolve));
test('提交重试沿用请求，成功同步后才发第二次提示',async()=>{
  const events = [],requests = [];
  let job;
  const service = createClipExports({canvasId:'c',signal:new AbortController().signal,current:()=>true,wait:tick,
    submit:async (_,input)=>{
      requests.push(input);
      if (requests.length===1) throw new Error('断网');
      job = {canvasId:'c',nodeId:'n',executionId:'id',operation:'clip.render',targetNodeId:input.parameters.targetNodeId,status:'queued'};
      return job;
    }, get:async()=>({...job,status:'succeeded'}),sync:async id=>{events.push(id);return true;},toast:(_,message)=>events.push(message)});
  await service.start('n',7);
  service.resume(job);
  assert.deepEqual(requests[0],requests[1]);
  assert.equal(requests[0].baseRevision,7);
  assert.equal(requests[0].expectedOutputVersion,0);
  assert.deepEqual(Object.keys(requests[0].parameters),['targetNodeId']);
  assert.deepEqual(events,['导出中，请稍后查看，您可以继续剪辑当前工程']);
  await tick();
  assert.deepEqual(events.slice(1),[job.targetNodeId,'成功在画布添加当前成片视频节点']);
});

test('刷新找回任务，失败或切换画布不写入成片',async()=>{
  for(const abort of [true,false]) {
    const controller = new AbortController();
    const job = {canvasId:'c',nodeId:'n',executionId:'id',operation:'clip.render',targetNodeId:'v',status:'running'};
    const events = [];
    const service = createClipExports({canvasId:'c',signal:controller.signal,current:()=>true,wait:tick,
      get:async()=>({...job,status:'failed'}),sync:async()=>events.push('sync'),toast:type=>events.push(type)});
    service.resume(job);
    if(abort) controller.abort();
    await tick();
    assert.deepEqual(events,abort?[]:['error']);
  }
});
