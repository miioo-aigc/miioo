import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeClipJob,presentClipJobs} from '../src/components/canvas/ClipExports.js';

const failed = {canvasId:'c',executionId:'first',targetNodeId:'v',phase:'failed',position:{x:400,y:0}};
const busy = {...failed,executionId:'second',phase:'busy',position:{x:400,y:300}};
const video = {id:'v',type:'video',position:{x:400,y:0},data:{asset:{asset_id:'asset'}}};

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
