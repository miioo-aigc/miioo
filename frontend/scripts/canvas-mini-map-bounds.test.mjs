import test from 'node:test';
import assert from 'node:assert/strict';
import { fitMiniMapBounds, getMiniMapBounds } from '../src/components/canvas/CanvasMiniMapGeometry.js';

test('平移和缩放复用节点边界，节点移动后重新测量', () => {
  const nodes = Array.from({length: 111}, (_, x) => ({ x, y: -10, width: 64, height: 124 }));
  const bounds = getMiniMapBounds(nodes);
  assert.deepEqual(bounds, { left: 0, top: -10, right: 174, bottom: 114 });
  const view = { x: 20, y: 20, width: 30, height: 40 };
  assert.equal(fitMiniMapBounds(bounds, view).scale, 1);
  assert.equal(fitMiniMapBounds(bounds, { ...view, x: -174 }).scale, 2);
  assert.equal(fitMiniMapBounds(bounds, { ...view, width: 328 }).scale, 2);
  nodes[0].x = -174;
  assert.equal(fitMiniMapBounds(getMiniMapBounds(nodes), view).scale, 2);
  assert.equal(fitMiniMapBounds(getMiniMapBounds([]), view).scale, 40 / 124);
});
