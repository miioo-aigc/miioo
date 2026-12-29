import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { createImagePreviewLoad, reportImagePreviewReady } from '../src/utils/ImagePreviewLoad.js';

function makeNetwork() {
  return Object.assign(new EventTarget(), { document: new EventTarget(), navigator: { onLine: true } });
}

function counts(network) {
  return ['offline', 'online', 'focus', 'miioo-image-preview-ready'].map(name =>
    getEventListeners(network, name).length).concat(getEventListeners(network.document, 'visibilitychange').length);
}

test('111 个预览共享监听，切换画布分批退出不影响其他会话', () => {
  const network = makeNetwork();
  const create = (src, automaticRecovery) => createImagePreviewLoad({ network, src, automaticRecovery, onChange() {} });
  const previous = Array.from({ length: 111 }, (_, i) => create(String(i), true));
  assert.deepEqual(counts(network), [1, 1, 1, 1, 1]);
  const next = create('0', true);
  const ordinary = create('1', false);
  for (const item of previous) item.dispose();
  assert.deepEqual(counts(network), [1, 1, 1, 1, 1]);
  next.dispose();
  next.dispose();
  assert.deepEqual(counts(network), [1, 1, 0, 0, 0]);
  ordinary.dispose();
  assert.deepEqual(counts(network), [0, 0, 0, 0, 0]);
});

test('同地址主图和回退图恢复，其他地址等待重连，旧画布不重试', async t => {
  const network = makeNetwork();
  const calls = [];
  function create(src, fallbackSrc) {
    const loader = createImagePreviewLoad({ network, src, fallbackSrc, automaticRecovery: true,
      retryDelays: [], resolveSrc(url) { calls.push([src, url]); return null; }, onChange() {} });
    t.after(() => loader.dispose());
    loader.start();
    return loader;
  }
  const old = create('old', 'full');
  create('full', 'full');
  create('thumb', 'full');
  create('other');
  await wait(0);
  calls.length = 0;
  reportImagePreviewReady('full', network);
  old.dispose();
  await wait(600);
  assert.deepEqual(calls.sort(), [['full', 'full'], ['thumb', 'full']]);
  network.navigator.onLine = false;
  network.dispatchEvent(new Event('offline'));
  network.navigator.onLine = true;
  network.dispatchEvent(new Event('online'));
  await wait(600);
  assert.deepEqual(calls.slice(2), [['other', 'other']]);
});
