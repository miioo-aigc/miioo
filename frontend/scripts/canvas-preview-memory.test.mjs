import test from 'node:test';
import assert from 'node:assert/strict';
import { observePreview, releaseDetachedMedia } from '../src/components/canvas/UseCanvasPreview.js';
import { createWaveformCache } from '../src/components/canvas/CanvasWaveformCache.js';

test('快速返回不卸载，播放、定位、焦点及画中画受保护，离开后取消监听', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let emit, removed;
  const host = Object.assign(new EventTarget(), { matches: () => false });
  globalThis.IntersectionObserver = class {
    constructor(fn) { emit = near => fn([{ target: host, isIntersecting: near }]); }
    observe() {}
    unobserve(target) { removed = target; }
  };
  t.after(() => { delete globalThis.IntersectionObserver; });
  const current = { paused: true, currentTime: 0 };
  const values = [];
  const dispose = observePreview(host, value => values.push(value), { current });
  emit(true);
  emit(false);
  t.mock.timers.tick(1700);
  emit(true);
  t.mock.timers.tick(2000);
  for (const state of [{ paused: false }, { seeking: true }, { currentTime: 5 }, { ownerDocument: { pictureInPictureElement: current } }]) {
    Object.assign(current, state);
    emit(false);
    t.mock.timers.tick(2000);
    Object.assign(current, { paused: true, seeking: false, currentTime: 0, ownerDocument: null });
  }
  host.matches = () => true;
  emit(false);
  t.mock.timers.tick(2000);
  assert.deepEqual(values, [true, true]);
  host.matches = () => false;
  host.dispatchEvent(new Event('focusout'));
  t.mock.timers.tick(1800);
  assert.equal(values.at(-1), false);
  emit(true);
  Object.assign(current, { paused: false, currentTime: 10 });
  emit(false);
  t.mock.timers.tick(1800);
  assert.equal(values.at(-1), true);
  Object.assign(current, { paused: true, ended: true });
  host.dispatchEvent(new Event('ended'));
  t.mock.timers.tick(1800);
  assert.equal(values.at(-1), false);
  emit(false);
  dispose();
  emit(true);
  t.mock.timers.tick(2000);
  assert.equal(removed, host);
  assert.deepEqual(values, [true, true, false, true, false]);
});

test('媒体释放只清空已移除元素，不清空同步重挂元素', async () => {
  const calls = [];
  const media = { hasAttribute: () => true, pause: () => calls.push('pause'), removeAttribute: key => calls.push(key), load: () => calls.push('load') };
  releaseDetachedMedia(media);
  media.isConnected = true;
  await Promise.resolve();
  assert.deepEqual(calls, []);
  media.isConnected = false;
  releaseDetachedMedia(media);
  await Promise.resolve();
  assert.deepEqual(calls, ['pause', 'src', 'load']);
});

test('同源合并、并发上限、末位退出取消、错误可重试', async () => {
  const get = createWaveformCache();
  let count = 0;
  const load = signal => { count++; return new Promise(resolve => signal.addEventListener('abort', () => resolve())); };
  const a = get('a', load), b = get('a', load), c = get('c', load);
  assert.equal(a.result, b.result);
  assert.equal(get('d', load), undefined);
  await Promise.resolve();
  assert.equal(count, 2);
  a.release();
  a.release();
  b.release();
  c.release();
  await Promise.all([a.result, c.result]);
  assert.equal(await get('a', () => { throw Error(); }).result, undefined);
  assert.ok(await get('a', () => ({ levels: new Float32Array(2) })).result);
});

test('同源立即重播等待已取消解码退出，不复用取消结果或超出并发', async () => {
  const get = createWaveformCache();
  let finish;
  const old = get('a', () => new Promise(resolve => { finish = resolve; }));
  const busy = get('b', signal => new Promise(resolve => signal.addEventListener('abort', () => resolve())));
  await Promise.resolve();
  old.release();
  let starts = 0;
  const fresh = { levels: new Float32Array(4) };
  const next = get('a', () => { starts++; return fresh; });
  await Promise.resolve();
  assert.equal(starts, 0);
  assert.equal(get('c', () => fresh), undefined);
  finish({ levels: new Float32Array(2) });
  assert.equal(await old.result, undefined);
  assert.equal(get('a', () => fresh).result, next.result);
  assert.equal(await next.result, fresh);
  assert.equal(starts, 1);
  busy.release();
  await busy.result;
});

test('波形缓存按访问顺序淘汰，条目和字节双重限制', async () => {
  for (const [size, capacity] of [[4, 24], [1024 * 1024, 4]]) {
    const get = createWaveformCache();
    let count = 0;
    const load = () => { count++; return { levels: new Uint8Array(size) }; };
    for (let i = 0; i < capacity; i++) await get(String(i), load).result;
    await get('0', load).result;
    await get('new', load).result;
    await get('0', load).result;
    assert.equal(count, capacity + 1);
    await get('1', load).result;
    assert.equal(count, capacity + 2);
  }
});
