import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryQueue } from '../src/components/canvas/CanvasRecoveryQueue.js';

test('大量预览和动画共用分帧预算，已撤销的旧素材不会启动', () => {
  const frames = new Set();
  const enqueue = createRecoveryQueue(fn => { frames.add(fn); return fn; }, fn => frames.delete(fn));
  const started = [];
  const cancel = Array.from({ length: 201 }, (_, i) => enqueue(() => started.push(i)));
  cancel[2]();
  for (let i = 1; i <= 50; i++) {
    assert.equal(frames.size, 1);
    const [flush] = frames;
    frames.delete(flush);
    flush();
    assert.equal(started.length, i * 4);
  }
  assert.deepEqual(started, cancel.map((_, i) => i).filter(i => i !== 2));
  assert.equal(frames.size, 0);
  enqueue(() => assert.fail('卸载后不得恢复'))();
  assert.equal(frames.size, 0);
});
