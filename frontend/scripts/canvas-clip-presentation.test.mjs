import test from 'node:test';
import assert from 'node:assert/strict';
import {changeClipPreviews,createClipPositions,mergeClipJob,presentClipJobs} from '../src/components/canvas/ClipExports.js';

const failed = {canvasId:'c',executionId:'first',targetNodeId:'v',phase:'failed',position:{x:400,y:0}};
const busy = {...failed,executionId:'second',phase:'busy',position:{x:400,y:300}};
const video = {id:'v',type:'video',position:{x:400,y:0},data:{asset:{asset_id:'asset'}}};

test('成片占位支持单拖、混合框选和取消选中，失败节点保持锁定',()=>{
  const id = 'clip-preview:second';
  const position = {x:-120,y:57};
  const jobs = changeClipPreviews([busy,failed],[
    {type:'select',id,selected:true}, {type:'select',id:'ordinary',selected:true},
    {type:'position',id:'ordinary',position:{x:10,y:20}},
    {type:'position',id,position,dragging:true}, {type:'position',id,dragging:false},
  ]);
  const [card,error] = presentClipJobs([],mergeClipJob(jobs,busy));
  assert.equal(card.selected,true);
  assert.equal(card.selectable,true);
  assert.notEqual(card.draggable,false);
  assert.equal(card.connectable,false);
  assert.equal(card.deletable,false);
  assert.deepEqual(card.position,position);
  assert.equal(error.draggable,false);
  assert.equal(presentClipJobs([],changeClipPreviews(jobs,[{id,type:'select',selected:false}]))[0].selected,false);
  assert.deepEqual(presentClipJobs([video],jobs)[0],video);
});

test('移动坐标按画布与目标隔离，松手后可刷新恢复，正式视频保存后清理',()=>{
  const values = new Map();
  const storage = ()=>({getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)});
  const layout = createClipPositions('c',storage);
  const position = {x:0,y:-43};
  layout.move('v',position,true);
  assert.deepEqual(layout.read('v'),position);
  assert.equal(values.size,0);
  layout.move('v',undefined,false);
  assert.equal(createClipPositions('other',storage).read('v'),undefined);
  const reloaded = createClipPositions('c',storage);
  assert.deepEqual(reloaded.read('v'),position);
  reloaded.saved([{id:'other',props:{nodeType:'video'}}]);
  assert.equal(values.size,1);
  reloaded.saved([{id:'v',props:{nodeType:'video'}}]);
  assert.equal(values.size,0);
});

test('同一目标的新任务完成时保留历史失败卡片，且不覆盖成片',()=>{
  const jobs = mergeClipJob([failed],busy);
  assert.equal(presentClipJobs([],jobs).length,2);
  const done = mergeClipJob(jobs,{...busy,phase:'done'});
  const result = presentClipJobs([video],done);
  assert.equal(result.length,2);
  assert.equal(result[0],video);
  assert.equal(result[1].data.exportJob,failed);
  assert.notDeepEqual(result[1].position,video.position);
  assert.deepEqual(failed.position,{x:400,y:0});
});

test('不同目标的成片接管生成卡片，失败卡片保留，用户删除成片不会复活',()=>{
  const jobs = [{...failed,targetNodeId:'old'},busy];
  const result = presentClipJobs([video],jobs);
  assert.deepEqual(result.map(n=>n.id),['v','clip-preview:first']);
  assert.deepEqual(presentClipJobs([],mergeClipJob(jobs,{...busy,phase:'done'})).map(n=>n.id),['clip-preview:first']);
});
import { createClipExports as createSourceRecovery } from '../src/components/canvas/ClipExports.js';
test('重开画布恢复成功成片来源，不重新生成或补建已删除节点', () => {
  const updates = [];
  const exports = createSourceRecovery({canvasId:'c',signal:new AbortController().signal,current:()=>true,update:j=>updates.push(j)});
  const job = {canvasId:'c',executionId:'success',nodeId:'clip',targetNodeId:'video',operation:'clip.render',status:'succeeded'};
  exports.resume({...job,canvasId:'other'});
  exports.resume(job);
  exports.resume(job);
  assert.deepEqual(updates,[{...job,phase:'done'}]);
  assert.deepEqual(presentClipJobs([],updates),[]);
});
