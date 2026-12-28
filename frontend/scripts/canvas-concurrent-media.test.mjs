import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvasTextRequests } from '../src/components/canvas/CanvasTextRequests.js';
import { settleMedia, mediaSubmissionBlocked } from '../src/components/canvas/CanvasConcurrentMedia.js';
import { applyCanvasImageResult } from '../src/components/canvas/CanvasImageGeneration.js';
import { applyCanvasVideoResult } from '../src/components/canvas/CanvasVideoGeneration.js';

for (const media of ['image', 'video']) for (const order of [[1, 2], [2, 1]]) {
  test(media + ' 连续提交，完成顺序 ' + order, () => {
    const registry = createCanvasTextRequests();
    const plan = i => ({ requestId: 'request' + i, batchId: 'batch' + i, resultId: 'node', nodeId: 'node',
      media, sources: [], originalAssetId: null, snapshot: { prompt: '提示' + i, model: 'model', params: {}, inputs: [] },
      prompt: '提示' + i, model: 'model', params: {}, requestedCount: 1, submittedAt: Date.now() });
    const plans = [null, plan(1), plan(2)];
    const first = registry.start(plans[1]);
    assert.throws(() => registry.start(plans[2]));
    plans[1].taskIds = ['task1'];
    registry.start(plans[2]);
    plans[2].taskIds = ['task2'];
    let nodes = [{ id: 'node', type: media, data: { generating: true, generationRequestId: 'request2',
      generationTaskIds: ['task2'], prompt: '新草稿', creationPanelOpen: true } }];
    assert.equal(Boolean(mediaSubmissionBlocked(nodes[0].data)), false);
    registry.reconcile(nodes);
    assert.equal(first.signal.aborted, false);
    for (const i of order) {
      const asset = { url: 'https://example.org/' + i, asset_type: media, asset_id: '00000000-0000-4000-8000-00000000000' + i };
      Object.assign(plans[i], { outputIds: new Map([[0, 'result' + i]]), selectedOutputId: 'result' + i, outputVersion: i });
      nodes = settleMedia(nodes, plans[i], media === 'image' ? applyCanvasImageResult : applyCanvasVideoResult, asset);
      registry.finish(plans[i].requestId);
    }
    const data = nodes[0].data;
    assert.equal(data.nodeResults.batches.length, 2);
    assert.equal(data.nodeResults.currentResultId, 'result2');
    assert.equal(data.prompt, '新草稿');
    assert.equal(data.creationPanelOpen, true);
    assert.equal(data.generating, false);
  });
}
