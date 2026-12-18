import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnimationBudget } from '../src/components/canvas/CanvasAnimationBudget.js';

test('生成背景排队、离屏清理、重复释放和图形失效降级', () => {
  const budget = createAnimationBudget();
  const active = new Set();
  const join = (id) => budget.subscribe((on) => on ? active.add(id) : active.delete(id));
  const release = Array.from({ length: 6 }, (_, id) => join(id));
  assert.deepEqual([...active], [0, 1, 2]);
  release[3]();
  active.delete(1);
  release[1]();
  release[1]();
  assert.deepEqual([...active], [0, 2, 4]);
  budget.disable();
  join(6);
  assert.equal(active.size, 0);
});
