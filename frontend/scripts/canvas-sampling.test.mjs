import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvasSampling } from '../src/components/canvas/CanvasPerformance.js';

test('空闲停止采样，交互共享一条采样循环，最后一个动画卸载后释放', () => {
  const queue = new Set();
  const sampling = createCanvasSampling(fn => { queue.add(fn); return fn; }, fn => queue.delete(fn), () => {});
  const advance = () => {
    assert.equal(queue.size, 1);
    const [fn] = queue;
    queue.clear();
    fn(performance.now() + 5000);
  };
  for (let i = 0; i < 111; i++) sampling.wake();
  advance();
  assert.equal(queue.size, 0);
  const release = sampling.retain();
  const second = sampling.retain();
  release();
  advance();
  assert.equal(queue.size, 1);
  sampling.pause(true);
  sampling.wake();
  assert.equal(queue.size, 0);
  sampling.pause(false);
  advance();
  second();
  advance();
  assert.equal(queue.size, 0);
});
