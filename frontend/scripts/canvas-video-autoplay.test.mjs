import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../src/components/canvas/UseCanvasVideoAutoplay.js', import.meta.url), 'utf8');
function setup() {
  const refs = [];
  let index = 0, cleanup, plays = 0;
  const listeners = new Map();
  const target = { closest: () => node };
  const container = { current: { closest: () => node } };
  let subscribed = false;
  const node = { contains: (value) => value === target };
  const video = { getAttribute: () => video.src, load() {} };
  const run = vm.runInNewContext(source.replace(/^import .*;$/gm, '').replace('export function', 'function') + '; useCanvasVideoAutoplay', {
    useRef: (value) => refs[index++] ||= { current: value },
    useEffect: (fn, deps) => {
      if (deps.length === 1) {
        if (!subscribed) cleanup = fn();
        subscribed = true;
      } else fn();
    },
    hasBlockingDialog: () => false,
    document: { addEventListener: (key, fn) => listeners.set(key, fn), removeEventListener: (key) => listeners.delete(key) },
    window: { addEventListener: (key, fn) => listeners.set(key, fn), removeEventListener: key => listeners.delete(key) },
  });
  return {
    render(active) { index = 0; run({ current: video }, container, active, '/video.mp4', () => { plays++; }, () => {}); },
    event(type, x = 0, outside = false) { listeners.get(type)?.({ target: outside ? {} : target, button: 0, pointerId: 1, clientX: x, clientY: 0 }); },
    plays: () => plays,
    dispose: () => cleanup?.(),
    listeners,
  };
}
test('取消、失焦、拖动或撤销选中后，下一次按下不会继承播放请求', () => {
  for (const reason of ['pointercancel', 'blur', 'pointermove', 'deselect', 'pointerdown']) {
    const p = setup();
    p.render(false); p.event('pointerdown'); p.render(true);
    if (reason === 'deselect') p.render(false);
    else p.event(reason, 20);
    p.event('pointerdown'); p.event('pointerup');
    assert.equal(p.plays(), 0, reason);
    p.render(false); p.event('keydown'); p.render(true);
    assert.equal(p.plays(), 1);
    p.dispose();
    assert.equal(p.listeners.size, 0);
  }
});
test('单击选中松开后播放，按下选中时不提前播放', () => {
  const player = setup(); player.render(false); player.event('pointerdown'); player.render(true);
  assert.equal(player.plays(), 0);
  player.event('pointerup'); assert.equal(player.plays(), 1);
});
test('拖动选中和移回原位都不触发播放，取消手势也不播放', () => {
  for (const cancel of [false, true]) {
    const player = setup(); player.render(false); player.event('pointerdown'); player.render(true);
    player.event('pointermove', 20); player.event(cancel ? 'pointercancel' : 'pointerup', 0);
    assert.equal(player.plays(), 0);
  }
});
test('键盘选中仍自动播放，已选中后拖动不重新启动播放', () => {
  const player = setup(); player.render(true); assert.equal(player.plays(), 1);
  player.event('pointerdown'); player.event('pointermove', 20); player.event('pointerup', 20);
  assert.equal(player.plays(), 1);
});

test('框选中及释放后更新选中态都不播放，之后单击仍能播放', () => {
  for (const afterRelease of [false, true]) {
    const player = setup();
    player.render(false);
    player.event('pointerdown', 0, true);
    player.event('pointermove', 50, true);
    if (afterRelease) player.event('pointerup', 50, true);
    player.render(true);
    if (!afterRelease) player.event('pointerup', 50, true);
    assert.equal(player.plays(), 0);
    player.render(false);
    player.event('pointerdown');
    player.render(true);
    player.event('pointerup');
    assert.equal(player.plays(), 1);
  }
});
test('框选后通过键盘重新选中可自动播放', () => {
  const player = setup(); player.render(false);
  player.event('pointerdown', 0, true); player.event('pointerup', 50, true);
  player.render(true); assert.equal(player.plays(), 0);
  player.render(false); player.event('keydown'); player.render(true);
  assert.equal(player.plays(), 1);
});

test('111 个视频只注册一组监听，按下只路由到命中节点，退出全部释放', () => {
  const events = new Map();
  const doc = {
    addEventListener(key, fn) { assert.ok(!events.has(key)); events.set(key, fn); },
    removeEventListener(key, fn) { if (events.get(key) === fn) events.delete(key); },
  };
  const subscribe = vm.runInNewContext(source.replace(/^import .*;$/gm, '').replace('export function', 'function') + '; subscribeGesture', {document: doc, window: doc});
  const calls = [];
  const items = Array.from({length:111}, (_, i) => {
    const node = {};
    const target = {closest: () => node};
    return {target, ...subscribe({current:target}, () => calls.push(i))};
  });
  assert.equal(events.size, 5);
  const event = {target:items[73].target, pointerId:1, button:0, clientX:5, clientY:5};
  events.get('pointerdown')(event);
  assert.equal(events.size, 6);
  events.get('pointerup')(event);
  assert.deepEqual(calls, [73]);
  events.get('pointerdown')(event);
  items.forEach(item => item.dispose());
  assert.equal(events.size, 0);
});
