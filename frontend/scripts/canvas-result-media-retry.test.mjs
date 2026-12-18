import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvasResultMediaRetry } from '../src/components/canvas/CanvasResultMediaRetry.js';
import { createCanvasNode } from '../src/components/canvas/canvasNodeUtils.js';
import { commitCanvasNodeOutput, selectCanvasNodeOutput } from '../src/components/canvas/CanvasResultMutations.js';
import { serializeCanvasDocument } from '../src/components/canvas/CanvasDocument.js';
import { resolveCanvasDocumentAssets } from '../src/components/canvas/CanvasAssetResolver.js';

const assetId = (index) => `12345678-1234-1234-1234-${String(index).padStart(12, '0')}`;

function imageNode({
  id = 'node-image', assets = [assetId(1), assetId(2)], selected = 1, view = (asset) => ({
    availability: 'ready', url: `https://example.test/expired/${asset}.png`, expires_in: 1,
  }),
} = {}) {
  const batch = {
    id: 'batch-1', source: 'generation', requestedCount: assets.length, submittedAt: 1, completedAt: 2,
    taskIds: ['task-1'], snapshot: { prompt: '旧提示词', inputIds: ['node-text'] },
    results: assets.map((asset, index) => ({ id: `result-${index + 1}`, index, type: 'image', assetId: asset })),
  };
  const views = Object.fromEntries(assets.map((asset) => [asset, view(asset)]));
  let node = commitCanvasNodeOutput(createCanvasNode('image', { x: 10, y: 20 }, id), batch, views);
  if (selected) node = selectCanvasNodeOutput(node, `result-${selected + 1}`);
  return { ...node, data: { ...node.data, outputVersion: 7, generating: false, generationPending: false } };
}

function enrich(node, views) {
  return { ...node, data: { ...node.data, resultAssetViews: { ...node.data.resultAssetViews, ...views } } };
}

function readyView(asset, overrides = {}) {
  return {
    asset_id: asset, asset_type: 'image', availability: 'ready',
    url: `https://example.test/fresh/${asset}.png`, expires_in: 60, ...overrides,
  };
}

function setup({ nodes, resolveNodes, setNodesImpl } = {}) {
  let currentNodes = nodes;
  let auth = 1;
  const ownerRef = { current: { canvasId: 'canvas-1' } };
  const calls = { resolve: [], setNodes: [], revisions: [] };
  const setNodes = (updater, options) => {
    const next = typeof updater === 'function' ? updater(currentNodes) : updater;
    calls.setNodes.push({ next, options, before: currentNodes });
    if (setNodesImpl) {
      return setNodesImpl({ currentNodes, next, options, apply: (value) => { currentNodes = value; } });
    }
    currentNodes = next;
    return true;
  };
  const retry = createCanvasResultMediaRetry({
    canvasId: 'canvas-1',
    getOwner: () => ownerRef.current,
    getAuthSessionGeneration: () => auth,
    getNodes: () => currentNodes,
    setNodes,
    resolveNodes: async (targetNodes) => {
      calls.resolve.push(targetNodes);
      return resolveNodes(targetNodes);
    },
    recordRevision: (nodeId, asset) => calls.revisions.push({ nodeId, asset }),
  });
  return {
    retry, calls, ownerRef,
    get nodes() { return currentNodes; },
    setNode(node) { currentNodes = currentNodes.map((item) => item.id === node.id ? node : item); },
    removeNode(id) { currentNodes = currentNodes.filter((item) => item.id !== id); },
    switchOwner() { ownerRef.current = { canvasId: 'canvas-1' }; },
    switchAuth() { auth += 1; },
  };
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

test('重试只刷新运行态素材视图，不改结果顺序、当前结果与生成状态', async () => {
  const node = imageNode();
  const before = node.data;
  const h = setup({
    nodes: [node],
    resolveNodes: (targetNodes) => targetNodes.map((item) => enrich(item, {
      [assetId(1)]: readyView(assetId(1)),
    })),
  });
  const result = await h.retry('node-image', 'result-1');
  assert.deepEqual(result, { available: true, availability: 'ready' });
  assert.equal(h.calls.resolve.length, 1);
  assert.equal(h.calls.setNodes.length, 1);
  assert.deepEqual(h.calls.setNodes[0].options, { record: false, origin: 'system' });
  assert.deepEqual(h.calls.revisions, [{ nodeId: 'node-image', asset: assetId(1) }]);

  const after = h.nodes[0].data;
  assert.equal(after.nodeResults, before.nodeResults);
  assert.equal(after.nodeResults.currentResultId, 'result-2');
  assert.deepEqual(after.nodeResults.batches[0].results.map((item) => item.id), ['result-1', 'result-2']);
  assert.equal(after.outputVersion, 7);
  assert.equal(after.generating, false);
  assert.equal(after.generationPending, false);
  assert.equal(after.asset.asset_id, assetId(2));
  assert.deepEqual(after.resultAssetViews[assetId(1)], readyView(assetId(1)));
  assert.deepEqual(after.resultAssetViews[assetId(2)], before.resultAssetViews[assetId(2)]);
  assert.equal(after.nodeResults.batches[0].results[0].url, undefined);
});

test('同一结果并发重试去重，只解析一次且只记录一次修订', async () => {
  const node = imageNode();
  const gate = deferred();
  const h = setup({
    nodes: [node],
    resolveNodes: async (targetNodes) => {
      await gate.promise;
      return targetNodes.map((item) => enrich(item, { [assetId(1)]: readyView(assetId(1)) }));
    },
  });
  const first = h.retry('node-image', 'result-1');
  const second = h.retry('node-image', 'result-1');
  gate.resolve();
  const results = await Promise.all([first, second]);
  assert.deepEqual(results.map((item) => item.available), [true, true]);
  assert.equal(h.calls.resolve.length, 1);
  assert.equal(h.calls.setNodes.length, 1);
  assert.equal(h.calls.revisions.length, 1);
});

test('同节点多个失效结果共享一次解析请求，并按各自结果分别回写', async () => {
  const node = imageNode();
  const gate = deferred();
  const h = setup({
    nodes: [node],
    resolveNodes: async (targetNodes) => {
      await gate.promise;
      return targetNodes.map((item) => enrich(item, {
        [assetId(1)]: readyView(assetId(1)),
        [assetId(2)]: readyView(assetId(2)),
      }));
    },
  });
  const first = h.retry('node-image', 'result-1');
  const second = h.retry('node-image', 'result-2');
  gate.resolve();
  const results = await Promise.all([first, second]);
  assert.deepEqual(results.map((item) => item.availability), ['ready', 'ready']);
  assert.equal(h.calls.resolve.length, 1);
  assert.equal(h.calls.setNodes.length, 2);
  assert.deepEqual(h.calls.revisions, [
    { nodeId: 'node-image', asset: assetId(1) },
    { nodeId: 'node-image', asset: assetId(2) },
  ]);
  const views = h.nodes[0].data.resultAssetViews;
  assert.deepEqual(views[assetId(1)], readyView(assetId(1)));
  assert.deepEqual(views[assetId(2)], readyView(assetId(2)));
});

test('解析响应中的额外资产不会写入节点运行态', async () => {
  const node = imageNode();
  const h = setup({
    nodes: [node],
    resolveNodes: (targetNodes) => targetNodes.map((item) => enrich(item, {
      [assetId(1)]: readyView(assetId(1)),
      [assetId(99)]: readyView(assetId(99)),
    })),
  });
  await h.retry('node-image', 'result-1');
  const data = h.nodes[0].data;
  assert.ok(data.resultAssetViews[assetId(1)]);
  assert.equal(data.resultAssetViews[assetId(99)], undefined);
  assert.notEqual(data.asset?.asset_id, assetId(99));
});

test('解析期间画布会话或登录账号变化时丢弃迟到结果', async () => {
  for (const change of ['canvas', 'auth']) {
    const node = imageNode();
    const gate = deferred();
    const h = setup({
      nodes: [node],
      resolveNodes: async (targetNodes) => {
        await gate.promise;
        return targetNodes.map((item) => enrich(item, { [assetId(1)]: readyView(assetId(1)) }));
      },
    });
    const pending = h.retry('node-image', 'result-1');
    if (change === 'canvas') h.switchOwner();
    else h.switchAuth();
    gate.resolve();
    await assert.rejects(pending, /画布会话已变化/);
    assert.equal(h.calls.setNodes.length, 0);
    assert.equal(h.calls.revisions.length, 0);
    assert.deepEqual(h.nodes[0].data.resultAssetViews[assetId(1)], node.data.resultAssetViews[assetId(1)]);
  }
});

test('解析期间节点被删除或结果发生变化时拒绝回写', async () => {
  const removedGate = deferred();
  const removed = setup({
    nodes: [imageNode()],
    resolveNodes: async (targetNodes) => {
      await removedGate.promise;
      return targetNodes.map((item) => enrich(item, { [assetId(1)]: readyView(assetId(1)) }));
    },
  });
  const removedPending = removed.retry('node-image', 'result-1');
  removed.removeNode('node-image');
  removedGate.resolve();
  await assert.rejects(removedPending, /已停止恢复素材/);
  assert.equal(removed.calls.setNodes.length, 0);
  assert.equal(removed.calls.revisions.length, 0);

  const changedGate = deferred();
  const original = imageNode();
  const changed = setup({
    nodes: [original],
    resolveNodes: async (targetNodes) => {
      await changedGate.promise;
      return targetNodes.map((item) => enrich(item, { [assetId(1)]: readyView(assetId(1)) }));
    },
  });
  const changedPending = changed.retry('node-image', 'result-1');
  changed.setNode({
    ...original,
    data: {
      ...original.data,
      nodeResults: {
        ...original.data.nodeResults,
        batches: original.data.nodeResults.batches.map((batch) => ({
          ...batch,
          results: batch.results.map((result) => result.id === 'result-1'
            ? { ...result, assetId: assetId(3) } : result),
        })),
      },
    },
  });
  changedGate.resolve();
  await assert.rejects(changedPending, /已停止恢复素材/);
  assert.equal(changed.calls.setNodes.length, 0);
  assert.equal(changed.calls.revisions.length, 0);
});

test('节点更新被拒绝时，缺少相同视图则失败，已有相同视图按幂等成功处理', async () => {
  const blockedNode = imageNode();
  const blocked = setup({
    nodes: [blockedNode],
    resolveNodes: (targetNodes) => targetNodes.map((item) => enrich(item, { [assetId(1)]: readyView(assetId(1)) })),
    setNodesImpl: () => false,
  });
  await assert.rejects(blocked.retry('node-image', 'result-1'), /当前节点已锁定/);
  assert.equal(blocked.calls.revisions.length, 0);
  assert.deepEqual(blocked.nodes[0].data.resultAssetViews[assetId(1)], blockedNode.data.resultAssetViews[assetId(1)]);

  const fresh = readyView(assetId(1));
  const stableNode = imageNode({ view: (asset) => asset === assetId(1) ? fresh : {
    availability: 'ready', url: `https://example.test/expired/${asset}.png`, expires_in: 1,
  } });
  const stable = setup({
    nodes: [stableNode],
    resolveNodes: (targetNodes) => targetNodes.map((item) => enrich(item, { [assetId(1)]: fresh })),
    setNodesImpl: () => false,
  });
  const result = await stable.retry('node-image', 'result-1');
  assert.deepEqual(result, { available: true, availability: 'ready' });
  assert.deepEqual(stable.calls.revisions, [{ nodeId: 'node-image', asset: assetId(1) }]);
});

test('解析结果保留合法过期时间，序列化和重试更新均不泄露运行态媒体地址', async () => {
  const node = imageNode();
  const h = setup({
    nodes: [node],
    resolveNodes: (targetNodes) => targetNodes.map((item) => enrich(item, {
      [assetId(1)]: readyView(assetId(1), { expires_in: 60 }),
    })),
  });
  await h.retry('node-image', 'result-1');
  const after = h.nodes[0];
  assert.equal(after.data.resultAssetViews[assetId(1)].expires_in, 60);
  const document = serializeCanvasDocument([after]);
  const serialized = JSON.stringify(document);
  assert.equal(serialized.includes('resultAssetViews'), false);
  assert.equal(serialized.includes('https://example.test'), false);
  assert.equal(serialized.includes('expires_in'), false);
  assert.equal(document.records[0].props.resultAssetViews, undefined);
  assert.equal(document.records[0].props.nodeResults.currentResultId, 'result-2');
  assert.deepEqual(document.records[0].props.nodeResults, node.data.nodeResults);

  const [resolved] = await resolveCanvasDocumentAssets('canvas-1', [node], async (_, ids) => ({
    items: ids.map((id) => ({
      asset_id: id, availability: 'ready', media_type: 'image',
      original_url: `/media/${id}.png`, expires_in: 90,
    })),
  }));
  assert.equal(resolved.data.resultAssetViews[assetId(1)].expires_in, 90);
  assert.equal(resolved.data.resultAssetViews[assetId(2)].expires_in, 90);
  const resolvedDocument = serializeCanvasDocument([resolved]);
  assert.equal(JSON.stringify(resolvedDocument).includes('expires_in'), false);
  assert.equal(JSON.stringify(resolvedDocument).includes('/media/'), false);
  assert.equal(resolvedDocument.records[0].props.resultAssetViews, undefined);
});
