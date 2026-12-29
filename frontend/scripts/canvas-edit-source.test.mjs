import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCanvasEditSource } from '../src/components/canvas/CanvasEditSource.js';

const stale = '/image?q-sign-time=1;2';
const signal = new AbortController().signal;
const success = () => new Response(new Blob(['image'], { type: 'image/png' }));

test('编辑跳过过期地址和预览图，仅请求更新后的原图', async () => {
  for (const imageUrl of [stale, '/preview']) {
    const calls = [];
    const url = await loadCanvasEditSource({ imageUrl, previewUrl: '/preview' }, async () => ({ originalUrl: '/fresh' }), signal,
      src => { calls.push(src); return success(); });
    URL.revokeObjectURL(url);
    assert.deepEqual(calls, ['/fresh']);
  }
});

test('有效地址直接读取，遇到拒绝访问仅重试一次', async () => {
  let count = 0;
  const renew = async () => { count++; return { originalUrl: '/fresh' }; };
  const url = await loadCanvasEditSource({ imageUrl: '/ok' }, renew, signal, success);
  URL.revokeObjectURL(url);
  assert.equal(count, 0);
  const calls = [];
  await assert.rejects(loadCanvasEditSource({ imageUrl: '/old' }, renew, signal, src => {
    calls.push(src); return new Response(null, { status: 403 });
  }));
  assert.deepEqual(calls, ['/old', '/fresh']);
  assert.equal(count, 1);
});

test('切换编辑对象后不再下载旧图，不接受只有缩略图的刷新结果', async () => {
  const controller = new AbortController();
  const card = { imageUrl: stale };
  await assert.rejects(loadCanvasEditSource(card, async () => {
    controller.abort(); return { originalUrl: '/fresh' };
  }, controller.signal, success), { name: 'AbortError' });
  await assert.rejects(loadCanvasEditSource(card, async () => ({ url: '/thumb' }), signal, success), /原图地址/);
});
