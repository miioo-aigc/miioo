import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvasChangeKey } from '../src/components/canvas/CanvasAutosave.js';

test('连续平移只处理一次节点内容，编辑及连线变化重新生成', () => {
  let calls = 0;
  const serialize = (nodes, edges, viewport) => ({ nodes, edges, viewport });
  const key = createCanvasChangeKey((...args) => { calls++; return serialize(...args); });
  const nodes = Array.from({ length: 111 }, (_, id) => ({ id }));
  const edges = [{ source: 1, target: 2 }];
  const check = (list, x) => {
    const viewport = { x, y: -5, zoom: 0.5 };
    assert.equal(key(list, edges.map(e => ({ ...e })), viewport), JSON.stringify(serialize(list, edges, viewport)));
  };
  for (let x = 0; x < 100; x++) check(nodes, x);
  assert.equal(calls, 1);
  edges[0].target = 3;
  check(nodes, 101);
  check([{ id: 0, label: '修改' }, ...nodes.slice(1)], 102);
  assert.equal(calls, 3);
});
