import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useCreationReferenceAvailability } from '../src/components/creation/useCreationReferenceAvailability.js';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';
import { createConversationAdapter } from '../src/api/CreationConversationAdapter.js';
import { createCreationConversationController } from '../src/components/creation/CreationConversationController.js';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';

const server = await createTestViteServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom',
});
after(() => server.close());
const { creationConversationTransport: transport } = await server.ssrLoadModule('/src/api/CreationConversationHttp.js');
const { buildCreationVideoReeditPrefill, buildCreationImageReeditPrefill } = await server.ssrLoadModule('/src/utils/creationDetailAdapter.js');

test('只有草稿恢复按需请求预览，普通资产与认证素材分别解析', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return Response.json({
      assets: [{ assetId: 'image', available: true, originalUrl: '/new.png', thumbnailUrl: '/thumb.png' }],
      materials: [{ materialId: 'person', available: false }],
    });
  });
  const [image, person] = await transport.resolveDraftReferences({
    references: [{ assetId: 'image' }, { materialId: 'person' }],
  });
  assert.deepEqual(calls, [{ url: '/api/v1/assets/resolve', body: { assetIds: ['image'], materialIds: ['person'] } }]);
  assert.equal(image.url, '/new.png');
  assert.equal(image.previewUrl, '/thumb.png');
  assert.equal(person.referenceUnavailable, true);
});

test('图片提交跳过预览重签，资产不存在由 Mio 直接拒绝且保留输入', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return Response.json({ error: { code: 'ASSET_NOT_FOUND', message: '参考图已删除' } }, { status: 404 });
  });
  const store = createCreationConversationStore('owner');
  const controller = createCreationConversationController(store, transport);
  const input = { prompt: '日落', modelRef: 'stable', ratio: '3:2', resolution: '2K', count: '2张',
    files: [{ assetId: 'a', url: '/expired.png', isAsset: true }] };
  await controller.submit({ sessionKey: 'tmp', requestId: 'r', mediaType: 'image', input });
  assert.deepEqual(calls, [{ url: '/api/v1/creation/turns', body: { requestId: 'r', kind: 'image.generate',
    input: { modelRef: 'stable', parameters: { prompt: '日落', aspectRatio: '3:2', size: '2K', n: 2, imageAssetIds: ['a'] } },
  } }]);
  assert.equal(store.getState().submissions.r.state, 'rejected');
  assert.deepEqual(store.getState().submissions.r.input, input);
});

test('重新编辑用原轮次授权，图片与首尾帧保留资产身份', async () => {
  const api = createConversationAdapter({
    resolveReferences: async ({ turnId, references }) => {
      assert.equal(turnId, 'original');
      return { assets: references.map(({ assetId }) => ({ assetId, available: true, originalUrl: '/' + assetId + '.png' })), materials: [] };
    },
  });
  const media = await api.resolveTurnReferences({ turnId: 'original', references: [
    { assetId: 'ref' }, { assetId: 'first', role: 'first_frame' }, { assetId: 'last', role: 'last_frame' },
  ] });
  const image = buildCreationImageReeditPrefill(media);
  assert.equal(image.files[0].assetId, 'ref');
  assert.equal(image.files[0].turnId, 'original');
  const video = buildCreationVideoReeditPrefill({ ...media, refMode: 'start_end' }, media);
  assert.equal(video.firstFrameFile.url, '/first.png');
  assert.equal(video.lastFrameFile.assetId, 'last');
  assert.equal(video.lastFrameFile.turnId, 'original');
});

test('重签未返回绑定项或引用不可用时，重新编辑不会回退到过期预览', async () => {
  for (const assets of [[], [{ assetId: 'old', available: false }]]) {
    const api = createConversationAdapter({ resolveReferences: async () => ({ assets, materials: [] }) });
    await assert.rejects(api.resolveTurnReferences({ turnId: 'original',
      references: [{ assetId: 'old', originalUrl: '/expired.jpg' }] }), /响应结构无效|不可用/);
  }
});

test('草稿重签只覆盖有效字段，视频播放地址与封面同时刷新，不可用项保留原预览', async () => {
  const api = createConversationAdapter({ resolveReferences: async () => ({
    assets: [
      { assetId: 'video', available: true, contentType: 'video/mp4', previewVideoUrl: '/preview.mp4',
        originalUrl: '/original.mp4', posterUrl: '/poster.jpg', thumbnailUrl: '/thumb.jpg' },
      { assetId: 'original', available: true, originalUrl: '/other.mp4', thumbnailUrl: '/other.jpg' },
      { assetId: 'partial', available: true },
      { assetId: 'missing', available: false },
    ],
    materials: [],
  }) });
  const patches = await api.resolveDraftReferences({ references: [
    { assetId: 'video' }, { assetId: 'original', mediaType: 'video' },
    { assetId: 'partial' }, { assetId: 'missing', mediaType: 'video' },
  ] });
  assert.ok(patches.every(item => Object.values(item).every(value => value !== undefined)));
  const draft = { name: '开场', role: 'reference', mediaType: 'video', turnId: 'old',
    url: '/old.mp4', videoUrl: '/old-preview.mp4', previewUrl: '/old.jpg', posterUrl: '/old.jpg' };
  assert.deepEqual({ ...draft, ...patches[0] }, {
    ...draft, assetId: 'video', available: true, contentType: 'video/mp4',
    url: '/original.mp4', originalUrl: '/original.mp4', videoUrl: '/preview.mp4',
    previewVideoUrl: '/preview.mp4', posterUrl: '/poster.jpg', previewUrl: '/poster.jpg', thumbnailUrl: '/thumb.jpg',
  });
  assert.equal(patches[1].videoUrl, '/other.mp4');
  assert.equal(patches[1].previewUrl, '/other.jpg');
  assert.equal(patches[1].posterUrl, '/other.jpg');
  assert.deepEqual({ ...draft, ...patches[2] }, { ...draft, assetId: 'partial', available: true });
  assert.deepEqual({ ...draft, ...patches[3] }, { ...draft, assetId: 'missing', available: false, referenceUnavailable: true });
});

test('素材可用性首帧同步返回，远程缺资产编号或明确失效才拦截', () => {
  const local = new Blob(['png'], { type: 'image/png' });
  const remote = { isAsset: true, previewUrl: '/signed.jpg', assetId: 'ready' };
  const missing = { isAsset: true, url: '/old.png' };
  function Probe({ enabled = true, file }) {
    const { reason, decorate } = useCreationReferenceAvailability({ enabled, files: [local, remote],
      firstFrameFile: remote, lastFrameFile: file });
    assert.equal(decorate(local), local);
    assert.equal(decorate(remote), remote);
    return createElement('span', { 'data-blocked': Boolean(decorate(file).referenceUnavailable) }, reason);
  }
  const render = (file, enabled) => renderToStaticMarkup(createElement(Probe, { file, enabled }));
  assert.equal(render(remote), '<span data-blocked="false"></span>');
  assert.equal(render(missing, false), '<span data-blocked="false"></span>');
  for (const file of [missing, { ...remote, status: 'deleted' }, { ...remote, available: false }, { ...remote, referenceUnavailable: true }]) {
    assert.match(render(file), /data-blocked="true">参考素材已不可用/);
  }
});
