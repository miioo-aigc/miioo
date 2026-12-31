import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { applyModelResult, validateModelResult } from '../src/utils/ModelConfigState.js';
import { publishModelConfig, subscribeModelConfig } from '../src/api/ModelConfigEvents.js';
const source = readFileSync(new URL('../src/components/ApiConfigModal.jsx', import.meta.url), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
const entity = { id: 'b', provider_id: 'q', category: 'image', name: '新模型', model_id: 'new', is_enabled: true, is_default: true };
test('跨服务商同步默认、删除副本，保留其他分类及草稿', () => {
  const tabs = { 图片模型: [{ id: 'a', isDefault: true }], 视频模型: [{ id: 'v', isDefault: true }] };
  const state = { onelinkProviderId: 'p', onelinkModelsByTab: tabs, activeOtherProviderId: 'q',
    editProviderModelsByTab: { 图片模型: [{ id: 'b' }] }, otherProviders: [{ id: 'q', modelsByTab: { 图片模型: [{ id: 'b' }] } }], draft: '保留' };
  const next = applyModelResult(state, '图片模型', 'q', 'b', entity, x => x);
  assert.equal(next.onelinkModelsByTab.图片模型[0].isDefault, false);
  assert.equal(next.onelinkModelsByTab.视频模型[0].isDefault, true);
  assert.equal(next.otherProviders[0].modelsByTab.图片模型[0].isDefault, true);
  assert.equal(next.draft, '保留');
  assert.equal(applyModelResult(next, '图片模型', 'q', 'b', null, x => x).otherProviders[0].modelsByTab.图片模型.length, 0);
});
test('异常编号、归属、分类和状态被拒绝；规范实体可采用', () => {
  assert.equal(validateModelResult(entity, 'q', 'image', 'b'), entity);
  for (const value of [null, {}, { ...entity, id: 'x' }, { ...entity, provider_id: 'p' }, { ...entity, category: 'video' }, { ...entity, is_default: undefined }]) {
    assert.throws(() => validateModelResult(value, 'q', 'image', 'b'));
  }
});
test('主配置等读取成功才打开，失败与失效不打开', async () => {
  const body = source.slice(source.indexOf('  const openOneLinkConfig ='), source.indexOf('  const openOtherProviderConfig ='));
  for (const mode of ['success', 'failure', 'hintFailure', 'closed']) {
    let current = true, state = { childView: null }, resolve, reject;
    const messages = [];
    const bindings = { readStatus: 'ready', primaryReadRequest: { current: null }, getPrimaryPending: () => null,
      modelScope: { current: 0 }, captureModelScope: () => () => current, pendingOtherModels: () => [],
      loadModelsFromBackend: () => new Promise((yes, no) => { resolve = yes; reject = no; }),
      apiGetProviderWithKeyHint: async () => {
        if (mode === 'hintFailure') throw new Error();
        return { id: 'p', masked: 'abcd********wxyz', revision: 7 };
      },
      setState: fn => { state = fn(state); }, showToast: (...args) => messages.push(args) };
    const open = new Function(...Object.keys(bindings), body + '; return openOneLinkConfig;')(...Object.values(bindings));
    const task = open(); await tick(); assert.equal(state.childView, null);
    if (mode === 'closed') current = false;
    if (mode === 'failure') reject(new Error()); else resolve(true);
    await task; assert.equal(state.childView, mode === 'success' ? 'onelink-config' : null);
    assert.equal(messages.length, mode === 'failure' || mode === 'hintFailure' ? 1 : 0);
    if (mode === 'success') {
      assert.equal(state.onelinkKeyHint, 'abcd********wxyz');
      assert.equal(state.onelinkApiKeyActual, '');
      assert.equal(state.onelinkRevision, 7);
    } else {
      assert.equal(state.onelinkKeyHint, undefined);
    }
  }
});
