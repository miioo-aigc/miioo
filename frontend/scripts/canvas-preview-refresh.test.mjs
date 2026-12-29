import test from 'node:test';
import assert from 'node:assert/strict';
import { imageResolver, needsRefresh } from '../src/components/canvas/CanvasPreviewRefresh.js';

const url = 'https://example.test/image?q-sign-time=1798522800%3B1798524000';
const asset = { asset_id: 'a', url, originalUrl: url, thumbnailUrl: 'thumb' };
test('按对象存储签名时间判断，提前五秒刷新', () => {
  assert.equal(needsRefresh(asset, url, Date.parse('2026-12-29T06:43:30Z')), true);
  assert.equal(needsRefresh(asset, url, 1798523994000), false);
  assert.equal(needsRefresh(asset, url, 1798523995000), true);
});
test('过期后双击取原图，不使用缩略图，重试再次解析', async () => {
  const stale = { ...asset, originalUrl: 'old', expiresAt: 1 };
  let count = 0;
  const resolve = imageResolver(stale, async () => ({ originalUrl: `new${++count}`, thumbnailUrl: 'thumb' }), true);
  assert.equal(await resolve('old'), 'new1');
  assert.equal(await resolve('old'), 'new2');
});
test('有效缩略图不发请求，失败后使用新地址', async () => {
  const resolve = imageResolver(asset, async () => ({ thumbnailUrl: 'fresh' }));
  assert.equal(await resolve('thumb'), 'thumb');
  assert.equal(await resolve('thumb'), 'fresh');
});
test('权限失效不能回退旧地址，本地文件不续签', async () => {
  const resolve = imageResolver({ ...asset, expiresAt: 1 }, async () => null);
  await assert.rejects(resolve('thumb'));
  assert.equal(imageResolver({ asset_id: 'a', url: 'blob:local' }, async () => null), undefined);
});
