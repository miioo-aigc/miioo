import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameMonitor, indexCanvasJobs } from '../src/components/canvas/CanvasPerformance.js';

test('单次阻塞不会降级，持续掉帧才降级，恢复需要稳定四秒', () => {
  const sample = createFrameMonitor();
  sample(0);
  assert.equal(sample(2500), false);
  for (let time = 2520; time <= 2700; time += 20) assert.equal(sample(time), false);
  for (let time = 2750; time < 3500; time += 50) assert.equal(sample(time), false);
  assert.equal(sample(3500), true);
  for (let time = 3520; time < 7500; time += 20) assert.equal(sample(time), true);
  assert.equal(sample(7500), false);
});

test('后台时间不能计入恢复期', () => {
  const sample = createFrameMonitor();
  for (let time = 0; time <= 1000; time += 50) sample(time);
  for (let time = 1020; time <= 4900; time += 20) sample(time);
  sample(undefined);
  assert.equal(sample(90000), true);
  assert.equal(sample(90020), true);
});

test('任务索引保留首个非失败导出、重试回调和同画布任务顺序', () => {
  const jobs = ['failed', 'busy', 'done'].map(phase => ({ phase, targetNodeId: 'n' }));
  const tasks = ['a', 'b', 'a'].map(canvasId => ({ canvasId, nodeId: 'n', retry() {} }));
  const { exportsByTarget, tasksByNode } = indexCanvasJobs(jobs, tasks, 'a');
  assert.equal(exportsByTarget.get('n'), jobs[1]);
  assert.deepEqual(tasksByNode.get('n'), [tasks[0], tasks[2]]);
});
