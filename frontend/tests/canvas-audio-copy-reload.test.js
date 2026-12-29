import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { getCanvasResultAudioTranscript } from '../src/components/canvas/CanvasNodeResults.js';

const server = await createServer({ root: new URL('../', import.meta.url).pathname, configFile: false,
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
test.after(() => server.close());
const { restoreCanvasOutputs } = await server.ssrLoadModule('/src/components/canvas/CanvasOutputRecovery.js');

const assetId = '06aa9712-218c-41f4-8b3b-38630c8040d0';
async function reload(summary = {}, transcript) {
  const node = { id: 'copy', type: 'audio', data: { prompt: '修改后的提示词' } };
  const state = { nodeId: node.id, outputVersion: 2, currentResultId: 'selected' };
  const currentResult = { assetId, transcript: '原始台词' };
  const [restored] = await restoreCanvasOutputs('target', [node], [{ ...state, currentResult, ...summary }],
    undefined, () => true, async () => ({ ...state, batches: [{ batchId: 'import', createdAt: '2026-01-01T00:00:00Z',
      outputs: [{ resultId: 'selected', index: 0, assetId, transcript }] }] }));
  return getCanvasResultAudioTranscript(restored.data.nodeResults, restored.data.asset);
}

test('跨画布音频刷新后从匹配的当前结果恢复台词，优先使用结果明细', async () => {
  assert.equal(await reload(), '原始台词');
  assert.equal(await reload({}, '明细台词'), '明细台词');
});

test('音频刷新不使用旧版本、其他素材或可编辑提示词补台词', async () => {
  assert.equal(await reload({ outputVersion: 1 }), '');
  assert.equal(await reload({ currentResultId: 'other' }), '');
  assert.equal(await reload({ currentResult: { assetId: 'other', transcript: '其他台词' } }), '');
  assert.equal(await reload({ currentResult: { assetId } }), '');
});
