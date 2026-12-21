import { normalizeImageUpload } from '../src/utils/ImageFileFormat.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../src/api/' + path, import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replaceAll('export ', '');
function mediaHarness({ failUpload = false } = {}) {
  const calls = [];
  const controller = new AbortController();
  const env = {
    normalizeImageUpload,
    getAuthRequestSignal: signal => signal || controller.signal, getAuthSessionGeneration: () => 1,
    assertAuthSessionGeneration() {},
    requestJson: async (url, options) => {
      calls.push({ url, ...options });
      return url.endsWith('/uploads') ? { assetId: 'a', uploadUrl: 'https://cos.test/a', uploadHeaders: { 'x-cos-acl': 'private', 'x-cos-forbid-overwrite': 'true' } } : { assetId: 'a', status: 'ready' };
    },
    fetch: async (url, options) => { calls.push({ url, ...options }); return { ok: !failUpload, status: failUpload ? 403 : 200 }; },
  };
  const api = new Function(...Object.keys(env), read('MediaAssets.js') + ';return {apiUploadMediaAsset,apiResolveMediaDownload};')(...Object.values(env));
  return { api, calls, controller };
}
test('通用上传按票据、原样直传头、确认顺序执行且对象存储不带 Cookie', async () => {
  const h = mediaHarness();
  await h.api.apiUploadMediaAsset({ name: '中文.png', type: 'image/png', size: 1 });
  assert.deepEqual(h.calls.map(call => call.method), ['POST', 'PUT', 'POST']);
  assert.equal(h.calls[1].credentials, 'omit');
  assert.deepEqual(h.calls[1].headers, { 'x-cos-acl': 'private', 'x-cos-forbid-overwrite': 'true' });
  assert.equal(h.calls[0].body.filename, '中文.png');
  assert.deepEqual(h.calls[2].body, {});
});
test('取消、超限和上传失败不提交完成登记', async () => {
  const cancelled = mediaHarness(); cancelled.controller.abort();
  await assert.rejects(cancelled.api.apiUploadMediaAsset({ name: 'x', type: 'image/png', size: 1 }), { name: 'AbortError' });
  assert.equal(cancelled.calls.length, 0);
  const large = mediaHarness();
  await assert.rejects(large.api.apiUploadMediaAsset({ size: 1073741825 }), /大小/);
  assert.equal(large.calls.length, 0);
  const failed = mediaHarness({ failUpload: true });
  await assert.rejects(failed.api.apiUploadMediaAsset({ name: 'x', type: 'image/png', size: 1 }), /上传失败/);
  assert.equal(failed.calls.length, 2);
});
test('下载只发送稳定来源，不把临时 URL 作为身份', async () => {
  const h = mediaHarness();
  const source = { kind: 'generation_history', historyId: 'history' };
  await h.api.apiResolveMediaDownload(source);
  assert.deepEqual(h.calls[0].body, { source });
  assert.equal(h.calls[0].url, '/api/v1/downloads/resolve');
});
test('选择器个人库字段、面包屑和稳定资产身份正确投影，确认重新授权', async () => {
  const calls = [];
  const env = { URLSearchParams,
    requestJson: async (url) => { calls.push(url); return { items: [{ kind: 'item', libraryItemId: 'item', assetId: 'asset', mediaType: 'image', name: '图' }], breadcrumbs: [{ folderId: 'folder', name: '目录' }], nextCursor: 'cursor' }; },
    apiResolveMediaAssets: async body => { calls.push(body); return { assets: [{ assetId: 'asset', available: true, originalUrl: '/fresh' }] }; },
  };
  const api = new Function(...Object.keys(env), read('PickerMedia.js') + ';return {apiReadPickerPage,apiRefreshPickerSelection};')(...Object.values(env));
  const page = await api.apiReadPickerPage({ source: 'library', folderId: 'folder' });
  assert.match(calls[0], /folderId=folder/);
  assert.equal(page.items[0].id, 'item');
  assert.equal(page.items[0].asset_id, 'asset');
  assert.equal(page.breadcrumb[0].id, 'folder');
  const selected = await api.apiRefreshPickerSelection([{ ...page.items[0], pickerId: 'library_item:item' }]);
  assert.equal(selected[0].id, 'asset');
  assert.equal(selected[0].pickerId, 'library_item:item');
  assert.equal(selected[0].fullUrl, '/fresh');
});
