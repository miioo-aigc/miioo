import test from 'node:test';
import assert from 'node:assert/strict';
import { preparePageNodes } from '../src/components/canvas/CanvasNodeReuse.js';

for (const count of [111, 500]) test(count + ' 个视频节点仅重新组装受影响项，提交时切换操作', () => {
  const input = Array.from({ length: count }, (_, id) => ({ id, type: 'video', data: {} }));
  const state = { canvasId: 'a', example: false, viewportZoom: 1, protectedIds: new Set(), upstreamUpdatedIds: new Set(),
    upstreamUpdateKeys: new Map(), resultHintCounts: {}, resultMediaRevisions: {}, tasksByNode: new Map() };
  let calls = 0;
  const cache = {};
  const render = name => preparePageNodes(cache.current, input, state, { name }, (node, handlers) => {
    calls++;
    return { ...node, data: { moreOpen: state.menuId === node.id, viewportZoom: 1, upstreamProtected: false,
      upstreamUpdated: false, resultMediaRevisions: state.resultMediaRevisions[node.id] || {},
      connectionTarget: false, connectionTargetStatus: '', connectingType: '', videoTasks: state.tasksByNode.get(node.id) || [],
      onGenerate: () => handlers.current.name } };
  });
  const initial = render('旧');
  initial.commit(cache);
  calls = 0;
  const next = render('新');
  assert.equal(next.nodes, initial.nodes);
  assert.equal(calls, 0);
  assert.equal(initial.nodes[0].data.onGenerate(), '旧');
  next.commit(cache);
  assert.equal(initial.nodes[0].data.onGenerate(), '新');
  state.menuId = 2;
  state.resultMediaRevisions[3] = { v: 1 };
  state.tasksByNode.set(4, [{ id: 7 }]);
  const changed = render('更新');
  assert.equal(calls, 3);
  assert.equal(changed.nodes[2].data.moreOpen, true);
  assert.equal(changed.nodes[3].data.resultMediaRevisions.v, 1);
  assert.equal(changed.nodes[4].data.videoTasks[0].id, 7);
  changed.commit(cache);
  state.canvasId = 'b';
  const other = render('另一画布');
  other.commit(cache);
  assert.equal(changed.nodes[0].data.onGenerate(), '更新');
  assert.equal(other.nodes[0].data.onGenerate(), '另一画布');
});
