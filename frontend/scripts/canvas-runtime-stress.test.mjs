import test from 'node:test';
import assert from 'node:assert/strict';
import { createGeometrySelector } from '../src/components/canvas/CanvasMiniMapGeometry.js';
import { createDurationProbes } from '../src/components/canvas/CanvasDurationProbes.js';
import { prepareCanvasNodes } from '../src/components/canvas/CanvasNodeReuse.js';
import { createCanvasSampling } from '../src/components/canvas/CanvasPerformance.js';
import { createSnapSession, measureCanvasSnapFrames } from '../src/components/canvas/CanvasSnapMeasurements.js';
import { watchCanvasPlayback } from '../src/components/canvas/CanvasVideoInteraction.js';

test('未选中直接播放等待续期时可被打断，激活卡片内部点击不暂停，卸载清理', () => {
  const doc = globalThis.document = new EventTarget();
  const win = globalThis.window = new EventTarget();
  try {
    let pauses = 0;
    const ref = { current: { contains: target => target === doc } };
    for (const [target, name] of [[doc,'pointerdown'], [win,'blur'], [doc,'canvas-media-preview-open']]) {
      const before = pauses;
      const dispose = watchCanvasPlayback(false, ref, () => pauses++);
      target.dispatchEvent(new Event(name));
      target.dispatchEvent(new Event(name));
      assert.equal(pauses, before + 1);
      dispose();
    }
    const dispose = watchCanvasPlayback(true, ref, () => pauses++);
    doc.dispatchEvent(new Event('pointerdown'));
    assert.equal(pauses, 3);
    win.dispatchEvent(new Event('blur'));
    dispose();
    win.dispatchEvent(new Event('blur'));
    assert.equal(pauses, 4);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
  }
});

test('吸附会话复用布局，尺寸和结构改变后重读，结束释放观察', () => {
  let resize, reads = 0, changes = [], observing = false;
  const frame = { offsetWidth: 10, offsetHeight: 5, closest: () => node };
  const node = { dataset: { id: 'a' }, querySelector: () => frame };
  const host = { querySelectorAll() { reads++; return [node]; } };
  globalThis.ResizeObserver = class {
    constructor(fn) { resize = fn; }
    observe() { observing = true; }
    disconnect() { observing = false; }
  };
  globalThis.MutationObserver = class {
    observe() {}
    disconnect() {}
    takeRecords() { return changes.splice(0); }
  };
  try {
    const session = createSnapSession(host, 1);
    session.read();
    resize([{ target: frame }]);
    for (let i = 0; i < 111; i++) session.read();
    assert.equal(reads, 1);
    frame.offsetWidth++;
    resize([{ target: frame }]);
    assert.equal(session.read().get('a').width, 11);
    changes.push({});
    node.dataset.id = 'b';
    assert.ok(session.read().has('b'));
    assert.equal(reads, 3);
    session.dispose();
    assert.equal(observing, false);
  } finally {
    delete globalThis.ResizeObserver;
    delete globalThis.MutationObserver;
  }
});

for (const count of [111, 500]) test(`${count} 个节点连续平移及原地几何更新`, () => {
  const list = Array.from({ length: count }, (_, id) => ({ id, data: {}, measured: {width: 5}, internals: {positionAbsolute: {x:id,y:0}} }));
  const state = { nodeLookup: new Map(list.map(n => [n.id,n])) };
  const select = createGeometrySelector();
  const first = select(state);
  const cache = {};
  const batch = prepareCanvasNodes(null, list);
  batch.commit(cache);
  for (let i = 0; i < 2000; i++) {
    state.transform = [i,0,1];
    assert.equal(select(state), first);
    assert.equal(prepareCanvasNodes(cache.current, list).nodes, batch.nodes);
  }
  list[2].measured.width++;
  list[1].internals.positionAbsolute.x++;
  const next = select(state);
  assert.equal(next[2].width, 6);
  assert.equal(next[1].x, 2);
  assert.equal(next[3], first[3]);
  state.nodeLookup.delete(1);
  assert.equal(select(state).length, count - 1);
});

test('吸附每次只读一次宽高，重新布局可见', () => {
  let reads = 0, width = 15;
  const container = { querySelectorAll: () => [{dataset:{id:'n'},querySelector:()=>({get offsetWidth(){reads++;return width;},offsetHeight:10})}] };
  assert.equal(measureCanvasSnapFrames(container).get('n').width, 15);
  width++;
  assert.equal(measureCanvasSnapFrames(container).get('n').width, 16);
  assert.equal(reads, 2);
});

test('100 次退出及换源，移动不重建探测器，迟到结果不回写', () => {
  let open = 0;
  for (let i=0;i<100;i++) {
    const media = [];
    const probes = createDurationProbes(() => {
      open++;
      const el = {duration:3,removeAttribute(){},load(){open--;}};
      media.push(el);
      return el;
    }, asset => asset.duration_ms);
    const sync = url => probes.sync([{type:'clip',data:{referenceInputs:[{sourceId:'v'}]}},{id:'v',type:'video',data:{asset:{url}}}], () => assert.fail('旧结果写回'));
    for (let j=0;j<111;j++) sync('a');
    const late = media[0].onloadedmetadata;
    sync('b');
    late();
    assert.equal(media.length, 2);
    probes.dispose();
    assert.equal(open, 0);
  }
});

test('正常时长只写回一次，失败和取消释放媒体', () => {
  let el, released = 0;
  let nodes = [{type:'clip',data:{referenceInputs:[{sourceId:'a'}]}},{id:'a',type:'audio',data:{asset:{url:'audio'}}}];
  const p = createDurationProbes(() => (el = {duration:2,removeAttribute(){},load(){released++;}}), a=>a.duration_ms);
  const sync = () => p.sync(nodes, fn => {nodes = fn(nodes);});
  sync(); el.onerror(); sync(); p.sync([], null); sync(); el.onloadedmetadata(); sync(); p.dispose();
  assert.equal(released, 2);
  assert.equal(nodes[1].data.asset.duration_ms, 2000);
});

test('111 个剪辑来源最多四个探测，失败不因拖动重试，取消清空队列', () => {
  const media = [];
  let active = 0;
  const probes = createDurationProbes(() => {
    active++;
    const m = { removeAttribute() {}, load() { active--; } };
    media.push(m);
    return m;
  }, () => 0);
  const sources = Array.from({length:111}, (_,id) => ({id,type:'video',data:{asset:{url:`v${id}`}}}));
  const nodes = [...sources,{type:'clip',data:{referenceInputs:sources.map(({id})=>({sourceId:id}))}}];
  probes.sync(nodes);
  assert.equal(active, 4);
  const late = media[0].onerror;
  late(); late(); probes.sync(nodes);
  assert.equal(media.length, 5);
  assert.equal(media[4].src, 'v4');
  assert.equal(active, 4);
  probes.dispose();
  assert.equal(active, 0);
});

test('模拟一小时动画采样，始终只有一条循环，结束后归零', () => {
  let callback;
  const s = createCanvasSampling(fn => {assert.equal(callback, undefined);callback=fn;return 1;},()=>{callback=undefined;},()=>{});
  const release = s.retain();
  const start = performance.now();
  for(let i=0;i<216000;i++) { const fn=callback;callback=undefined;fn(start+i*1000/60); }
  release();
  const fn=callback;callback=undefined;fn(performance.now()+5000);
  assert.equal(callback, undefined);
});
test('前四个来源满三十秒释放，排队项接续，迟到的时长不写回', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const media = [];
  let released = 0;
  const probes = createDurationProbes(() => {
    const el = {duration:5, removeAttribute(){}, load(){released++;}};
    media.push(el);
    return el;
  }, () => 0);
  const sources = Array.from({length:5}, (_,id) => ({id,type:'video',data:{asset:{url:`v${id}`}}}));
  const nodes = [...sources,{type:'clip',data:{referenceInputs:sources.map(({id})=>({sourceId:id}))}}];
  probes.sync(nodes, () => assert.fail('超时后不应写回'));
  const late = media[0].onloadedmetadata;
  t.mock.timers.tick(29999);
  assert.equal(media.length, 4);
  assert.equal(released, 0);
  t.mock.timers.tick(1);
  assert.equal(released, 4);
  assert.equal(media[4].src, 'v4');
  late(); probes.sync(nodes); probes.dispose();
  t.mock.timers.tick(30000);
  assert.equal(released, 5);
  assert.equal(media.length, 5);
});
