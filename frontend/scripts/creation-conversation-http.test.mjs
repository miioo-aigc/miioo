import assert from 'node:assert/strict';
import { projectReferences } from '../src/api/CreationConversationAdapter.js';

test('创作会话隐藏编辑蒙版，保留原图和其他参考图的顺序及原始请求', () => {
  const refs = [
    { assetId: 'original', mediaType: 'image', role: 'source', thumbnailUrl: '/original.jpg' },
    { assetId: 'mask', mediaType: 'image', role: 'mask', thumbnailUrl: '/mask.png' },
    { assetId: 'dark', mediaType: 'image', thumbnailUrl: '/black.png' },
  ];
  const media = projectReferences(refs);
  assert.deepEqual(media.referenceFiles.map(file => file.assetId), ['original', 'dark']);
  assert.deepEqual(media.refImages.map(file => file.assetId), ['original', 'dark']);
  assert.deepEqual(refs.map(ref => ref.assetId), ['original', 'mask', 'dark']);
});
import { after, test } from 'node:test';
import { tabStorage, editReceipt } from './lib/creation-media-edits.mjs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';
import { createCreationConversationController } from '../src/components/creation/CreationConversationController.js';
import { createConversationManagement } from '../src/components/creation/CreationConversationManagement.js';
import { createConversationOutputActions } from '../src/components/creation/CreationConversationOutputActions.js';
import { createConversationRecovery } from '../src/components/creation/CreationConversationRecovery.js';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
import { adaptVideoDirectoryCapabilities } from '../src/utils/VideoDirectoryCapabilities.js';
import { dubbingSubmission } from '../src/utils/dubbingSubmission.js';

const server = await createTestViteServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom',
});
after(() => server.close());
const { creationConversationTransport: transport } = await server.ssrLoadModule('/src/api/CreationConversationHttp.js');
const { adaptModels, creationComposerInput, getModelParams } = await server.ssrLoadModule('/src/utils/modelAdapter.js');
const { default: Results } = await server.ssrLoadModule('/src/components/creation/CreationConversationResults.jsx');
const { default: References } = await server.ssrLoadModule('/src/components/creation/CreationConversationReferences.jsx');
const root = '/api/v1/creation';
const date = '2026-12-16T00:00:00Z';
const session = { id: 's', title: '风景', createdAt: date, lastAcceptedAt: date };
const turn = { id: 't', sessionId: 's', requestId: 'r', sequence: 1, taskId: 'original-task', mediaType: 'image',
  input: { modelRef: 'image-ref', parameters: { prompt: '山川' } }, cards: [], state: 'queued', expectedCount: 1, createdAt: date };
const slot = { id: 'slot', index: 0, type: 'image', status: 'ready', assetId: 'asset', historyId: 'history', previewUrl: '/image.jpg' };
const target = { sessionId: 's', turnId: 't', slotIndex: 0, outputId: 'slot' };
const request = { requestId: 'r', sessionKey: 'temporary', mediaType: 'image', input: { modelRef: 'image-ref', prompt: '山川' } };
const receipt = { requestId: 'r', session, turn };
const page = (...items) => ({ items, nextCursor: null });
const error = (code, status) => Response.json({ error: { code, message: code } }, { status });

// Only intercept HTTP. Exercise the production request, adapter, store and controller together.
function responses(t, ...queue) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { method = 'GET', body, credentials } = options;
    calls.push({ url, method, body: body && JSON.parse(body), credentials, contentType: options.headers?.get('Content-Type') });
    const next = queue.shift();
    if (next === undefined) throw new Error('意外的请求 ' + url);
    if (next instanceof Error) throw next;
    if (typeof next === 'function') return next(calls.at(-1));
    return next instanceof Response ? next : Response.json(next);
  });
  t.after(() => assert.equal(queue.length, 0));
  return calls;
}

test('Mio 会话分页、重命名和删除均使用正式路径和业务错误', async t => {
  const calls = responses(t, { ...page(session), total: 1 }, { ...session, title: '海边' },
    error('SESSION_HAS_ACTIVE_TASKS', 409), error('SESSION_NOT_FOUND', 404));
  const store = createCreationConversationStore('owner');
  const controller = createCreationConversationController(store, transport);
  const management = createConversationManagement(store, transport);
  assert.equal(await controller.loadSessions(), true);
  assert.equal(store.getState().sessionPage.total, 1);
  assert.equal(await management.rename(session, ' 海边 '), true);
  assert.equal(store.getState().sessions.s.title, '海边');
  await assert.rejects(management.delete(session), /未完成或待确认/);
  assert.equal(store.getState().sessions.s.title, '海边');
  await assert.rejects(management.delete(session), { code: 'SESSION_DELETED' });
  assert.equal(store.getState().sessions.s, undefined);
  assert.deepEqual(calls.slice(2).map(c => c.contentType), ['application/json', 'application/json']);
  assert.deepEqual(calls.map(c => [c.method, c.url, c.body]), [
    ['GET', root + '/sessions?limit=20', undefined], ['PATCH', root + '/sessions/s', { title: '海边' }],
    ['DELETE', root + '/sessions/s', {}], ['DELETE', root + '/sessions/s', {}],
  ]);
});

test('空白首轮连点、断网、查无记录及随后查回只产生一次 POST', async t => {
  const calls = responses(t, new TypeError('offline'), error('TURN_NOT_FOUND', 404), receipt);
  const store = createCreationConversationStore('owner');
  const controller = createCreationConversationController(store, transport);
  const sending = controller.submit(request);
  const resend = () => controller.submit({ ...request, requestId: 'new' });
  await assert.rejects(resend(), /待确认/);
  assert.equal(await sending, null);
  assert.equal(await controller.lookupSubmission('r'), null);
  assert.equal(store.getState().submissions.r.state, 'unknown');
  await assert.rejects(resend(), /待确认/);
  assert.equal((await controller.lookupSubmission('r')).turn.id, 't');
  assert.equal(store.getState().submissions.r.state, 'accepted');
  assert.deepEqual(calls.map(c => [c.method, c.url]), [
    ['POST', root + '/turns'], ['GET', root + '/turns/by-request/r'], ['GET', root + '/turns/by-request/r'],
  ]);
  assert.deepEqual(calls[0].body, { requestId: 'r', kind: 'image.generate', input: turn.input });
});

test('会话首屏读取与首轮受理交叠时仅重读会话列表', async t => {
  let resolve;
  const stale = new Promise(done => { resolve = done; });
  const calls = responses(t, () => stale, Response.json(receipt, { status: 202 }), { ...page(session), total: 1 });
  const store = createCreationConversationStore('owner');
  const controller = createCreationConversationController(store, transport);
  const loading = controller.loadSessions();
  await controller.submit(request);
  resolve(Response.json({ ...page(), total: 0 }));
  assert.equal(await loading, true);
  assert.deepEqual(store.getState().sessionPage.ids, ['s']);
  assert.equal(store.getState().sessionPage.total, 1);
  assert.deepEqual(calls.map(c => c.method), ['GET', 'POST', 'GET']);
});

test('轮询跨页持续关注刚受理和已发现的在途轮次，读到终态后停止关注', async t => {
  const second = { ...turn, id: 't2', requestId: 'r2', sequence: 2, state: 'materializing' };
  const calls = responses(t, receipt, page(second), { ...page({ ...turn, state: 'completed', cards: [slot] }), nextCursor: 'next' },
    page({ ...second, state: 'failed' }), page());
  const store = createCreationConversationStore('owner');
  const controller = createCreationConversationController(store, transport);
  const recovery = createConversationRecovery(store, transport);
  await controller.submit(request);
  await recovery.run();
  await recovery.run();
  assert.equal(store.getState().turns.s.t.state, 'completed');
  assert.equal(store.getState().turns.s.t2.state, 'failed');
  await recovery.run();
  assert.deepEqual(calls.slice(1).map(c => decodeURIComponent(c.url).slice(root.length)), [
    '/turns/active?watchTurnIds=t', '/turns/active?watchTurnIds=t,t2',
    '/turns/active?cursor=next&watchTurnIds=t,t2', '/turns/active',
  ]);
});

test('超过 50 个关注对象分轮覆盖且同批并发只读一次', async t => {
  const calls = responses(t, page(), page());
  const store = createCreationConversationStore('owner');
  const recovery = createConversationRecovery(store, transport);
  const items = Array.from({ length: 76 }, (_, i) => ({ ...turn, id: 't' + i, sequence: i + 1 }));
  store.completeRead(store.beginRead('s'), page(...items));
  await Promise.all([recovery.run(), recovery.run()]);
  await recovery.run();
  const batches = calls.map(c => new URL(c.url, 'https://test.invalid').searchParams.get('watchTurnIds').split(','));
  assert.ok(batches.every(ids => ids.length <= 50));
  assert.equal(new Set(batches.flat()).size, 76);
});

test('参考预览随轮次返回，重新编辑按原轮次一次性重签并保留顺序与身份', async t => {
  const references = [{ assetId: 'still', mediaType: 'image', thumbnailUrl: '/signed.jpg' },
    { materialId: 'face', mediaType: 'image', thumbnailUrl: '/face.jpg' },
    { assetId: 'still', mediaType: 'image', role: 'first_frame', thumbnailUrl: '/signed.jpg' }];
  const calls = responses(t, page({ ...turn, input: { ...turn.input, references } }), {
    assets: [{ assetId: 'still', available: true, originalUrl: '/new.jpg' }],
    materials: [{ materialId: 'face', available: true, thumbnailUrl: '/new-face.jpg' }],
  });
  const { items: [item] } = await transport.listTurns({ sessionId: 's', cursor: 'a/b' });
  const html = renderToStaticMarkup(createElement(References, { turn: item, resolveReferences: transport.resolveTurnReferences }));
  assert.match(html, /本轮参考素材/);
  assert.match(html, /首帧/);
  assert.equal(item.input.refImages[0].previewUrl, '/signed.jpg');
  assert.deepEqual(calls.map(c => c.url), [root + '/sessions/s/turns?cursor=a%2Fb']);
  const media = await transport.resolveTurnReferences({ turnId: item.id, references: item.input.references });
  assert.deepEqual(calls[1].body, { turnId: 't', assetIds: ['still'], materialIds: ['face'] });
  assert.equal(calls[1].url, '/api/v1/assets/resolve');
  assert.deepEqual(media.refImages.map(f => f.previewUrl), ['/new.jpg', '/new-face.jpg']);
  assert.equal(media.firstFrameFile.assetId, 'still');
  assert.equal(media.refImages[1].isLiveMaterial, true);
});

test('历史 unknown 不重发且阻止删除，仍可在原会话发起新创作', async t => {
  const old = { ...turn, state: 'unknown', cards: [{ ...slot, status: 'unknown' }] };
  const next = { ...turn, id: 't2', requestId: 'new', sequence: 2 };
  const calls = responses(t, page(old), { ...receipt, requestId: 'new', turn: next });
  const store = createCreationConversationStore('owner');
  const controller = createCreationConversationController(store, transport);
  await controller.loadTurns('s');
  const html = renderToStaticMarkup(createElement(Results, { turn: store.getState().turns.s.t }));
  assert.match(html, /结果待确认/);
  assert.doesNotMatch(html, /重发|重新生成|original-task|恢复/);
  await assert.rejects(createConversationManagement(store, transport).delete(session), /待确认/);
  await controller.submit({ ...request, sessionId: 's', sessionKey: 's', requestId: 'new',
    input: { ...request.input, prompt: '新提示词' } });
  assert.deepEqual(calls.map(c => c.method), ['GET', 'POST']);
  assert.deepEqual(calls[1].body, { requestId: 'new', sessionId: 's', kind: 'image.generate',
    input: { modelRef: 'image-ref', parameters: { prompt: '新提示词' } } });
  assert.equal(store.getState().turns.s.t.state, 'unknown');
  assert.deepEqual(store.getState().turnPages.s.ids, ['t', 't2']);
});

test('多图部分失败保持槽位顺序，仅恢复可恢复项，操作后读取原轮次', async t => {
  const cards = [slot, ...['partial', 'unknown', 'materialization_failed', 'materialization_failed'].map((status, i) =>
    ({ status, id: 'card' + i, index: i + 1, type: 'image', recoverable: i === 2 }))];
  const partial = { ...turn, state: 'partial', expectedCount: cards.length, cards: [...cards].reverse() };
  const calls = responses(t, page(partial), {}, { ...partial, cards: cards.map(c => c.recoverable ? { ...c, status: 'ready' } : c) });
  const store = createCreationConversationStore('owner');
  const actions = createConversationOutputActions(store, transport);
  await createCreationConversationController(store, transport).loadTurns('s');
  const current = store.getState().turns.s.t;
  assert.deepEqual(current.cards, cards.map(c => ({ ...c, imageUrl: c.previewUrl })));
  const html = renderToStaticMarkup(createElement(Results, { turn: current, actions }));
  assert.match(html, /生成失败.*结果待确认.*结果保存失败/s);
  assert.equal(html.match(/>恢复</g).length, 1);
  assert.doesNotMatch(html, /重发|original-task|materialization_failed|requestId/);
  assert.equal(await actions.recover({}, { ...target, slotIndex: 4, outputId: 'card3' }), false);
  assert.equal(await actions.recover({}, { ...target, slotIndex: 3, outputId: 'card2' }), true);
  assert.equal(store.getState().turns.s.t.cards[3].status, 'ready');
  assert.deepEqual(calls.slice(1).map(c => [c.method, c.url, c.body]), [
    ['POST', '/api/v1/compute/images/original-task/recover', {}], ['GET', root + '/turns/t', undefined],
  ]);
});

test('配音 ready 早于历史落库时继续关注，拿到播放地址后停止，期间不触发生成或取消', async t => {
  const audio = { ...turn, mediaType: 'audio', input: { text: '开始' }, state: 'ready',
    cards: [{ type: 'audio', status: 'ready', id: 't:0', index: 0 }] };
  const published = { ...audio, cards: [{ ...audio.cards[0], audioUrl: '/ready.wav', historyId: 'h', assetId: 'a' }] };
  const calls = responses(t, page(audio), page(published), page());
  const store = createCreationConversationStore('owner');
  await createCreationConversationController(store, transport).loadTurns('s');
  const recovery = createConversationRecovery(store, transport);
  const before = store.getState().turns.s.t;
  assert.equal(before.cards[0].status, 'ready');
  assert.match(renderToStaticMarkup(createElement(Results, { turn: before })), /音频同步中/);
  await recovery.run();
  assert.equal(store.getState().turns.s.t.cards[0].audioUrl, '/ready.wav');
  await recovery.run();
  assert.deepEqual(calls.slice(1).map(c => [c.method, c.url]), [
    ['GET', root + '/turns/active?watchTurnIds=t'], ['GET', root + '/turns/active'],
  ]);
});

test('配音使用音色引用，停止只调用原任务取消并更新轮次', async t => {
  const input = creationComposerInput({ genType: 'dubbing', model: 'voice-raw', prompt: '开始',
    voiceId: 'voice-ref', speed: 1.2, pitch: 0, volume: 1, voice_setting: { voice_id: 'legacy' } },
  [{ model_id: 'voice-raw', modelRef: 'model-ref', is_enabled: true }]);
  const audio = { ...turn, mediaType: 'audio', state: 'processing', input: { text: '开始', voiceRef: 'voice-ref' } };
  const calls = responses(t, { ...receipt, turn: audio }, {}, { ...audio, state: 'cancelled' });
  const store = createCreationConversationStore('owner');
  const controller = createCreationConversationController(store, transport);
  await controller.submit({ ...request, input, mediaType: 'dubbing' });
  const actions = createConversationOutputActions(store, transport);
  assert.deepEqual(calls[0].body, { requestId: 'r', kind: 'audio.generate', input: {
    modelRef: 'model-ref', voiceRef: 'voice-ref', text: '开始', mode: 'standard', parameters: { speed: 1.2, pitch: 0, volume: 1 },
  } });
  const destination = { sessionId: 's', turnId: 't' };
  assert.equal(await actions.stopDubbing(null, destination), true);
  assert.equal(store.getState().turns.s.t.state, 'cancelled');
  assert.equal(await actions.stopDubbing(null, destination), false);
  assert.deepEqual(calls.slice(1).map(c => [c.method, c.url]), [
    ['POST', '/api/v1/audio/jobs/original-task/cancel'], ['GET', root + '/turns/t'],
  ]);
});

test('工作台使用正式资产保存、下载与删除接口，删除后按原轮次 GET 刷新', async t => {
  globalThis.window = Object.assign(new EventTarget(), { location: { origin: 'https://site.invalid' } });
  t.after(() => { delete globalThis.window; });
  const calls = responses(t, { items: [{ libraryItemId: 'library', assetId: 'asset' }] },
    { downloadUrl: 'https://cdn.invalid/file' }, new Response('file'), { items: [{ historyId: 'history' }] },
    { ...turn, state: 'completed', cards: [{ ...slot, status: 'deleted' }] });
  const store = createCreationConversationStore('owner');
  store.applyTurnSnapshot({ ...turn, state: 'completed', cards: [slot] }, store.beginSnapshot('s'));
  let downloaded;
  const actions = createConversationOutputActions(store, transport, { onDownload: blob => { downloaded = blob; } });
  assert.equal(await actions.saveToAsset(slot, target), true);
  assert.equal(await actions.download(slot, target), true);
  assert.equal(await downloaded.text(), 'file');
  assert.equal(await actions.delete(slot, target), true);
  assert.equal(store.getState().turns.s.t.cards[0].status, 'deleted');
  assert.deepEqual(calls.map(c => [c.method, c.url]), [
    ['POST', '/api/v1/personal-library/saves'], ['POST', '/api/v1/downloads/resolve'], ['GET', 'https://cdn.invalid/file'],
    ['POST', '/api/v1/asset-history/deletions'], ['GET', root + '/turns/t'],
  ]);
  const source = { kind: 'generation_history', historyId: 'history' };
  assert.deepEqual(calls[0].body.sources, [source]);
  assert.deepEqual(calls[1].body, { source });
  assert.equal(calls[2].credentials, 'omit');
  assert.deepEqual(calls[3].body.historyIds, ['history']);
});

test('扩图、智能超清绑定来源会话，使用独立请求且不修改输入草稿', async t => {
  const accepted = ({ body }) => Response.json(editReceipt(body), { status: 202 });
  const calls = responses(t, accepted, accepted);
  const store = createCreationConversationStore('owner');
  store.applyTurnSnapshot({ ...turn, state: 'completed', cards: [slot] }, store.beginSnapshot('s'));
  store.selectSession('other');
  const controller = createCreationConversationController(store, transport, { editStorage: tabStorage() });
  const card = { ...slot, modelRef: 'image-ref', prompt: '山川' };
  const geometry = { top: 10, left: 20, right: 10, bottom: 0 };
  await controller.submitEdit(card, target, { mode: 'outpaint', prompt: '河流', geometry });
  await controller.submitEdit(card, target, { mode: 'upscale', target_resolution: '2K' });
  const source = { type: 'creation_turn', turnId: 't', cardIndex: 0, assetId: 'asset' };
  assert.ok(calls.every(c => c.url === root + '/turns' && c.method === 'POST'
    && c.body.kind === 'media.edit' && c.body.sessionId === 's'));
  assert.equal(new Set(calls.map(c => c.body.requestId)).size, 2);
  assert.deepEqual(calls.map(c => c.body.input), [
    { operation: 'image.outpaint', source, parameters: { prompt: '河流', geometry } },
    { operation: 'image.upscale', source, parameters: { size: '2K' } },
  ]);
  assert.equal(store.getState().activeSessionId, 'other');
  assert.equal(store.getState().turnPages.s.ids.length, 3);
  assert.ok(Object.values(store.getState().submissions).every(item => item.draftContext === null));
});

test('目录能力控制认证图片，模型名称不能开启能力，不制造配音档位', () => {
  for (const certifiedImages of [true, false]) {
    const capabilities = adaptVideoDirectoryCapabilities({ modes: [
      { mode: 'full', supported: true, parameters: { certifiedImages, ratios: ['9:16'] } },
    ] });
    assert.equal(capabilities.video_mode_capabilities.full.supports_live_material, certifiedImages);
    const name = certifiedImages ? 'Other' : 'Seedance';
    const { modelOptions } = adaptModels([{ model_id: name, name, category: 'video', is_enabled: true, capabilities }], 'video');
    assert.equal(modelOptions[0].supportsLiveMaterial, certifiedImages);
  }
  const voice = getModelParams('dubbing', 'v', { v: { other: true } });
  assert.deepEqual(voice.speeds, []);
  assert.deepEqual(voice.emotions, []);
  assert.throws(() => creationComposerInput({ model: 'raw' }, [{ model_id: 'raw', is_enabled: true }]), /不可用/);
});

test('就绪资产显示编辑入口，提交和轮次挂载没有前置重签', () => {
  const source = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');
  const results = source('components/creation/CreationConversationResults.jsx');
  const media = source('components/creation/useCreationConversationMedia.js');
  const pageSource = source('pages/CreationConversationPage.jsx');
  assert.doesNotMatch(results + media, /保存为新结果|favorite|getOutputDetail|CreationVideoEditAction|api\/creation\//);
  const audio = { ...turn, state: 'completed', cards: [{ ...slot, type: 'audio', audioUrl: '/result.mp3' }] };
  const editableHtml = renderToStaticMarkup(createElement(Results, { turn: audio, actions: {} }));
  // 静态渲染未测量卡片宽度，多项操作折叠到「更多」。无资产编号时仅提供下载。
  assert.match(editableHtml, /aria-label="更多"/);
  const downloadOnly = { ...audio, cards: [{ ...audio.cards[0], assetId: undefined }] };
  const html = renderToStaticMarkup(createElement(Results, { turn: downloadOnly, actions: {} }));
  assert.match(html, /aria-label="下载"/);
  assert.doesNotMatch(html, /截取|变速/);
  assert.match(results, /showEditActions: editable/);
  assert.match(results, /局部重绘.*消除笔.*智能超清.*扩图.*裁剪.*翻转/);
  assert.match(results, /onTrim=\{submit\} onSpeed=\{submit\}/);
  assert.match(results, /用作参考图/);
  assert.doesNotMatch(pageSource, /resolveDraftReferenceInput|await .*resolveDraftReferences|turns\.some\(hasUnknownResult\)/);
  assert.match(pageSource, /onCancelGeneration: .*stopDubbing/);
  assert.match(source('pages/Home.jsx'), /<CreationPage\s+transport=\{creationConversationTransport\}/);
});

test('视频重新编辑回填带 s 的时长选项，轮次参数和标签仍使用数值秒数', async t => {
  const { buildConversationReeditPrefill } = await server.ssrLoadModule('/src/components/creation/useCreationConversationMedia.js');
  const { default: Tags } = await server.ssrLoadModule('/src/components/creation/CreationConversationPromptTags.jsx');
  const video = { ...turn, mediaType: 'video', state: 'completed',
    input: { modelRef: 'video-model', parameters: { mode: 'text_to_video', durationSeconds: 6, prompt: '日落' } },
    cards: [{ ...slot, type: 'video', videoUrl: '/play.mp4' }] };
  responses(t, video);
  const item = await transport.getTurn({ sessionId: 's', turnId: 't' });
  const source = { ...item.input, ...item.cards[0] };
  const data = buildConversationReeditPrefill(source, item.input);
  const params = getModelParams('video', 'video-model', { 'video-model': { supported_durations: [4, 6, 8] } });
  assert.equal(data.duration, '6s');
  assert.ok(params.durations.includes(data.duration));
  assert.equal(buildConversationReeditPrefill({ ...source, duration: '6s' }, {}).duration, '6s');
  assert.equal(source.duration, 6);
  assert.equal(item.input.duration, 6);
  assert.match(renderToStaticMarkup(createElement(Tags, { turn: item })), />6秒</);
});

test('图片和视频合并读取聚合目录，按引用区分自定义模型，配音走 TTS，下架无默认替代', async t => {
  const { apiGetCreationModelNames, apiUpdateProviderModel } = await server.ssrLoadModule('/src/api/config.js');
  const { default: Tags } = await server.ssrLoadModule('/src/components/creation/CreationConversationPromptTags.jsx');
  const custom = 'custom:model:5579e342-b63c-4d85-b068-d1171c6d6a99';
  const calls = responses(t, {
    items: [{ modelRef: 'image-ref', modelId: 'same', name: '官方' }, { modelRef: custom, modelId: 'same', name: '自定义视频' }],
    defaults: [{ usage: 'image', modelRef: 'image-ref', effective: true }],
  }, { items: [{ modelRef: 'tts', name: '配音模型' }], defaultModelRef: 'tts' }, {}, {
    items: [{ modelRef: 'image-ref', name: '更新后' }],
  });
  const [images, videos] = await Promise.all([apiGetCreationModelNames('image'), apiGetCreationModelNames('video')]);
  assert.equal(images.get('image-ref'), '官方');
  assert.equal(videos.get(custom), '自定义视频');
  assert.equal(images.has('removed'), false);
  const tts = await apiGetCreationModelNames('audio');
  assert.equal(tts.get('tts'), '配音模型');
  assert.equal(tts.has(custom), false);
  await apiUpdateProviderModel({ modelRef: 'image-ref', name: '更新后', expectedRevision: 1 });
  const fresh = await apiGetCreationModelNames('video');
  assert.equal(fresh.get('image-ref'), '更新后');
  assert.equal(fresh.has(custom), false);
  assert.deepEqual(calls.map(c => [c.method, c.url]), [
    ['GET', '/api/v1/providers/models'], ['GET', '/api/v1/audio/models?operation=tts'],
    ['PATCH', '/api/v1/providers/onelink/models'], ['GET', '/api/v1/providers/models'],
  ]);
  const render = props => renderToStaticMarkup(createElement(Tags, props));
  assert.doesNotMatch(render({ turn: { ...turn, input: { modelRef: custom } } }), /custom:model|官方/);
  assert.match(render({ turn: { model: videos.get(custom) } }), /truncate[^>]*title="自定义视频"/);
});

test('配音详情以任务和原件核对记录，按快照显示音色和来源，声调 0 不丢失', async t => {
  const { readDubbingRecord } = await server.ssrLoadModule('/src/api/CreationConversationHttp.js');
  const { default: AudioDetail } = await server.ssrLoadModule('/src/components/creation/CreationAudioDetailModal.jsx');
  const job = { kind: 'tts', status: 'ready', jobId: 'task', recordId: 'rec', voiceRef: 'private-id', assetIds: ['asset'] };
  const record = { kind: 'tts', jobId: 'task', recordId: 'rec', assetId: 'asset', text: '问好', voiceRef: 'private-id',
    voiceSnapshot: { name: '旧名称', source: 'voice_cloning' }, parameters: { speed: 1.2, pitch: 0, volume: 1 } };
  const calls = responses(t, job, record, { ...job, kind: 'clone' }, { ...job, jobId: 'other' },
    { ...job, assetIds: ['other'] }, job, { ...record, jobId: 'other' }, job, { ...record, assetId: 'other' },
    job, { ...record, voiceRef: 'other' }, job, error('AUDIO_RECORD_NOT_FOUND', 404));
  const props = { taskId: 'task', assetId: 'asset', voiceId: 'private-id' };
  const detail = await readDubbingRecord(props);
  assert.deepEqual(detail, { voiceRef: record.voiceRef, voiceSnapshot: record.voiceSnapshot, text: record.text, parameters: record.parameters });
  assert.deepEqual(calls.map(c => [c.method, c.url]), [['GET', '/api/v1/audio/jobs/task'], ['GET', '/api/v1/audio/records/rec']]);
  for (let i = 0; i < 3; i++) await assert.rejects(readDubbingRecord(props), /任务与当前作品不符/);
  for (let i = 0; i < 3; i++) await assert.rejects(readDubbingRecord(props), /记录与当前作品不符/);
  await assert.rejects(readDubbingRecord(props), { status: 404 });
  globalThis.window = { innerWidth: 1200, innerHeight: 800 };
  t.after(() => { delete globalThis.window; });
  const render = voiceSnapshot => renderToStaticMarkup(createElement(AudioDetail, {
    ...props, voiceSnapshot, ...detail.parameters, prompt: detail.text, showEditActions: false,
  }));
  assert.match(render(detail.voiceSnapshot), /问好.*声调 0.*旧名称.*复刻音色/s);
  assert.doesNotMatch(render(null), /private-id|未命名音色|复刻音色|截取|变速/);
});

test('配音详情在首个请求期间关闭，不再请求记录', async t => {
  const { readDubbingRecord } = await server.ssrLoadModule('/src/api/CreationConversationHttp.js');
  const controller = new AbortController();
  const calls = responses(t, () => {
    controller.abort();
    return Response.json({ jobId: 'task', kind: 'tts', status: 'ready', assetIds: ['asset'], recordId: 'r' });
  });
  await assert.rejects(readDubbingRecord({ taskId: 'task', assetId: 'asset', signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls.length, 1);
});

test('视频详情按轮次重签，封面不作播放地址，音频按原件数据展示且无逐项请求', async t => {
  const { default: VideoDetail } = await server.ssrLoadModule('/src/components/CreationVideoDetailModal.jsx');
  const references = [
    { assetId: 'movie', role: 'reference', mediaType: 'video', thumbnailUrl: '/expired.jpg' },
    { materialId: 'cert', role: 'reference', mediaType: 'image', thumbnailUrl: '/stale.jpg' },
    { assetId: 'audio', role: 'reference', mediaType: 'audio' },
    { assetId: 'other', role: 'reference', mediaType: 'video' },
    { assetId: 'gone', role: 'reference', mediaType: 'image', thumbnailUrl: '/gone.jpg' },
  ];
  const calls = responses(t, { assets: [
    { assetId: 'audio', available: true, originalUrl: '/sound.wav', filename: '原始配音文件名称.wav', size: 153600 },
    { assetId: 'movie', available: true, originalUrl: '/movie.mp4', previewVideoUrl: '/web.mp4', posterUrl: '/cover.jpg' },
    { assetId: 'gone', available: false },
    { assetId: 'other', available: true, originalUrl: '/other.mp4', thumbnailUrl: '/other.jpg' },
  ], materials: [{ materialId: 'cert', available: true, previewUnavailable: true }] });
  const media = await transport.resolveTurnReferences({ turnId: 't', references, purpose: 'detail' });
  assert.deepEqual(media.refVideos.map(file => [file.videoUrl, file.posterUrl]), [['/web.mp4', '/cover.jpg'], ['/other.mp4', '/other.jpg']]);
  assert.equal(media.refImages.length, 0);
  assert.equal(media.referenceFiles[1].materialId, 'cert');
  assert.equal(media.referenceFiles[1].previewUrl, undefined);
  assert.equal(media.referenceFiles[4].referenceUnavailable, true);
  assert.deepEqual(calls.map(c => [c.url, c.method, c.body]), [['/api/v1/assets/resolve', 'POST', {
    turnId: 't', assetIds: ['movie', 'audio', 'other', 'gone'], materialIds: ['cert'],
  }]]);
  globalThis.window = { innerWidth: 1400, innerHeight: 860 };
  t.after(() => { delete globalThis.window; });
  const render = props => renderToStaticMarkup(createElement(VideoDetail, { showEditActions: false, videoUrl: '/main.mp4', ...props }));
  const html = render(media);
  assert.match(html, /参考视频.*cover.jpg.*参考音频.*truncate[^>]*title="原始配音文件名称.wav".*150 KB/s);
  assert.doesNotMatch(html, /expired.jpg|stale.jpg|gone.jpg|audio.mp3|>2M</);
  assert.doesNotMatch(render({ refAudios: [{}], refVideos: [{ previewUrl: '/pic.jpg' }] }), /参考音频|参考视频/);
});

test('首尾帧按角色还原，封面或原图均可显示，缺失一端不借另一端', async t => {
  const references = [
    { assetId: 'tail', mediaType: 'image', role: 'last_frame' },
    { assetId: 'head', mediaType: 'image', role: 'first_frame' },
  ];
  const head = { assetId: 'head', available: true, originalUrl: '/head.png' };
  const tail = { assetId: 'tail', available: true, thumbnailUrl: '/tail.jpg' };
  responses(t, { assets: [head, tail], materials: [] }, { assets: [head, { assetId: 'tail', available: false }], materials: [] });
  const resolve = () => transport.resolveTurnReferences({ turnId: 't', references, purpose: 'detail' });
  const media = await resolve();
  assert.equal(media.firstFrame, '/head.png');
  assert.equal(media.lastFrame, '/tail.jpg');
  assert.equal(media.lastFrameFile.role, 'last_frame');
  assert.deepEqual(media.referenceFiles.map(file => file.assetId), ['tail', 'head']);
  assert.equal((await resolve()).lastFrame, '');
});

test('参考模式两种字段统一显示，时长和比例缺失不补值，首尾帧可与混合参考并列', async t => {
  const { formatReferenceMode } = await server.ssrLoadModule('/src/utils/referenceMode.js');
  const { default: VideoDetail } = await server.ssrLoadModule('/src/components/CreationVideoDetailModal.jsx');
  const { default: Tags } = await server.ssrLoadModule('/src/components/creation/CreationConversationPromptTags.jsx');
  for (const [mode, label] of Object.entries({ start_end: '首尾帧', first_frame: '首帧', last_frame: '尾帧',
    text_to_video: '文生视频', reference_subjects: '参考主体', full: '全能参考' })) {
    assert.equal(formatReferenceMode(mode), label);
    assert.equal(formatReferenceMode('', mode), label);
  }
  assert.equal(formatReferenceMode('full', '用户提供的标签'), '用户提供的标签');
  globalThis.window = { innerWidth: 1400, innerHeight: 860 };
  t.after(() => { delete globalThis.window; });
  const html = renderToStaticMarkup(createElement(VideoDetail, {
    showEditActions: false, videoUrl: '/output.mp4', firstFrame: '/one.png', lastFrame: '/two.png',
    refImages: [{ url: '/three.png' }], refVideos: [{ originalUrl: '/four.mp4' }], refAudios: [{ filename: '文件.wav' }],
    refMode: 'start_end', duration: '', sound: false,
  }));
  assert.match(html, />首帧<.*>尾帧<.*参考图.*参考视频.*参考音频.*>首尾帧<.*>无声音</s);
  assert.doesNotMatch(html, /16:9|>秒<|start_end/);
  const tags = renderToStaticMarkup(createElement(Tags, { turn: { genType: 'dubbing', duration: ' ', speed: '', pitch: 0 } }));
  assert.match(tags, />声调 0</);
  assert.doesNotMatch(tags, /秒|语速/);
});

test('重新编辑匹配图片张数选项，视频保留关闭声音、同资产不同主体和混合顺序，不触发生成', async t => {
  const { buildConversationReeditPrefill, useCreationConversationMedia } = await server.ssrLoadModule('/src/components/creation/useCreationConversationMedia.js');
  const { useCreationInputFiles } = await server.ssrLoadModule('/src/components/creation/useCreationInputFiles.js');
  const { trimFilesToModelReferenceLimits, isImageFile } = await server.ssrLoadModule('/src/components/creation/CreationFileUtils.js');
  const references = [
    { assetId: 'v', mediaType: 'video', role: 'reference' },
    { assetId: 'i', mediaType: 'image', role: 'subject', name: '甲' },
    { assetId: 'a', mediaType: 'audio', role: 'reference' },
    { materialId: 'm', mediaType: 'image', role: 'reference' },
    { assetId: 'i', mediaType: 'image', role: 'subject', name: '乙' },
  ];
  const calls = responses(t, page({ ...turn, input: { ...turn.input, parameters: { n: 3 } } },
    { ...turn, id: 'video', sequence: 2, mediaType: 'video',
      input: { modelRef: 'v-ref', references, parameters: { mode: 'full', generateAudio: false, durationSeconds: 8 } } }), {
    assets: [
      { assetId: 'i', available: true, originalUrl: '/i.jpg' },
      { assetId: 'a', available: true, filename: '音效.wav', contentType: 'audio/wav', size: 1024 },
      { assetId: 'v', available: true, originalUrl: '/v.mp4', posterUrl: '/cover.jpg' },
    ], materials: [{ materialId: 'm', available: true, previewUnavailable: true }],
  });
  const { items: [image, video] } = await transport.listTurns({ sessionId: 's' });
  const picture = buildConversationReeditPrefill({ ...image.input, type: 'image' }, image.input);
  assert.equal(image.input.count, 3);
  assert.equal(picture.count, '3张');
  assert.ok(getModelParams('image', 'image-ref', { 'image-ref': { max_output_images: 4, supported_sizes: ['1K'] } }).counts.includes(picture.count));
  const store = createCreationConversationStore('owner');
  store.selectSession('s');
  const modes = [];
  let reedit, media;
  function Actions() {
    const controls = useCreationConversationMedia({
      store, saveRef: {}, changeType: type => modes.push(type), controller: { submit: assert.fail },
      transport: { ...transport, async resolveTurnReferences(args) {
        media = await transport.resolveTurnReferences(args);
        return media;
      } },
    });
    reedit = controls.actions.reedit;
    return null;
  }
  renderToStaticMarkup(createElement(Actions));
  await reedit({ ...image.input, type: 'image' }, target);
  await reedit({ ...video.input, type: 'video' }, { ...target, turnId: video.id });
  assert.deepEqual(modes, ['image', 'video']);
  const prefill = buildConversationReeditPrefill({ ...video.input, type: 'video' }, media);
  assert.equal(prefill.soundEnabled, false);
  assert.equal(prefill.duration, '8s');
  assert.equal(prefill.model, 'v-ref');
  assert.deepEqual(prefill.files.map(f => [f.materialId || f.assetId, f.role, f.mediaType]),
    references.map(f => [f.materialId || f.assetId, f.role, f.mediaType]));
  assert.equal(prefill.files[3].isLiveMaterial, true);
  assert.equal(prefill.files[3].previewUrl, '');
  assert.equal(isImageFile(prefill.files[0]), false);
  assert.deepEqual([prefill.files[2].name, prefill.files[2].size, prefill.files[2].type], ['音效.wav', 1024, 'audio/wav']);
  function Probe() {
    const { files, replaceFiles } = useCreationInputFiles({ refMode: prefill.refMode });
    if (!files.length) replaceFiles(prefill.files);
    return files.map(file => file.name || file.assetId).join(',');
  }
  assert.equal(renderToStaticMarkup(createElement(Probe)), 'v,甲,音效.wav,m,乙');
  const trimmed = trimFilesToModelReferenceLimits(prefill.files, { max_reference_images: 2, max_reference_audios: 1 });
  assert.deepEqual(trimmed.map(file => file.assetId), ['v', 'i', 'a', 'm']);
  assert.deepEqual(calls.map(c => [c.method, c.url]), [['GET', root + '/sessions/s/turns'], ['POST', '/api/v1/assets/resolve']]);
});

test('二次编辑标签只展示该场景采用的参数，普通提示词不触发编辑', async t => {
  const { default: Tags } = await server.ssrLoadModule('/src/components/creation/CreationConversationPromptTags.jsx');
  responses(t, page(
    { ...turn, input: { sceneKey: 'image.smart_upscale', parameters: { prompt: '山水', size: '4K', aspectRatio: '3:2' } } },
    { ...turn, input: { sceneKey: 'image.outpaint', parameters: { prompt: '山水', geometry: { top: 0, right: 20, bottom: 30, left: 0 } } } },
    { ...turn, input: { modelRef: 'image-ref', parameters: { prompt: '多机位，智能超清，扩图', n: 2 } } },
  ));
  const { items } = await transport.listTurns({ sessionId: 's' });
  const render = turn => renderToStaticMarkup(createElement(Tags, { turn }));
  assert.match(render(items[0]), />智能超清：3:2 · 4K</);
  assert.doesNotMatch(render({ ...items[0].input, count: 3 }), /张|image.smart_upscale/);
  const expansion = render({ ...items[1].input, count: 4, ratio: '5:4', resolution: '2K' });
  assert.match(expansion, />扩图：右 20px · 下 30px</);
  assert.doesNotMatch(expansion, /左 0px|上 0px|5:4|2K|张|image.outpaint/);
  assert.match(render(items[2]), />2张</);
  assert.doesNotMatch(render(items[2]), /多机位|智能超清|扩图/);
});
test('单一情绪转换为整段参数，多情绪和画布降级并保留停顿语气词', async t => {
  const caps = ['happy', 'sad'];
  const marked = '{happy}你好<#3#>{/happy}{happy}回来啦(laughs){/happy}';
  const single = dubbingSubmission(marked, caps);
  assert.deepEqual(single, { text: '你好<#3#>回来啦(laughs)', emotion: 'happy' });
  const mixed = '{happy}你好<#3#>{/happy}{sad}回来啦(laughs){/sad}';
  for (const fallback of [dubbingSubmission(marked, []), dubbingSubmission(mixed, caps)]) {
    assert.equal(fallback.text, single.text);
    assert.equal(fallback.emotion, undefined);
    assert.ok(fallback.warning);
  }
  const input = creationComposerInput({ genType: 'dubbing', model: 'voice', prompt: single.text, emotion: single.emotion, voiceId: 'v' },
    [{ model_id: 'voice', modelRef: 'ref', is_enabled: true }]);
  const calls = responses(t, { ...receipt, turn: { ...turn, mediaType: 'audio', input: { text: single.text, voiceRef: 'v' } } });
  const controller = createCreationConversationController(createCreationConversationStore('owner'), transport);
  await controller.submit({ ...request, input, mediaType: 'dubbing' });
  assert.equal(calls[0].body.input.parameters.emotion, 'happy');
  assert.equal(calls[0].body.input.text, single.text);
});
