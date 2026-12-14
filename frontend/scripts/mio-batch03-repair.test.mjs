import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { normalizeProviderModel } from '../src/utils/ModelDirectoryAdapter.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('实际目录投影进入弹窗动作后可发出默认和启停请求', async () => {
  const source = read('src/components/ApiConfigModal.jsx');
  const start = source.indexOf('  const mutateOnelinkModel =');
  const body = source.slice(start, source.indexOf('  const toggleOnelinkModel', start));
  const target = normalizeProviderModel({ modelRef: 'onelink:model:test', category: 'chat', enabled: true, runnable: true });
  for (const [action, expected] of [['default', { isDefault: true }], ['toggle', { enabled: false }]]) {
    const writes = [], reads = [], primaryMutation = { current: null };
    const env = {
      pendingOtherModels: () => [], getPrimaryPending: () => false, providerEnableQueue: { has: () => false },
      state: { activeModelTab: 'chat', onelinkProviderId: 'p', onelinkRevision: 7, onelinkModelsByTab: { chat: [target] } },
      captureModelScope: () => () => true, acquirePrimaryRequest: () => ({ finish() {} }),
      primaryMutation, modelRevision: { current: 0 },
      apiUpdateProviderModel: async value => { writes.push(value); return { revision: 8 }; },
      setState: () => {}, loadModelsFromBackend: async (...args) => reads.push(args),
      getTabCategory: () => 'chat', showToast: (...args) => assert.fail(JSON.stringify(args)),
      getProviderModelMessage: (_code, fallback) => fallback, setConflict: () => assert.fail('unexpected conflict'),
    };
    const mutate = new Function(...Object.keys(env), body + ';return mutateOnelinkModel;')(...Object.values(env));
    await mutate(target.id, action);
    assert.deepEqual(writes, [{ modelRef: target.modelRef, expectedRevision: 7, usage: 'chat', ...expected }]);
    assert.equal(reads.length, 1);
    assert.equal(primaryMutation.current, null);
  }
});

test('试听刷新更换短期地址但不自动播放，后续主动点击播放', async () => {
  const source = read('src/utils/voicePreviewPlayer.js').replace(/^import .*;$/gm, '').replaceAll('export ', '');
  const audios = [];
  class Audio {
    constructor(url) { this.url = url; audios.push(this); }
    removeAttribute() {}
    load() {}
  }
  let plays = 0, reloads = 0;
  const createMediaPlaybackSession = (_audio, { onChange }) => ({
    play: async () => { plays++; onChange({ status: 'playing' }); },
    reload: () => { reloads++; onChange({ status: 'ready' }); },
    getState: () => ({ status: 'ready' }), dispose() {},
  });
  const api = new Function('Audio', 'createMediaPlaybackSession', source + ';return {toggleVoicePreview};')(Audio, createMediaPlaybackSession);
  await api.toggleVoicePreview({ key: 'v', url: '/expired' });
  await api.toggleVoicePreview({ key: 'v', url: '/fresh', preloadOnly: true });
  assert.equal(plays, 1);
  assert.equal(reloads, 1);
  assert.equal(audios[1].url, '/fresh');
  await api.toggleVoicePreview({ key: 'v', url: '/fresh' });
  assert.equal(plays, 2);
});

test('启停成功在自身写锁内可回读目录，其他写入不能绕锁，开关与修订回填', async () => {
  const source = read('src/components/ApiConfigModal.jsx');
  const start = source.indexOf('  const loadModelsFromBackend = useCallback(');
  const end = source.indexOf('  const initializeFromBackend', start);
  const definition = source.slice(start, end);
  let state = { onelinkRevision: 7 }, reads = 0;
  let prepared = 0; const request = { isCurrent: () => true, beforeApply: () => { prepared++; } };
  const env = { useCallback: fn => fn, primaryMutation: { current: request }, captureModelScope: () => () => true,
    modelRevision: { current: 0 }, apiGetProviderModels: async () => { reads++; return { provider: { revision: 8 }, items: [] }; },
    sortModels: models => models, projectProviderDirectory: () => ({ modelsByTab: { chat: [{ enabled: false }] }, defaults: [], stale: false, total: 1 }),
    setState: update => { state = update(state); }, showToast: () => assert.fail('不应提示失败') };
  const load = new Function(...Object.keys(env), definition + ';return loadModelsFromBackend;')(...Object.values(env));
  await load('p', () => true, true);
  assert.equal(reads, 0);
  await load('p', () => true, true, { isCurrent: () => true });
  assert.equal(reads, 0);
  assert.equal(await load('p', () => true, true, request), true);
  assert.equal(reads, 1); assert.equal(state.onelinkRevision, 8); assert.equal(prepared, 1);
  assert.equal(state.onelinkModelsByTab.chat[0].enabled, false);
  const actionStart = source.indexOf('  const mutateOnelinkModel =');
  const action = source.slice(actionStart, source.indexOf('  const toggleOnelinkModel', actionStart));
  assert.ok(action.includes('loadModelsFromBackend(providerId, isCurrent, true, request)'));
});


test('位移动画执行坐标反转并保持原有320毫秒缓动', () => {
  const source = read('src/components/ApiConfigModal.jsx');
  const start = source.indexOf('    for (const [id, el]', source.indexOf('  useLayoutEffect(() => {', source.indexOf('function ConfigModelModal')));
  const end = source.indexOf('  }, [activeModels]);', start);
  const animated = [];
  const card = { getBoundingClientRect: () => ({top:100}), getAnimations: () => [], animate: (frames, options) => { animated.push({frames,options}); return {}; } };
  new Function('cardRefs','prevPositions',source.slice(start,end))({current:{a:card}}, {current:{a:20}});
  assert.deepEqual(animated[0].frames, [{transform:'translateY(-80px)'},{transform:'translateY(0)'}]);
  assert.equal(animated[0].options.duration,320);
  assert.equal(animated[0].options.easing,'cubic-bezier(0.4, 0, 0.2, 1)');
});

test('React 延后执行状态更新时，写操作释放锁不能使成功目录回填失效', async () => {
  const source = read('src/components/ApiConfigModal.jsx');
  const loadStart = source.indexOf('  const loadModelsFromBackend = useCallback(');
  const loadBody = source.slice(loadStart, source.indexOf('  const initializeFromBackend', loadStart));
  const actionStart = source.indexOf('  const mutateOnelinkModel =');
  const actionBody = source.slice(actionStart, source.indexOf('  const toggleOnelinkModel', actionStart));
  const target = normalizeProviderModel({ modelRef: 'onelink:model:test', category: 'chat', enabled: true, runnable: true });
  let state = { activeModelTab: 'chat', onelinkProviderId: 'p', onelinkRevision: 7, onelinkModelsByTab: { chat: [target] } };
  const queue = [], modelRevision = {current:0}, primaryMutation = {current:null};
  let finished = false;
  const env = { useCallback: fn => fn, state, modelRevision, primaryMutation,
    pendingOtherModels: () => [], getPrimaryPending: () => false, providerEnableQueue: {has:()=>false},
    captureModelScope: () => () => true, acquirePrimaryRequest: () => ({isCurrent:()=>true,finish(){finished=true;}}),
    apiUpdateProviderModel: async () => ({revision:8}),
    apiGetProviderModels: async () => ({provider:{revision:8},items:[]}),
    projectProviderDirectory: () => ({modelsByTab:{chat:[{...target,enabled:false}]},defaults:[],total:1}),
    sortModels: models => models, setState: update => queue.push(update), getTabCategory: () => 'chat',
    showToast: () => assert.fail('操作失败'), getProviderModelMessage: (_code, fallback) => fallback,
  };
  const run = new Function(...Object.keys(env), loadBody + actionBody + ';return mutateOnelinkModel;')(...Object.values(env));
  await run(target.id, 'toggle');
  assert.equal(finished,true); assert.equal(primaryMutation.current,null);
  // 模拟 React 在异步任务 finally 结束后才消费 updater，而非替身立即执行。
  for (const update of queue) state = update(state);
  assert.equal(state.onelinkModelsByTab.chat[0].enabled,false);
  assert.equal(state.onelinkRevision,8);
});
