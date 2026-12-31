import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  normalizeDefaultEntries,
  normalizeProviderModel,
  resolveEffectiveDefaultModel,
} from '../src/utils/ModelDirectoryAdapter.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const baseItem = (overrides = {}) => ({
  modelRef: 'onelink:model:m1',
  modelId: 'm1',
  category: 'chat',
  name: 'M1',
  description: 'desc',
  enabled: true,
  runnable: true,
  unavailableReason: null,
  isDefault: false,
  preferences: [],
  adaptation: { metadata: { contextWindow: 32000 } },
  ...overrides,
});

test('模型目录兼容数组和按用途对象两种 defaults 形态', () => {
  assert.deepEqual(normalizeDefaultEntries({ chat: { modelRef: 'a', effective: true } }), [
    { usage: 'chat', modelRef: 'a', effective: true },
  ]);
  assert.equal(normalizeDefaultEntries([{ usage: 'image' }])[0].usage, 'image');
  assert.deepEqual(normalizeDefaultEntries(null), []);
});

test('个人启用偏好与有效默认分离，停用个人默认仍可清除', () => {
  const defaults = [{ usage: 'chat', modelRef: 'onelink:model:m1', source: 'user', effective: false, unavailableReason: 'MODEL_DISABLED' }];
  const model = normalizeProviderModel(baseItem({
    enabled: false,
    runnable: false,
    unavailableReason: 'MODEL_DISABLED',
  }), { defaults });
  assert.equal(model.isPersonalDefault, true);
  assert.equal(model.is_default, false);
  assert.equal(model.defaultSource, 'invalid');
  assert.equal(model.default_model_ref, 'onelink:model:m1');
  assert.equal(model.can_set_preference, true);
});

test('目录将偏好映射回 UI，并保留稳定 modelRef 与 raw modelId', () => {
  const raw = baseItem({ isDefault: true, preferences: [{ usage: 'chat', enabled: true, isDefault: true }] });
  const defaults = [{ usage: 'chat', modelRef: raw.modelRef, source: 'user', effective: true }];
  const model = normalizeProviderModel(raw, { defaults });
  assert.equal(model.id, raw.modelRef);
  assert.equal(model.modelRef, raw.modelRef);
  assert.equal(model.modelId, raw.modelId);
  assert.equal(model.isDefault, true);
  assert.equal(model.isEffectiveDefault, true);
});

test('配音启用回读不受顶层路由未适配影响，平台默认不等于个人默认', () => {
  const raw = baseItem({
    category: 'voice', modelId: 'speech-2.8-turbo', runnable: false, unavailableReason: 'ADAPTER_PENDING',
    voice: { enabled: true, runnable: true, unavailableReason: null },
    preferences: [{ usage: 'voice', enabled: true, isDefault: false, effectiveDefault: true }],
  });
  const defaults = [{ usage: 'voice', modelRef: raw.modelRef, source: 'platform', effective: true }];
  const model = normalizeProviderModel(raw, { defaults });
  assert.equal(model.enabled, true);
  assert.equal(model.can_set_preference, true);
  assert.equal(model.runnable, true);
  assert.equal(model.unavailableReason, null);
  assert.equal(model.isPersonalDefault, false);
  assert.equal(model.isEffectiveDefault, true);
  assert.equal(resolveEffectiveDefaultModel([raw], defaults, 'voice').model, raw);
});

test('配音停用后显示真实原因，保留取消个人默认的能力', () => {
  const model = normalizeProviderModel(baseItem({
    category: 'voice', voice: { enabled: false, runnable: false, unavailableReason: 'MODEL_DISABLED' },
    preferences: [{ usage: 'voice', enabled: false, isDefault: true }],
  }));
  assert.equal(model.enabled, false);
  assert.equal(model.runnable, false);
  assert.equal(model.unavailableReason, 'MODEL_DISABLED');
  assert.equal(model.isPersonalDefault, true);
});

test('上下文窗口只接受正安全整数，不按名称猜测', () => {
  const valid = normalizeProviderModel(baseItem());
  const invalid = normalizeProviderModel(baseItem({
    adaptation: { metadata: { contextWindow: '128k' } },
  }));
  assert.equal(valid.capabilities.contextWindow, 32000);
  assert.equal(invalid.capabilities.contextWindow, '128k');
  assert.equal(resolveEffectiveDefaultModel([baseItem()], [], 'chat').model, null);
});

test('模型写操作使用 revision 和稳定 modelRef，不再创建或删除平台模型', () => {
  const api = read('src/api/config.js');
  assert.match(api, /apiUpdateProviderModel/);
  assert.match(api, /expectedRevision/);
  assert.match(api, /modelRef/);
  assert.match(api, /不能新增模型/);
  assert.match(api, /不能由普通用户删除/);
});

test('能力消费层只接收启用且可运行模型', () => {
  const hook = read('src/hooks/useAvailableModels.js');
  assert.match(hook, /model\.is_enabled === true && model\.runnable !== false/);
});
