import test from 'node:test';
import assert from 'node:assert/strict';
import { createEdgeGraph, createEdgeDisplay } from '../src/components/canvas/CanvasEdgeDisplay.js';

test('移动和选中不重建关系，业务数据变化重新计算', () => {
  let builds = 0;
  const select = createEdgeGraph(() => ++builds);
  const node = { id: 'a', type: 'video', data: {} };
  for (let i = 0; i < 111; i++) assert.equal(select([{ ...node, position: {x:i}, selected: !!i }]), 1);
  assert.equal(select([{ ...node, data: { videoSourceIds: ['b'] } }]), 2);
  assert.equal(select([]), 3);
});

test('500 条连线切换悬停只重建两条，选中、流光、超限、删除和重排可见', () => {
  let deleted;
  const display = createEdgeDisplay(null, null, id => { deleted = id; });
  const edges = Array.from({length:500}, (_, i) => ({id:i, source:i, target:i+1}));
  const active = new Set();
  const first = display(edges, active, 5, []);
  const next = display(edges, active, 9, []);
  assert.equal(next.filter((e,i) => e === first[i]).length, 498);
  assert.equal(first[5].data.highlighted, true);
  assert.equal(next[5].data.highlighted, false);
  active.add(9);
  assert.equal(display(edges, active, null, []), next);
  const pulse = {source:1, target:2};
  const animated = display(edges, active, null, [pulse]);
  assert.deepEqual(animated[1].data.pulses, [pulse]);
  assert.equal(animated[2], next[2]);
  const changed = edges.slice(1);
  changed[1] = {...changed[1], data:{overflow:true}};
  const final = display(changed, active, null, []);
  assert.equal(final.length, 499);
  assert.equal(final[0].data.pulses.length, 0);
  assert.equal(final[1].data.overflow, true);
  assert.equal(final[2], next[3]);
  final[2].data.onDelete(3);
  assert.equal(deleted, 3);
});
test('连线隐藏、层级和附加字段变化或移除不能复用旧展示', () => {
  const display = createEdgeDisplay();
  const edge = {id:'a', source:'b', target:'c', style:{width:1}};
  const show = value => display([value], new Set(), null, [] )[0];
  const first = show(edge);
  assert.equal(show({...edge, style:{width:1}}), first);
  assert.equal(show({...edge, hidden:true}).hidden, true);
  assert.equal(show({...edge, hidden:false}).hidden, false);
  assert.equal(show({...edge, zIndex:3}).zIndex, 3);
  assert.equal(Object.hasOwn(show(edge), 'zIndex'), false);
});
