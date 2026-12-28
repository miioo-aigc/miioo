import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareCanvasNodes } from '../src/components/canvas/CanvasNodeReuse.js';

const make = (version, open) => Array.from({ length: 111 }, (_, id) => ({
  id: String(id), position: { x: id, y: 10 },
  data: { moreOpen: open === id, resultMediaRevisions: {}, references: [], onRename: label => [id, version, label] },
}));

test('111 个节点只替换菜单变化项，未提交渲染不覆盖回调', () => {
  const cache = {};
  const a = prepareCanvasNodes(null, make(1));
  a.commit(cache);
  const b = prepareCanvasNodes(cache.current, make(2));
  assert.equal(a.nodes, b.nodes);
  const rename = a.nodes[5].data.onRename;
  assert.deepEqual(rename('新名称'), [5, 1, '新名称']);
  b.commit(cache);
  assert.deepEqual(rename('新名称'), [5, 2, '新名称']);
  const c = prepareCanvasNodes(cache.current, make(3, 2));
  assert.equal(c.nodes.filter((node, i) => node === b.nodes[i]).length, 110);
  c.commit(cache);
  const d = prepareCanvasNodes(cache.current, make(4, 3));
  assert.equal(d.nodes.filter((node, i) => node === c.nodes[i]).length, 109);
});

test('移动、素材变化、移除操作、顺序和删除均传给引擎', () => {
  const cache = {};
  const a = prepareCanvasNodes(null, make(1));
  a.commit(cache);
  const input = make(2);
  input[1].position.x++;
  input[2].data.resultMediaRevisions.main = 1;
  delete input[3].data.onRename;
  input.pop();
  const b = prepareCanvasNodes(cache.current, input.reverse());
  assert.equal(b.nodes.length, 110);
  assert.equal(b.nodes[0], a.nodes[109]);
  assert.equal(b.nodes[108].position.x, 2);
  assert.equal(b.nodes[107].data.resultMediaRevisions.main, 1);
  assert.equal(b.nodes[106].data.onRename, undefined);
  b.commit(cache);
  assert.equal(cache.current.entries.has('110'), false);
});
