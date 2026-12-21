import test from 'node:test';
import assert from 'node:assert/strict';
import { syncMediaResults } from '../src/components/canvas/CanvasUploadHistory.js';

for (const type of ['image', 'video', 'audio']) {
  test(`${type} 保存连续替换，部分失败后重试不重复追加`, async () => {
    const node = { type, data: { nodeResults: { currentResultId: 'b', batches: ['a', 'b'].map(id => ({
      source: 'upload', results: [{ id, assetId: id }],
    })) } } };
    const outputs = [];
    const read = async () => ({ outputVersion: outputs.length, currentResultId: outputs.at(-1)?.resultId, batches: [{ outputs: [...outputs] }] });
    let fail = true;
    const append = async (assetId, version) => {
      assert.equal(version, outputs.length);
      if (assetId === 'b' && fail) throw new Error('中断');
      return outputs.push({ assetId, resultId: 'remote-' + assetId });
    };
    const save = () => syncMediaResults(node, read, append, () => true);
    await assert.rejects(save, /中断/);
    fail = false;
    assert.equal((await save()).currentResultId, 'remote-b');
    await save();
    assert.deepEqual(outputs.map(o => o.assetId), ['a', 'b']);
  });
}
