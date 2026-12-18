import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { after, test } from 'node:test';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
import { createCreationConversationController } from '../src/components/creation/CreationConversationController.js';
import { waitForCreationVideoImages } from '../src/api/CreationVideoReferences.js';

class DeferredImage {
  static instances = [];
  naturalWidth = 100;
  naturalHeight = 100;
  constructor() { DeferredImage.instances.push(this); }
}

test('原图加载完成之前必须等待', async () => {
  let ready = false;
  const pending = waitForCreationVideoImages([{ url: '/uploads/image.png' }], { ImageClass: DeferredImage, retries: 0 })
    .then(() => { ready = true; });
  await Promise.resolve();
  assert.equal(ready, false);
  DeferredImage.instances.at(-1).onload();
  await pending;
  assert.equal(ready, true);
});

test('加载失败、超时和取消均阻止继续', async () => {
  let pending = waitForCreationVideoImages([{ url: '/image.png' }], { ImageClass: DeferredImage, retries: 0 });
  DeferredImage.instances.at(-1).onerror();
  await assert.rejects(pending, /加载失败/);
  await assert.rejects(waitForCreationVideoImages([{ url: '/image.png' }], { ImageClass: DeferredImage, timeoutMs: 1, retries: 0 }), /超时/);
  const controller = new AbortController();
  pending = waitForCreationVideoImages([{ url: '/image.png' }], { ImageClass: DeferredImage, signal: controller.signal, retries: 0 });
  const image = DeferredImage.instances.at(-1);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  image.onload(); // 取消等待者不破坏共享读取。
});

test('临时地址、派生预览和下载入口不能作为原图', async () => {
  for (const url of ['', 'blob:expired', 'data:image/png;base64,abc', '/uploads/derived/assets/a.png', '/api/media/downloads/a']) {
    await assert.rejects(waitForCreationVideoImages([{ url }]), /可用原图/);
  }
  await assert.rejects(waitForCreationVideoImages([{ assetId: 'asset-1' }]), /可用原图/);
  await assert.rejects(waitForCreationVideoImages([{ url: 'asset://provider' }]), /可用原图/);
});

const source = readFileSync(new URL('../src/utils/creationDetailAdapter.js', import.meta.url), 'utf8')
  .replace(/^import .*;$/mg, '').replace(/export /g, '');
const adapter = runInNewContext(source + '\n({normalizeCreationVideoDetailMedia,buildCreationVideoReeditPrefill})', { normalizeImageUrl: (url) => url });

test('重新编辑保留原图、预览和资产编号，清空旧首尾帧', () => {
  const media = adapter.normalizeCreationVideoDetailMedia({ asset_bindings: [
    { asset_type: 'image', asset_id: 'asset-1', url: '/original.png', preview_url: '/preview.avif' },
  ] });
  const prefill = adapter.buildCreationVideoReeditPrefill({ refMode: 'all' }, media);
  assert.equal(prefill.files[0].url, '/original.png');
  assert.equal(prefill.files[0].previewUrl, '/preview.avif');
  assert.equal(prefill.files[0].assetId, 'asset-1');
  assert.equal(prefill.firstFrameFile, null);
  assert.equal(prefill.lastFrameFile, null);
});

test('只有预览的历史素材不把预览当原图', () => {
  const media = adapter.normalizeCreationVideoDetailMedia({ asset_bindings: [
    { asset_type: 'image', preview_url: '/preview.png' },
  ] }, { preferOriginalImageUrl: true });
  const file = adapter.buildCreationVideoReeditPrefill({}, media).files[0];
  assert.equal(file.url, '');
  assert.equal(file.previewUrl, '/preview.png');
});

const server = await createTestViteServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom',
});
after(() => server.close());
const { creationConversationTransport } = await server.ssrLoadModule('/src/api/CreationConversationHttp.js');
const { creationComposerInput } = await server.ssrLoadModule('/src/utils/modelAdapter.js');
const model = { model_id: 'raw', modelRef: 'team/model', is_enabled: true };
function capabilities() {
  return Response.json({ available: true, modelRef: model.modelRef, capabilitiesVersion: 'v17',
    modes: ['first_frame', 'last_frame', 'start_end', 'text_to_video', 'full', 'reference_subjects', 'video_ref', 'video_edit'].map(mode => ({ mode, supported: true,
      parameters: { generateAudio: true, certifiedImages: true } })) });
}
function fixture() {
  const store = createCreationConversationStore('甲');
  const journal = [];
  const controller = createCreationConversationController(store, creationConversationTransport, {
    journal: { save: ticket => journal.push(ticket.requestId), remove: id => journal.splice(journal.indexOf(id), 1) },
  });
  const submit = payload => controller.submit({ mediaType: 'video', requestId: 'r', sessionKey: 'temp',
    input: creationComposerInput({ ...payload, genType: 'video', model: model.model_id }, [model]) });
  return { store, journal, submit };
}

test('普通参考和首尾帧直传失败或凭证不完整，不发起会话提交', async t => {
  const calls = [];
  let failure;
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (url.includes('/capabilities?')) return capabilities();
    return Response.json({}, { status: failure });
  });
  for (const [key, mode] of [['files', 'full'], ['firstFrameFile', 'first_frame'], ['lastFrameFile', 'last_frame']]) {
    for (failure of [500, 200]) {
      calls.length = 0;
      const file = new File(['png'], 'image.png', { type: 'image/png' });
      const f = fixture();
      assert.equal(await f.submit({ generation_mode: mode, [key]: key === 'files' ? [file] : file }), null);
      assert.deepEqual(calls, ['/api/v1/generations/videos/capabilities?modelRef=team%2Fmodel', '/api/v1/assets/uploads']);
      assert.equal(f.store.getState().submissions.r.state, 'rejected');
      assert.deepEqual(f.journal, []);
    }
  }
});

test('直传确认后才提交，视频仅发送稳定模型、版本与参考身份，5xx 保留原键', async t => {
  const calls = [];
  const f = fixture();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options, journal: [...f.journal] });
    if (url.includes('/capabilities?')) return capabilities();
    if (url.endsWith('/uploads')) return Response.json({ assetId: 'frame', uploadUrl: 'https://test.invalid/put', uploadHeaders: {} });
    if (options.method === 'PUT') return new Response(null);
    if (url.endsWith('/complete')) return Response.json({ assetId: 'frame', status: 'ready' });
    return Response.json({ error: { code: 'VIDEO_CAPABILITIES_STALE' } }, { status: 503 });
  });
  await f.submit({ prompt: '动起来', generation_mode: 'full', videoRatio: '9:16', videoResolution: '720p',
    videoDuration: '6s', soundEnabled: false, files: [new Blob(['png'], { type: 'image/png' }),
      { type: 'video/mp4', url: '/private', assetId: 'existing' }],
    liveMaterialFiles: [{ isLiveMaterial: true, assetId: 'certified' }] });
  assert.deepEqual(calls.map(call => call.url), ['/api/v1/generations/videos/capabilities?modelRef=team%2Fmodel',
    '/api/v1/assets/uploads', 'https://test.invalid/put', '/api/v1/assets/frame/complete', '/api/v1/creation/turns']);
  assert.equal(calls[2].options.credentials, 'omit');
  assert.deepEqual(calls.map(call => call.journal), [[], [], [], [], ['r']]);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { requestId: 'r', kind: 'video.generate', input: {
    modelRef: 'team/model', expectedCapabilitiesVersion: 'v17', parameters: {
      mode: 'full', prompt: '动起来', ratio: '9:16', resolution: '720p', durationSeconds: 6, generateAudio: false,
      references: [{ assetId: 'frame', mediaType: 'image' }, { assetId: 'existing', mediaType: 'video' }, { materialId: 'certified' }],
    },
  } });
  assert.equal(f.store.getState().submissions.r.state, 'unknown');
  assert.deepEqual(f.journal, ['r']);
});

function prepareVideo(input) {
  return creationConversationTransport.prepareSubmission({
    mediaType: 'video', input: { modelRef: model.modelRef, prompt: '镜头前移', ...input },
  });
}

test('切换模式后只上传当前槽位，三张参考图和认证素材不会覆盖首尾帧或文生视频', async t => {
  const uploads = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('/capabilities?')) return capabilities();
    if (url.endsWith('/uploads')) {
      const { filename } = JSON.parse(options.body);
      uploads.push(filename);
      return Response.json({ assetId: filename, uploadUrl: 'https://test.invalid/' + filename, uploadHeaders: {} });
    }
    if (options.method === 'PUT') return new Response(null);
    if (url.endsWith('/complete')) return Response.json({ assetId: url.split('/').at(-2), status: 'ready' });
    throw new Error('意外请求 ' + url);
  });
  const image = name => new File(['png'], name, { type: 'image/png' });
  const draft = {
    firstFrameFile: image('first.png'), lastFrameFile: image('last.png'),
    files: ['one.png', 'two.png', 'three.png'].map(image),
    liveMaterialFiles: [{ isLiveMaterial: true, assetId: 'person' }],
  };
  const firstFrame = { assetId: 'first.png' };
  const lastFrame = { assetId: 'last.png' };
  for (const [mode, fields, expected] of [
    ['first_frame', { firstFrame }, ['first.png']],
    ['last_frame', { lastFrame }, ['last.png']],
    ['start_end', { firstFrame, lastFrame }, ['first.png', 'last.png']],
    ['text_to_video', {}, []],
    ['full', { references: [...draft.files.map(file => ({ assetId: file.name, mediaType: 'image' })),
      { materialId: 'person' }] }, ['one.png', 'two.png', 'three.png']],
  ]) {
    uploads.length = 0;
    const { parameters } = await prepareVideo({ ...draft, generationMode: mode });
    assert.deepEqual(uploads, expected, mode);
    assert.deepEqual(parameters, { mode, prompt: '镜头前移', ...fields });
  }
  uploads.length = 0;
  const empty = await prepareVideo({ ...draft, generationMode: 'full', files: [], liveMaterialFiles: [] });
  assert.deepEqual(empty.parameters, { mode: 'text_to_video', prompt: '镜头前移' });
  assert.deepEqual(uploads, []);
});

test('参考模式忽略已离开的首尾帧，媒体类型依次取明确类型、MIME 和文件特征', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => { calls.push(url); return capabilities(); });
  const files = [
    { assetId: 'typed', mediaType: 'audio', type: 'image/png' },
    { assetId: 'mime', type: 'video/mp4', contentType: 'image/jpeg' },
    { assetId: 'moved-frame', contentType: 'image/jpeg' },
    { assetId: 'name', name: '背景音.WAV' },
    { assetId: 'poster', isAsset: true, url: '/source.mov?x=1', previewUrl: '/poster.png' },
    { assetId: 'old-frame', isAsset: true, previewUrl: '/frame.webp' },
  ];
  const references = ['audio', 'video', 'image', 'audio', 'video', 'image']
    .map((mediaType, i) => ({ mediaType, assetId: files[i].assetId }));
  for (const mode of ['full', 'video_ref', 'video_edit']) {
    const { parameters } = await prepareVideo({ generationMode: mode, files, firstFrameFile: {}, lastFrameFile: {} });
    assert.deepEqual(parameters, { mode, prompt: '镜头前移', references });
  }
  assert.equal(calls.length, 3);
  assert.ok(calls.every(url => url.includes('/capabilities?')));
});

test('无法判定参考媒体类型时，在直传及登记计费请求前返回可读错误', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => { calls.push(url); return capabilities(); });
  const f = fixture();
  await f.submit({ generation_mode: 'full', files: [
    new Blob(['png'], { type: 'image/png' }), { assetId: 'unknown', contentType: 'application/octet-stream' },
  ] });
  assert.equal(f.store.getState().submissions.r.state, 'rejected');
  assert.match(f.store.getState().submissions.r.error, /无法识别参考素材类型/);
  assert.deepEqual(f.journal, []);
  assert.deepEqual(calls, ['/api/v1/generations/videos/capabilities?modelRef=team%2Fmodel']);
});

test('主体名称去空格、缺省补名并处理后缀碰撞，保留资产顺序', async t => {
  t.mock.method(globalThis, 'fetch', async () => capabilities());
  const files = [' 顾客 ', '顾客-2', '顾客', '  ', undefined, '主体4', 'ref.png', 'ref.png']
    .map((name, index) => ({ name, assetId: 'a' + index, mediaType: 'image' }));
  const { parameters } = await prepareVideo({ generationMode: 'reference_subjects', files,
    firstFrameFile: {}, lastFrameFile: {}, liveMaterialFiles: [{ isLiveMaterial: true, assetId: 'stale' }] });
  const expected = ['顾客', '顾客-2', '顾客-3', '主体4', '主体5', '主体4-2', 'ref.png', 'ref.png-2'];
  assert.deepEqual(parameters, { mode: 'reference_subjects', prompt: '镜头前移',
    subjects: expected.map((name, i) => ({ name, images: [{ assetId: files[i].assetId }] })) });
  assert.equal(files[0].name, ' 顾客 ');
});

test('全能参考回填后手动提交保留混排槽位，认证项只发送 materialId，普通项保留角色', async t => {
  const { buildConversationReeditPrefill } = await server.ssrLoadModule('/src/components/creation/useCreationConversationMedia.js');
  const references = [
    { assetId: 'clip', mediaType: 'video', role: 'reference_video' },
    { materialId: 'person', mediaType: 'image' },
    { assetId: 'music', mediaType: 'audio', role: 'reference_audio' },
    { materialId: 'motion', mediaType: 'video' },
    { assetId: 'image', mediaType: 'image' },
  ];
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options.body && JSON.parse(options.body)]);
    if (url.endsWith('/resolve')) return Response.json({
      assets: ['clip', 'music', 'image'].map(assetId => ({ assetId, available: true, originalUrl: '/private' })),
      materials: [{ materialId: 'person', available: true, previewUnavailable: true },
        { materialId: 'motion', assetId: 'private-local', available: true, previewVideoUrl: '/signed.mp4' }],
    });
    if (url.includes('/capabilities?')) return capabilities();
    if (url.endsWith('/turns')) return Response.json({ error: { code: 'VIDEO_INPUT_CHANGED', message: '输入已变更' } }, { status: 409 });
    throw new Error('意外请求 ' + url);
  });
  const media = await creationConversationTransport.resolveTurnReferences({ turnId: 'source', references });
  const prefill = buildConversationReeditPrefill({ type: 'video', modelRef: model.modelRef, refMode: 'full', prompt: '镜头前移', sound: false }, media);
  assert.equal(calls.length, 1);
  const f = fixture();
  await f.submit({ prompt: prefill.prompt, generation_mode: 'full', soundEnabled: prefill.soundEnabled, files: prefill.files });
  assert.deepEqual(calls.map(([url]) => url), ['/api/v1/assets/resolve',
    '/api/v1/generations/videos/capabilities?modelRef=team%2Fmodel', '/api/v1/creation/turns']);
  assert.deepEqual(calls.at(-1)[1].input.parameters, {
    mode: 'full', prompt: '镜头前移', generateAudio: false,
    references: [references[0], { materialId: 'person' }, references[2], { materialId: 'motion' }, references[4]],
  });
  await assert.rejects(prepareVideo({ generationMode: 'first_frame', firstFrameFile: prefill.files[1] }), /认证素材/);
});
