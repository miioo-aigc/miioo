import test from 'node:test';
import assert from 'node:assert/strict';
import { createFilmstrips, extractFrames } from '../src/components/compositionEditor/VideoFilmstrip.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
test('重签复用，裁剪和变速使用新采样结果', async () => {
  let calls = 0;
  const request = createFilmstrips(async () => [++calls]);
  const clip = { assetId: 'a', src: 'one', offset: 2, duration: 3, speed: 1 };
  const results = [];
  for (const change of [{}, { src: 'two' }, { offset: 1 }, { speed: 2 }]) {
    request({ ...clip, ...change }, frames => results.push(...frames));
    await tick();
  }
  assert.deepEqual(results, [1, 1, 2, 3]);
});

test('限制并发、共享任务，取消最后一个订阅才释放，排队取消不再派发', async () => {
  const started = [];
  const request = createFilmstrips((clip, signal) => new Promise((resolve, reject) => {
    started.push(clip.src);
    signal.addEventListener('abort', () => reject(signal.reason));
  }));
  const subscribe = src => request({ src }, () => assert.fail());
  const [a, copy, b, c, d] = ['a', 'a', 'b', 'c', 'd'].map(subscribe);
  a(); c(); await tick();
  assert.deepEqual(started, ['a', 'b']);
  copy(); await tick();
  assert.deepEqual(started, ['a', 'b', 'd']);
  b(); d(); await tick();
});

test('按裁剪和倍速取五个中点，成功和失败均释放视频', async t => {
  const times = [];
  let released = 0;
  class Video extends EventTarget {
    videoWidth = 1920; videoHeight = 1080; duration = 30;
    set src(value) { queueMicrotask(() => this.dispatchEvent(new Event(value))); }
    set currentTime(time) { times.push(time); queueMicrotask(() => this.dispatchEvent(new Event('seeked'))); }
    removeAttribute() {}
    load() { released++; }
  }
  const previous = globalThis.document;
  t.after(() => { globalThis.document = previous; });
  globalThis.document = { createElement: tag => tag === 'video' ? new Video() : { getContext: () => ({ drawImage() {} }), toDataURL: () => 'frame' } };
  const signal = new AbortController().signal;
  const frames = await extractFrames({ src: 'loadedmetadata', offset: 4, duration: 5, speed: 2 }, signal);
  assert.equal(frames.length, 5);
  assert.deepEqual(times, [5, 7, 9, 11, 13]);
  await assert.rejects(extractFrames({ src: 'error' }, signal));
  assert.equal(released, 2);
});
