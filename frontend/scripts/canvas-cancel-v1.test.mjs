import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvasTextTask} from '../src/components/canvas/CanvasTextTask.js';
function drive() {
  const sub={clientSubmissionId:'r',status:'preparing',request:{}};
  const receipt={canvas_id:'c',node_id:'n',client_submission_id:'r',task_id:'server'};
  const started=Promise.withResolvers(),reply=Promise.withResolvers();
  const calls=[];
  const task=createCanvasTextTask({canvasId:'c',nodeId:'n',id:'r',isCurrent:()=>true,hidden:()=>false,
    getSubmission:()=>sub,active:()=>{},finish:r=>calls.push(r.status),report:assert.fail,
    api:{get:async()=>{throw Object.assign(Error(),{status:404});},post:async()=>{started.resolve();return reply.promise;},
      cancel:async(c,n,r,signal,execution)=>{calls.push(execution);return {...receipt,status:'cancelled'};}}});
  task.start();return {task,started:started.promise,resolve:status=>reply.resolve({...receipt,status}),calls};
}
test('提交过程中连续取消，只按返回的执行编号取消一次',async()=>{
 const f=drive();await f.started;const first=f.task.cancel(),second=f.task.cancel();f.resolve('queued');await Promise.all([first,second]);assert.deepEqual(f.calls,['server','cancelled']);
});
test('取消时生成已完成，保留结果且不再取消',async()=>{
 const f=drive();await f.started;const done=f.task.cancel();f.resolve('completed');await done;assert.deepEqual(f.calls,['completed']);
});
test('取消期间离页，不回填或继续发起写入',async()=>{
 const f=drive();await f.started;const done=f.task.cancel();f.task.dispose();f.resolve('queued');await done;assert.deepEqual(f.calls,[]);
});

test('准备中还未发出请求时取消，只结束本地任务',async()=>{
 const calls=[];
 const task=createCanvasTextTask({canvasId:'c',nodeId:'n',id:'r',isCurrent:()=>true,hidden:()=>false,
   getSubmission:()=>({clientSubmissionId:'r',status:'preparing'}),
   api:{cancel:async()=>calls.push('remote')},finish:async result=>calls.push(result.status),report:assert.fail});
 await task.cancel();task.dispose();assert.deepEqual(calls,['cancelled']);
});
