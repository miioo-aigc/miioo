import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  getModelAvailability,
  normalizeProviderModel,
  resolveEffectiveDefaultModel,
} from '../src/utils/ModelDirectoryAdapter.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const chatModel = (overrides = {}) => ({
  modelRef: 'onelink:model:chat',
  modelId: 'chat-raw',
  category: 'chat',
  name: 'Chat',
  description: null,
  enabled: true,
  runnable: true,
  unavailableReason: null,
  isDefault: false,
  preferences: [],
  adaptation: { metadata: { contextWindow: 128000 } },
  ...overrides,
});

test('平台默认模型标记为有效默认，同时保持非个人默认', () => {
  const defaults = [{
    usage: 'chat',
    modelRef: 'onelink:model:chat',
    source: 'platform',
    effective: true,
    unavailableReason: null,
  }];
  const [model] = [normalizeProviderModel(chatModel(), { defaults })];
  assert.equal(model.is_default, true);
  assert.equal(model.is_personal_default, false);
  assert.equal(model.default_source, 'platform');
  assert.equal(model.runnable, true);
});

test('个人无效默认保留目标和原因，不冒充可运行默认', () => {
  const defaults = [{
    usage: 'chat',
    modelRef: 'onelink:model:chat',
    source: 'user',
    effective: false,
    unavailableReason: 'MODEL_ROUTE_DISABLED',
  }];
  const raw = chatModel({ runnable: false, unavailableReason: 'MODEL_ROUTE_DISABLED' });
  const [model] = [normalizeProviderModel(raw, { defaults })];
  const resolved = resolveEffectiveDefaultModel([raw], defaults, 'chat');
  assert.equal(model.default_source, 'invalid');
  assert.equal(model.default_model_ref, 'onelink:model:chat');
  assert.equal(model.default_unavailable_reason, 'MODEL_ROUTE_DISABLED');
  assert.equal(resolved.model, null);
  assert.equal(resolved.defaultEntry.unavailableReason, 'MODEL_ROUTE_DISABLED');
});

test('图片能力从用途能力与动态参数映射，避免沿用页面硬编码', () => {
  const raw = {
    modelRef: 'onelink:model:image',
    modelId: 'image-raw',
    category: 'image',
    name: 'Image',
    enabled: false,
    runnable: false,
    image: {
      enabled: true,
      runnable: true,
      unavailableReason: null,
      isDefault: false,
      adaptation: { metadata: { image: { modes: ['generate'] } } },
      parameters: {
        allowedAspectRatios: ['16:9', '1:1'],
        allowedSizes: ['1K', '2K'],
        defaultSize: '2K',
        maxN: 4,
        maxReferenceImages: 3,
      },
    },
  };
  const model = normalizeProviderModel(raw, { category: 'image' });
  assert.equal(getModelAvailability(raw, 'image'), raw.image);
  assert.equal(model.is_enabled, true);
  assert.equal(model.runnable, true);
  assert.deepEqual(model.capabilities.supported_aspect_ratios, ['16:9', '1:1']);
  assert.deepEqual(model.capabilities.supported_sizes, ['1K', '2K']);
  assert.equal(model.capabilities.max_output_images, 4);
  assert.equal(model.capabilities.max_reference_images, 3);
  assert.equal(model.capabilities.defaults.resolution, '2K');
});

test('目录适配使用 v1 契约，模型目录失败不会被伪装为空列表', () => {
  const api = read('src/api/config.js');
  assert.match(api, /\/api\/v1\/providers\/onelink/);
  assert.match(api, /\/api\/v1\/audio\/models/);
  assert.match(api, /模型列表响应异常，请重试/);
  assert.doesNotMatch(api, /fetch\(`\$\{BASE\}\/api\/models/);
});

test('配置弹窗按保存 Key、测试、重新读取目录的新顺序执行', () => {
  const source = read('src/components/ApiConfigModal.jsx');
  const save = source.indexOf('await apiSaveProviderCredential');
  const test = source.indexOf('await apiTestConnection()', save);
  const reload = source.indexOf('await loadModelsFromBackend', test);
  assert.ok(save >= 0 && test > save && reload > test);
  assert.doesNotMatch(source, /catalogManaged/);
  assert.match(source.slice(source.indexOf("case 'onelink-config'"), source.indexOf("case 'edit-onelink-model'")), /onAddModel=/);
});
