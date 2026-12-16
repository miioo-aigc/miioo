import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompositionImportQueue } from '../src/components/compositionEditor/CompositionImportQueue.js';
import { readMediaDuration } from '../src/utils/ReadMediaDuration.js';
const tick = () => new Promise(resolve => setImmediate(resolve));

test('首批未完成也可追加，共享三个处理名额，失败不清空其他占位或阻塞后续文件', async () => {
  const controls = new Map();
  const completed = [], errors = [], started = [];
  let pending = [], running = 0, maximum = 0;
  const queue = createCompositionImportQueue({
    processItem: async item => {
      started.push([item.name, item.type]);
      maximum = Math.max(maximum, ++running);
      try { return await new Promise((resolve, reject) => controls.set(item.name, { resolve, reject })); }
      finally { running--; }
    },
    onChange: items => { pending = items; },
    onComplete: result => completed.push(result),
    onError: (item, error) => errors.push([item.name, error.message]),
  });
  queue.enqueue([{ name: '视频1', type: 'video', source: 'local' }, { name: '视频2', type: 'video', source: 'local' }]);
  await tick();
  queue.enqueue([{ name: '图片3', type: 'image', source: 'local' }, { name: '音频4', type: 'audio', source: 'local' }]);
  await tick();
  assert.deepEqual(started, [['视频1', 'video'], ['视频2', 'video'], ['图片3', 'image']]);
  assert.equal(pending.length, 4);
  assert.equal(new Set(pending.map(item => item.id)).size, 4);
  controls.get('视频2').reject(new Error('文件校验失败'));
  await tick();
  assert.deepEqual(errors, [['视频2', '文件校验失败']]);
  assert.equal(started.at(-1)[0], '音频4');
  assert.deepEqual(pending.map(item => item.name), ['视频1', '图片3', '音频4']);
  controls.get('音频4').resolve('音频结果');
  controls.get('视频1').resolve('视频结果');
  controls.get('图片3').resolve('图片结果');
  await tick();
  assert.equal(maximum, 3);
  assert.equal(completed.length, 3);
  assert.deepEqual(pending, []);
  queue.stop();
});

test('离开工程停止排队并中止在途请求，迟到结果不写入新工程', async () => {
  let finish, signal, started = 0;
  const completed = [], changes = [], errors = [];
  const queue = createCompositionImportQueue({ concurrency: 1,
    processItem: (_item, currentSignal) => { started++; signal = currentSignal; return new Promise(resolve => { finish = resolve; }); },
    onChange: items => changes.push(items), onComplete: item => completed.push(item), onError: error => errors.push(error),
  });
  queue.enqueue([{ name: '在途', type: 'video' }, { name: '排队', type: 'image' }]);
  await tick();
  queue.stop();
  const count = changes.length;
  assert.equal(signal.aborted, true);
  finish('旧工程结果');
  queue.enqueue([{ name: '离开后追加', type: 'audio' }]);
  await tick();
  assert.equal(started, 1);
  assert.deepEqual(completed, []);
  assert.deepEqual(errors, []);
  assert.equal(changes.length, count);
});

test('账号/工程归属变化后不派发剩余任务、不调用回写', async () => {
  let current = true, finish, started = 0;
  const completed = [];
  const queue = createCompositionImportQueue({ concurrency: 1, isCurrent: () => current,
    processItem: () => { started++; return new Promise(resolve => { finish = resolve; }); },
    onChange: () => {}, onComplete: item => completed.push(item), onError: () => {},
  });
  queue.enqueue([{ name: '旧账号文件' }, { name: '尚未开始' }]);
  await tick();
  current = false;
  finish('旧账号结果');
  await tick();
  assert.equal(started, 1);
  assert.deepEqual(completed, []);
  queue.stop();
});

test('取消本地媒体时长读取释放视频节点和对象地址', async () => {
  const previousDocument = globalThis.document;
  const previousCreate = URL.createObjectURL, previousRevoke = URL.revokeObjectURL;
  const released = [];
  const media = { removeAttribute: name => released.push(name), load: () => released.push('load') };
  globalThis.document = { createElement: () => media };
  URL.createObjectURL = () => 'blob:test-media';
  URL.revokeObjectURL = url => released.push(url);
  try {
    const controller = new AbortController();
    const promise = readMediaDuration({}, 'video', { signal: controller.signal });
    controller.abort();
    await assert.rejects(promise, { name: 'AbortError' });
    assert.deepEqual(released, ['src', 'load', 'blob:test-media']);
    assert.equal(media.onloadedmetadata, null);
    assert.equal(media.onerror, null);
  } finally {
    globalThis.document = previousDocument;
    URL.createObjectURL = previousCreate;
    URL.revokeObjectURL = previousRevoke;
  }
});

