import {
  assertAuthSessionGeneration,
  getAuthSessionGeneration,
  requestJson,
} from './request.js';
import { publishModelConfig } from './ModelConfigEvents.js';
import { cached, invalidate } from '../utils/cache.js';
import { K, TTL, MEDIUM } from '../utils/cacheKeys.js';
import {
  getUsageDefaultEntry,
  normalizeDefaultEntries,
  normalizeProviderModels,
  resolveEffectiveDefaultModel,
} from '../utils/ModelDirectoryAdapter.js';

const PROVIDER_URL = '/api/v1/providers/onelink';
const AUDIO_MODELS_URL = '/api/v1/audio/models';

function invalidateModelDirectory() {
  invalidate('models:');
}

async function attachConflictProvider(error, generation, signal) {
  if (error?.status !== 409 || error?.code !== 'PROVIDER_REVISION_CONFLICT') return;
  try {
    error.currentProvider = await apiGetProvider({ signal });
    assertAuthSessionGeneration(generation);
  } catch (readError) {
    if (readError?.status === 401 || readError?.name === 'AbortError') throw readError;
    error.providerReadError = readError;
  }
}

async function writeProvider(path, options) {
  const generation = getAuthSessionGeneration();
  let succeeded = false;
  try {
    const result = await requestJson(`${PROVIDER_URL}${path}`, options);
    assertAuthSessionGeneration(generation);
    succeeded = true;
    return result;
  } catch (error) {
    await attachConflictProvider(error, generation, options?.signal);
    throw error;
  } finally {
    if (succeeded && generation === getAuthSessionGeneration()) {
      invalidateModelDirectory();
      publishModelConfig(generation);
    }
  }
}

export function apiGetProvider({ signal } = {}) {
  return requestJson(PROVIDER_URL, { signal });
}

export function apiGetProviderWithKeyHint({ signal } = {}) {
  return requestJson(`${PROVIDER_URL}/credential`, { signal });
}

export function apiSaveProviderCredential({ apiKey, expectedRevision }, { signal } = {}) {
  return writeProvider('/credential', {
    method: 'PUT',
    body: { apiKey, expectedRevision },
    signal,
  });
}

export function apiUpdateProvider(input, legacyData) {
  if (input && typeof input === 'object' && legacyData === undefined) {
    const {
      expectedRevision,
      enabled,
      defaultImageWatermark,
      defaultVideoWatermark,
    } = input;
    return writeProvider('', {
      method: 'PATCH',
      body: {
        expectedRevision,
        ...(enabled !== undefined ? { enabled } : {}),
        ...(defaultImageWatermark !== undefined ? { defaultImageWatermark } : {}),
        ...(defaultVideoWatermark !== undefined ? { defaultVideoWatermark } : {}),
      },
      signal: input.signal,
    });
  }

  // 兼容 ProviderEnableQueue 和尚未迁移的旧调用；新代码应传完整 expectedRevision。
  return apiGetProvider().then(async provider => {
    if (!provider) throw new Error('请先配置 OneLinkAI API Key');
    const updated = await apiUpdateProvider({
      expectedRevision: legacyData?.expectedRevision ?? provider.revision,
      enabled: legacyData?.enabled ?? legacyData?.is_enabled,
      defaultImageWatermark: legacyData?.defaultImageWatermark
        ?? legacyData?.default_image_watermark,
      defaultVideoWatermark: legacyData?.defaultVideoWatermark
        ?? legacyData?.default_video_watermark,
    });
    return {
      ...updated,
      provider_type: 'onelink',
      name: 'OneLinkAI',
      is_enabled: updated.enabled,
      createdAt: updated.catalog?.succeededAt,
      api_key_masked: updated.masked,
    };
  });
}

export function apiTestConnection(_providerId, { signal } = {}) {
  return writeProvider('/test', {
    method: 'POST',
    body: {},
    signal,
  });
}

export function apiGetProviderModels({ category, signal } = {}) {
  const query = category === undefined ? '' : `?${new URLSearchParams({ category })}`;
  return requestJson(`${PROVIDER_URL}/models${query}`, { signal });
}

export function apiUpdateProviderModel(
  {
    modelRef,
    expectedRevision,
    name,
    description,
    usage,
    enabled,
    isDefault,
  },
  { signal } = {},
) {
  return writeProvider('/models', {
    method: 'PATCH',
    body: {
      modelRef,
      expectedRevision,
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(usage !== undefined ? { usage } : {}),
      ...(enabled !== undefined ? { enabled } : {}),
      ...(isDefault !== undefined ? { isDefault } : {}),
    },
    signal,
  });
}

async function readModelItems(url, signal) {
  const data = await requestJson(url, { signal });
  if (!Array.isArray(data?.items)) throw new Error('模型目录响应异常，请重试');
  return data.items;
}

// 同一会话的轮次和详情共用目录。只读当前名称，不用默认模型或执行端的原始 ID 补位。
const ttsModelsUrl = `${AUDIO_MODELS_URL}?operation=tts`;
export function apiGetCreationModelNames(mediaType) {
  const audio = mediaType === 'audio';
  const generation = getAuthSessionGeneration();
  const key = K.models(`names:${generation}:${audio ? 'tts' : 'providers'}`);
  return cached(key, async () => {
    assertAuthSessionGeneration(generation);
    const items = await readModelItems(audio ? ttsModelsUrl : '/api/v1/providers/models');
    const names = new Map();
    for (const { modelRef, name } of items) {
      if (typeof modelRef !== 'string' || !modelRef) throw new Error('模型引用无效');
      if (typeof name === 'string' && name.trim() && name !== modelRef) names.set(modelRef, name);
    }
    return names;
  }, { ttl: TTL.LIST, swr: false });
}

async function listAudioGenerationModels({ signal } = {}) {
  const items = await readModelItems(ttsModelsUrl, signal);
  return items.map(item => ({
    ...item,
    id: item.modelRef,
    modelRef: item.modelRef,
    model_id: item.modelRef,
    provider_model_id: item.modelId ?? null,
    provider_id: 'onelink',
    category: 'voice',
    usage: 'voice',
    name: item.name ?? item.modelId ?? item.modelRef,
    description: '',
    is_enabled: true,
    is_default: false,
    runnable: true,
    unavailable_reason: null,
    capabilities: {
      ...(item.parameters || {}),
      supported_emotions: item.parameters?.emotions ?? [],
      supportsSegmentedSynthesis: item.parameters?.supportsSegmentedSynthesis === true,
      supported_speeds: item.parameters?.speed
        ? [item.parameters.speed.min, item.parameters.speed.default, item.parameters.speed.max].filter(value => value != null)
        : [],
      defaults: {
        speed: item.parameters?.speed?.default,
        volume: item.parameters?.volume?.default,
        pitch: item.parameters?.pitch?.default,
      },
    },
  }));
}

export async function apiListModels({
  category,
  fresh = false,
  availableOnly = false,
  signal,
} = {}) {
  const fetchModels = async () => {
    if (category === 'voice' && availableOnly) {
      return listAudioGenerationModels({ signal });
    }
    const directory = await apiGetProviderModels({ category, signal });
    if (!Array.isArray(directory?.items)) throw new Error('模型列表响应异常，请重试');
    const defaults = normalizeDefaultEntries(directory.defaults);
    const models = normalizeProviderModels(directory.items, { category, defaults });
    return availableOnly ? models.filter(model => model.runnable === true) : models;
  };

  if (fresh) return fetchModels();
  return cached(
    availableOnly ? K.modelsAvailable(category) : K.models(category),
    fetchModels,
    { medium: MEDIUM.STATIC, ttl: TTL.STATIC },
  );
}

export async function apiCreateModel() {
  throw Object.assign(
    new Error('平台模型目录由管理端维护，普通用户不能新增模型'),
    { code: 'MODEL_CATALOG_MANAGED' },
  );
}

export async function apiUpdateModel(modelRef, data) {
  const provider = await apiGetProvider();
  if (!provider) throw new Error('请先配置 OneLinkAI API Key');
  const usage = data.usage ?? data.category;
  return apiUpdateProviderModel({
    modelRef,
    expectedRevision: data.expectedRevision ?? provider.revision,
    usage,
    enabled: data.enabled ?? data.is_enabled,
    isDefault: data.isDefault ?? data.is_default,
    name: data.name,
    description: data.description,
  });
}

export async function apiDeleteModel() {
  throw Object.assign(
    new Error('平台模型不能由普通用户删除；请使用停用操作'),
    { code: 'MODEL_CATALOG_MANAGED' },
  );
}

export async function apiGetDefaultModels() {
  const directory = await apiGetProviderModels();
  return normalizeDefaultEntries(directory?.defaults);
}

export async function apiListProviders() {
  const provider = await apiGetProvider();
  if (!provider) return [];
  return [{
    ...provider,
    provider_type: 'onelink',
    name: 'OneLinkAI',
    is_enabled: provider.enabled,
    createdAt: provider.catalog?.succeededAt,
    api_key_masked: provider.masked,
  }];
}

export async function apiCreateProvider() {
  throw Object.assign(
    new Error('当前只支持在 OneLinkAI 卡片中保存 API Key'),
    { code: 'PROVIDER_CREATE_UNSUPPORTED' },
  );
}

export async function apiDeleteProvider() {
  throw Object.assign(
    new Error('当前不支持删除 OneLinkAI 配置'),
    { code: 'PROVIDER_DELETE_UNSUPPORTED' },
  );
}

export async function apiOneClickSetup({ apiKey, api_key } = {}) {
  const existing = await apiGetProvider();
  const provider = await apiSaveProviderCredential({
    apiKey: apiKey ?? api_key,
    expectedRevision: existing?.revision ?? 0,
  });
  const discovery = await apiTestConnection();
  return {
    provider,
    discovery,
    test_success: discovery?.status === 'connected',
    success: discovery?.status === 'connected',
  };
}

export async function apiOneClickCleanup() {
  throw Object.assign(
    new Error('OneLinkAI 配置不提供普通用户清理入口'),
    { code: 'PROVIDER_DELETE_UNSUPPORTED' },
  );
}

export async function apiGetCardVisibility() {
  return cached(
    K.cardVisibility(),
    async () => {
      try {
        const data = await requestJson('/api/api-config/card-visibility');
        return Array.isArray(data) ? data : (data?.items ?? []);
      } catch {
        return [];
      }
    },
    { medium: MEDIUM.STATIC, ttl: TTL.STATIC },
  );
}

export async function apiGetBanner() {
  const data = await requestJson('/api/v1/site-display', { sessionScoped: false, anonymous: true });
  return { image_url: data.banner.imageUrl, is_enabled: data.banner.isEnabled };
}

export async function apiGetApiConfig() {
  const [provider, models] = await Promise.all([
    apiGetProvider(),
    apiListModels(),
  ]);
  return { provider, providers: provider ? [provider] : [], models };
}

export {
  getUsageDefaultEntry,
  normalizeDefaultEntries,
  resolveEffectiveDefaultModel,
};
