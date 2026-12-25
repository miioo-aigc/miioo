import test from 'node:test';
import assert from 'node:assert/strict';
import { copyCanvasNodes, pasteCanvasNodes } from '../src/components/canvas/CanvasNodeActions.js';
import { syncMediaResults } from '../src/components/canvas/CanvasUploadHistory.js';
import { resolveCanvasDocumentAssets } from '../src/components/canvas/CanvasAssetResolver.js';
import { mergeCanvasResolvedAssetViews } from '../src/components/canvas/CanvasOperationGuards.js';
import { createCanvasNodeResults, commitCanvasResultBatch } from '../src/components/canvas/CanvasNodeResults.js';

const assetId = '12345678-1234-1234-1234-123456789012';
for (const media of ['video', 'audio']) {
  test(`${media}：目标画布没有新节点时不读写结果，确认保存后先登记再读取`, async () => {
    const node = { id: 'copy', type: media, data: { pendingMediaCopy: true, asset: { asset_id: assetId } } };
    const calls = [];
    const saved = { document: { records: [] }, nodeStates: [] };
    const sync = () => syncMediaResults(node, async () => {
      calls.push('读');
      return { outputVersion: 1, currentResultId: 'r', batches: [{ outputs: [{ resultId: 'r', assetId }] }] };
    }, async (id, version) => {
      calls.push('写');
      assert.equal(version, 0);
      return 1;
    }, () => true, saved);
    await assert.rejects(sync(), /尚未保存媒体节点/);
    assert.deepEqual(calls, []);
    saved.document.records.push({ id: node.id });
    await sync();
    saved.nodeStates.push({ nodeId: node.id, outputVersion: 1, currentResultId: 'r' });
    await sync();
    assert.deepEqual(calls, ['写', '读', '读']);
  });
  for (const source of ['generation', 'upload', 'legacy']) {
    test(`跨画布${media}恢复与新节点结果同步：${source}`, async () => {
      const data = { prompt: '片段', asset: { asset_id: assetId, asset_type: media, url: '/old' } };
      if (source !== 'legacy') data.nodeResults = commitCanvasResultBatch(createCanvasNodeResults(), {
        id: 'batch', source, requestedCount: 1, submittedAt: 1, completedAt: 2, taskIds: [],
        results: [{ id: 'original', index: 0, type: media, assetId }],
      });
      const position = { x: 0, y: 0 };
      const [node] = pasteCanvasNodes([], copyCanvasNodes([{ id: 'old', selected: true, type: media, position, data }]), position, () => 'new');
      assert.equal(node.data.pendingMediaCopy, true);
      assert.equal(node.data.asset.asset_type, media);
      assert.equal(node.data.asset.url, undefined);
      const [resolved] = await resolveCanvasDocumentAssets('target', [node], async () => ({ items: [
        { asset_id: assetId, media_type: media, availability: 'ready', playback_url: '/play', original_url: '/file' },
      ] }));
      assert.equal(mergeCanvasResolvedAssetViews(node, resolved).data.asset.url, '/play');
      let state = { outputVersion: 0, batches: [] };
      const append = async (id, version) => {
        assert.equal(id, assetId);
        assert.equal(version, 0);
        state = { outputVersion: 1, currentResultId: 'new', batches: [{ outputs: [{ resultId: 'new', assetId }] }] };
        return 1;
      };
      for (let i = 0; i < 2; i++) assert.equal((await syncMediaResults(node, async () => state, append, () => true)).currentResultId, 'new');
    });
  }
}
