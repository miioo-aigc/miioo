import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';
import { buildAssetZip } from '../src/utils/AssetManifestZip.js';
import { recycleApi, downloadSource } from '../src/api/RecycleV1.js';
test('个人库回收快照按原件编号读取，三类媒体独立，重复原件去重，拒绝时保留列表', async () => {
  const calls = [];
  const types = ['image', 'audio', 'video', 'image', 'denied'];
  const api = recycleApi(async path => {
    if (path === '/v1/recycle-bin') return { items: types.map((type, i) => ({ kind: 'library_item', recycleBatchId: String(i), snapshot: { asset_id: type, media_type: type } })) };
    calls.push(path);
    const id = path.split('/').at(-1);
    if (id === 'denied') throw Object.assign(new Error(), { status: 403 });
    return { status: 'ready', assetId: id, contentType: id + '/x', playbackUrl: id === 'image' ? null : id, downloadUrl: 'original' };
  }, () => '', () => 'user');
  const { items } = await api.list();
  assert.deepEqual(items.map(x => x.media?.preview_url), ['original', 'audio', 'video', 'original', undefined]);
  assert.equal(calls.length, 4);
});
test('历史同名结果按历史编号匹配，跨账号不可复用，忽略输入参考图', async t => {
  const { historyOutputs } = await import('../src/api/RecycleV1.js');
  const memory = new Map();
  const previous = globalThis.sessionStorage;
  globalThis.sessionStorage = { getItem: k => memory.get(k), setItem: (k,v) => memory.set(k,v) };
  t.after(() => { globalThis.sessionStorage = previous; });
  let owner = 'one';
  const index = historyOutputs(() => owner);
  for (const id of ['a','b']) index.remember({ historyId: id, assetId: 'image-' + id, mediaType: 'image' });
  const row = { kind: 'history', rootId: 'b', snapshot: { source: { assetId: 'input' }, displayName: '同名' } };
  const api = recycleApi(async path => path.startsWith('/v1/recycle-bin') ? { items: [row] } : { assetId: 'image-b', status: 'ready', contentType: 'image/png', downloadUrl: 'photo' }, () => '', () => owner, index);
  assert.equal((await api.list()).items[0].media?.preview_url, 'photo');
  owner = 'two';
  assert.equal((await api.list()).items[0].media, undefined);
});
test('同批删除的有图和空文件夹按原目录身份展示，刷新后重签且不跨账号', async t => {
  const { rememberFolderCover } = await import('../src/utils/RecycleFolderCovers.js');
  const previous = globalThis.sessionStorage;
  const memory = new Map();
  globalThis.sessionStorage = { getItem: k => memory.get(k), setItem: (k,v) => memory.set(k,v), removeItem: k => memory.delete(k) };
  t.after(() => { globalThis.sessionStorage = previous; });
  rememberFolderCover('a', '01-1', [{ assetId: 'photo', type: 'image', url: 'expired' }]);
  rememberFolderCover('a', '01-2', []);
  assert.ok(![...memory.values()].join('').includes('expired'));
  let owner = 'a';
  const api = recycleApi(async path => path === '/v1/recycle-bin' ? { items: ['01-2', '01-1'].map(rootId => ({ rootId, kind: 'folder', recycleBatchId: 'batch-' + rootId })) } : { assetId: 'photo', contentType: 'image/png', status: 'ready', downloadUrl: 'fresh' }, () => '', () => [owner, 1]);
  const page = await api.list();
  assert.equal(page.items[0].images, undefined);
  assert.equal(page.items[1].images[0].url, 'fresh');
  owner = 'b';
  assert.equal((await api.list()).items[1].images, undefined);
});

test('清单保留空目录、中文路径和同一资产的两个逻辑文件', async () => {
  const files = ['甲/图.png', '乙/图.png'].map(path => ({ path, size: 3 }));
  const blob = await buildAssetZip({ directories: [{ path: '空目录' }], files }, async () => new Blob(['abc']));
  const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  assert.deepEqual(Object.keys(entries), ['空目录/', '甲/图.png', '乙/图.png']);
  assert.equal(new TextDecoder().decode(entries['乙/图.png']), 'abc');
});

test('路径越界、取消和文件截断都不会生成残缺包', async () => {
  const pack = (path, signal) => buildAssetZip({ directories: [], files: [{ path, size: 2 }] }, async () => new Blob(['a']), signal);
  await assert.rejects(pack('../x'), /路径/);
  await assert.rejects(pack('x', AbortSignal.abort()), { name: 'AbortError' });
  await assert.rejects(pack('x'), /完整/);
});

test('恢复按批次重试，保留改名和回退目录结果', async () => {
  const calls = [];
  const api = recycleApi(async (path, options) => {
    calls.push(options.body);
    if (calls.length === 1) throw new TypeError('断网');
    return { items: [{ recycleBatchId: 'batch', actualPath: [], actualName: '测试 副本', renamed: true, fallbackToRoot: true }] };
  }, () => '', () => 'a');
  await assert.rejects(api.restore(['batch']));
  const result = await api.restore(['batch']);
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(result.items[0].actual_path, '我的资产/测试 副本');
  assert.deepEqual(downloadSource({ resource_type: 'library_folder', resource_id: 'dir' }), { kind: 'folder', folderId: 'dir' });
});

test('回收站按批次映射真实预览，缺图时不借用其他记录', async () => {
  const items = [{ recycleBatchId: 'a', preview: { originalUrl: 'original' } },
    { recycleBatchId: 'b', snapshot: { preview: { thumbnailUrl: 'thumb' } } },
    { recycleBatchId: 'c', snapshot: { mediaType: 'image' } }];
  const api = recycleApi(async () => ({ items }), () => '', () => 'user');
  const page = await api.list();
  assert.deepEqual(page.items.map(x => x.media?.preview_url), ['original', 'thumb', undefined]);
});
