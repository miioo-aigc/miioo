import test from 'node:test';
import assert from 'node:assert/strict';
import { followCanvasExecutions, syncRecoveredMedia } from '../src/components/canvas/CanvasExecutionRecovery.js';

test('111 个节点空闲及任务未变化时保留原数组，任务结束后可以再次启动', () => {
  const nodes = Array.from({ length: 111 }, (_, id) => ({ id, type: ['video','image','audio'][id % 3], data: { asset: { url: 'v' + id } } }));
  const jobs = [3, 4, 5].map(nodeId => ({ nodeId, executionId: 'run' + nodeId }));
  assert.equal(syncRecoveredMedia(nodes, []), nodes);
  const active = syncRecoveredMedia(nodes, jobs);
  assert.equal(active.filter((node, i) => node !== nodes[i]).length, 3);
  assert.equal(syncRecoveredMedia(active, jobs.map(job => ({ ...job }))), active);
  const done = syncRecoveredMedia(active, []);
  for (const { nodeId } of jobs) {
    assert.equal(done[nodeId].data.generating, false);
    assert.equal(done[nodeId].data.asset, nodes[nodeId].data.asset);
  }
  assert.equal(syncRecoveredMedia(done, []), done);
  assert.equal(syncRecoveredMedia(done, jobs)[3].data.generating, true);
});

test('无任务仍复核版本；暂时断网后继续查询并回填，完成后停止', async () => {
  for (const busy of [false, true]) {
    const job = { canvasId: 'c', nodeId: 'n', executionId: 'e', status: 'running' };
    const waits = [], applied = [];
    let reads = 0;
    await followCanvasExecutions({ canvasId: 'c', states: [{ nodeId: 'n', outputVersion: 1 }],
      signal: new AbortController().signal, current: () => true, report: assert.fail,
      list: async () => ({ items: busy ? [job, job] : [] }),
      wait: async (_, ms) => waits.push(ms), apply: async (_, id) => applied.push(id),
      get: async () => {
        if (++reads === 1) throw new Error('临时断网');
        return reads === 2 ? job : { ...job, status: 'succeeded' };
      },
    });
    assert.deepEqual(waits, busy ? [2000, 4000, 2000] : []);
    assert.deepEqual(applied, busy ? [null, 'n'] : [null]);
    assert.equal(reads, busy ? 3 : 0);
  }
});
