import test from 'node:test';
import assert from 'node:assert/strict';
import {followCanvasExecutions,syncRecoveredMedia} from '../src/components/canvas/CanvasExecutionRecovery.js';
const job = {canvasId:'c',executionId:'e',nodeId:'n',status:'running'};
function setup() {
  const calls=[];const controller=new AbortController();
  return {calls,controller, options:{canvasId:'c',states:[{nodeId:'n',outputVersion:0}],current:()=>true,signal:controller.signal,
    list:async(c,{cursor})=>cursor?{items:[job]}:{items:[{...job,nodeId:'deleted'}],nextCursor:'next'},
    get:async(c,id)=>{calls.push(id);return {...job,status:'succeeded'};},apply:async(v,id)=>calls.push(id),wait:async()=>{},report:error=>{throw error;}}};
}
test('翻页查回进行中的任务，先复查版本再按目标节点回填',async()=>{const {calls,options}=setup();await followCanvasExecutions(options);assert.deepEqual(calls,[null,'e','n']);});
test('离开后不回填迟到任务',async()=>{const {calls,options,controller}=setup();options.get=async()=>{controller.abort();return {...job,status:'succeeded'};};await followCanvasExecutions(options);assert.deepEqual(calls,[null]);});
test('失败任务不覆盖原有节点',async()=>{const {calls,options}=setup();options.get=async()=>({...job,status:'failed'});await followCanvasExecutions(options);assert.deepEqual(calls,[null]);});

test('一个任务连续查询失败不丢弃其他仍在生成的节点',async()=>{
  const {options}=setup();const errors=[],applied=[];let attempts=0;
  options.states.push({nodeId:'other',outputVersion:0});
  options.list=async()=>({items:[job,{...job,nodeId:'other',executionId:'second'}]});
  options.get=async(c,id)=>{if(id===job.executionId)throw Error('暂不可用');return {...job,nodeId:'other',executionId:id,status:++attempts===5?'succeeded':'running'};};
  options.apply=async(v,id)=>applied.push(id);options.report=e=>errors.push(e.message);
  await followCanvasExecutions(options);
  assert.deepEqual(errors,['暂不可用']);assert.deepEqual(applied,[null,'other']);
});


test('刷新后两节点恢复动画，先完成的独立回填，另一节点短暂断网仍显示生成中', async () => {
  const {options}=setup();
  const second={...job,nodeId:'b',executionId:'b'};
  options.states.push({nodeId:'b',outputVersion:0});
  options.list=async()=>({items:[job,second]});
  let nodes=['n','b'].map(id=>({id,type:'image',data:{}}));
  const frames=[];
  options.onPending=jobs=>{nodes=syncRecoveredMedia(nodes,jobs);frames.push(nodes.map(n=>!!n.data.generating));};
  let count=0;
  options.get=async(_,id)=>{
    if(id==='b')return {...second,status:'succeeded'};
    if(++count===1)throw Error('暂时断网');
    return {...job,status:'failed'};
  };
  await followCanvasExecutions(options);
  assert.deepEqual(frames,[[true,true],[true,false],[false,false]]);
  const local={id:'n',type:'image',data:{generating:true,generationRequestId:'new'}};
  assert.equal(syncRecoveredMedia([local],[])[0],local);
});
