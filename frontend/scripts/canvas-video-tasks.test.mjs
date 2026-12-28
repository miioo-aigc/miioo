import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideoTasks } from '../src/components/canvas/CanvasVideoTasks.js';
import { followCanvasExecutions } from '../src/components/canvas/CanvasExecutionRecovery.js';

const job = { canvasId:'c', nodeId:'source', targetNodeId:'target', operation:'video.upscale', executionId:'e', status:'running' };
const options = {canvasId:'c', current:()=>true, signal:new AbortController().signal, wait:async()=>{}, toast:()=>{}};

test('目标尚未创建时按源节点找回任务，完成后仅同步一次', async () => {
  const targets = [];
  const track = createVideoTasks({...options, update:()=>{}, get:async()=>({...job,status:'succeeded'}), sync:async id=>targets.push(id)});
  let done;
  await followCanvasExecutions({...options, states:[{nodeId:'source'}], list:async()=>({items:[job]}), apply:async()=>{}, onVideoEdit:item=>{done=track(item,true);}});
  await done;
  await track(job,true);
  assert.deepEqual(targets,['target']);
});

test('失败后只在用户点击时恢复原执行，连续点击不重复请求', async () => {
  const calls = [];
  let tasks;
  const track = createVideoTasks({...options, update:list=>{tasks=list;}, recover:async (canvas,id)=>{
    calls.push([canvas,id]); return {...job,status:'succeeded'};
  },sync:async()=>true});
  await track({...job,status:'failed',canRecover:true},true);
  assert.equal(calls.length,0);
  const retry=tasks[0].retry;
  await Promise.all([retry(),retry()]);
  assert.deepEqual(calls,[['c','e']]);
  assert.deepEqual(tasks,[]);
});
