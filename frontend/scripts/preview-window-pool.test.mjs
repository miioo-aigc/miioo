import assert from 'node:assert/strict';
import { test } from 'node:test';
import { previewWindowPool } from '../src/components/compositionEditor/PreviewWindowPool.js';

const windows = ['A', 'B', 'C', 'D', 'E'].map((id, index) => ({ start: index * 5, end: (index + 1) * 5, seg: { id, track: 'V1' } }));
const ids = (items) => items.map(item => item.seg.id);
test('顺播提前准备后两段，跨边界沿用同一窗口并释放远端片段', () => {
  assert.deepEqual(ids(previewWindowPool(windows, 0)), ['A', 'B', 'C']);
  assert.deepEqual(ids(previewWindowPool(windows, 5)), ['A', 'B', 'C', 'D']);
  assert.deepEqual(ids(previewWindowPool(windows, 10)), ['B', 'C', 'D', 'E']);
  assert.equal(previewWindowPool(windows, 5)[1], windows[1]);
});
test('跳转、空隙和多轨道分别保留邻近片段', () => {
  assert.deepEqual(ids(previewWindowPool(windows, 22)), ['D', 'E']);
  assert.deepEqual(previewWindowPool([], 0), []);
  const overlay = { start: 12, end: 18, seg: { id: 'overlay', track: 'V2' } };
  assert.ok(previewWindowPool([...windows, overlay], 0).includes(overlay));
  const gap = [windows[0], { ...windows[1], start: 8, end: 10 }];
  assert.deepEqual(ids(previewWindowPool(gap, 6)), ['A', 'B']);
});
