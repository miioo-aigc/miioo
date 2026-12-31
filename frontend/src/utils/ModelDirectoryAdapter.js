import { adaptVideoDirectoryCapabilities } from './VideoDirectoryCapabilities.js';
const PREFERENCE_USAGES = new Set(['chat', 'image', 'video', 'voice', 'music']);

export function normalizeDefaultEntries(defaults) {
  if (Array.isArray(defaults)) {
    return defaults.filter(entry => entry && typeof entry === 'object');
  }
  if (!defaults || typeof defaults !== 'object') return [];
  return ['chat', 'image', 'video', 'voice', 'music']
    .filter(usage => defaults[usage] && typeof defaults[usage] === 'object')
    .map(usage => ({ usage, ...defaults[usage] }));
}

export function getModelAvailability(model, category) {
  if (!model || typeof model !== 'object') return null;
  if (category === 'chat') return model;
  if (category === 'image') return model.image ?? null;
  if (category === 'video') return model.video ?? null;
  if (category === 'voice') return model.voice ?? null;
  if (category === 'music') return model.music ?? null;
  return null;
}

export function getUsageDefaultEntry(defaults, usage) {
  return normalizeDefaultEntries(defaults).find(entry => entry.usage === usage) ?? null;
}

export function hasChatContextWindow(model) {
  const contextWindow = model?.adaptation?.metadata?.contextWindow;
  return Number.isSafeInteger(contextWindow) && contextWindow > 0;
}

export function resolveEffectiveDefaultModel(items, defaults, usage) {
  const defaultEntry = getUsageDefaultEntry(defaults, usage);
  const model = defaultEntry?.effective === true && typeof defaultEntry.modelRef === 'string'
    ? (items || []).find(item => item.modelRef === defaultEntry.modelRef
      && getModelAvailability(item, usage)?.runnable === true) ?? null
    : null;
  return { model, defaultEntry };
}

function buildLegacyCapabilities(model, category, availability) {
  const metadata = availability?.adaptation?.metadata ?? model?.adaptation?.metadata ?? {};
  const imageParameters = category === 'image' ? model?.image?.parameters : null;
  const capabilities = { ...metadata };
  if (imageParameters && typeof imageParameters === 'object') {
    capabilities.supported_aspect_ratios = imageParameters.allowedAspectRatios ?? [];
    capabilities.supported_sizes = imageParameters.allowedSizes ?? [];
    capabilities.supported_resolutions = imageParameters.allowedSizes ?? [];
    capabilities.max_output_images = imageParameters.maxN;
    capabilities.max_reference_images = imageParameters.maxReferenceImages;
    capabilities.defaults = {
      ...(capabilities.defaults || {}),
      resolution: imageParameters.defaultSize ?? undefined,
    };
  }
  if (category === 'video') Object.assign(capabilities, adaptVideoDirectoryCapabilities(model?.video) || {});
  if (capabilities.reasoning && !capabilities.supported_reasoning_efforts) {
    capabilities.supported_reasoning_efforts = capabilities.reasoning.efforts ?? [];
  }
  return capabilities;
}

/**
 * 将 Mio v1 目录条目投影成 2.5 数据消费者仍可读取的模型形状。
 * modelRef 是稳定身份；model_id 暂时保留 raw ID，供尚未迁移的展示层兼容。
 */
export function normalizeProviderModel(model, { category, defaults = [] } = {}) {
  if (!model || typeof model !== 'object' || typeof model.modelRef !== 'string') return null;
  const usage = category ?? model.category ?? 'chat';
  const availability = getModelAvailability(model, usage);
  const preference = Array.isArray(model.preferences)
    ? model.preferences.find(item => item?.usage === usage)
    : null;
  const defaultEntry = getUsageDefaultEntry(defaults, usage);
  const isPersonalDefault = preference?.isDefault ?? (
    (usage === 'chat' && model.isDefault === true)
      || (defaultEntry?.source === 'user' && defaultEntry.modelRef === model.modelRef)
  );
  const isEffectiveDefault = Boolean(
    defaultEntry?.effective === true
      && defaultEntry.modelRef === model.modelRef
      && availability?.runnable !== false,
  );
  const enabled = Boolean(availability?.enabled ?? preference?.enabled);
  const unavailableReason = availability?.runnable === true ? null
    : availability?.unavailableReason ?? defaultEntry?.unavailableReason ?? null;

  return {
    ...model,
    id: model.modelRef,
    modelRef: model.modelRef,
    modelId: model.modelId ?? model.modelRef,
    model_id: model.modelId ?? model.modelRef,
    provider_model_id: model.modelId ?? null,
    provider_id: 'onelink',
    category: usage,
    name: model.name ?? model.modelId ?? model.modelRef,
    description: model.description ?? '',
    is_enabled: enabled,
    is_default: isEffectiveDefault,
    enabled,
    isDefault: isPersonalDefault,
    isPersonalDefault,
    isEffectiveDefault,
    defaultSource: isEffectiveDefault
      ? defaultEntry.source
      : (isPersonalDefault ? 'invalid' : null),
    is_personal_default: isPersonalDefault,
    is_effective_default: isEffectiveDefault,
    default_source: isEffectiveDefault
      ? defaultEntry.source
      : (isPersonalDefault ? 'invalid' : null),
    default_model_ref: defaultEntry?.modelRef ?? null,
    default_unavailable_reason: defaultEntry?.unavailableReason ?? null,
    platform_default_model_ref: defaultEntry?.platformModelRef ?? null,
    runnable: availability?.runnable === true,
    unavailableReason,
    unavailable_reason: unavailableReason,
    usage,
    can_set_preference: PREFERENCE_USAGES.has(usage),
    capabilities: buildLegacyCapabilities(model, usage, availability),
    availableReferenceModes: Array.isArray(model?.adaptation?.metadata?.referenceModes)
      ? model.adaptation.metadata.referenceModes
      : [],
    durationRange: model?.adaptation?.metadata?.durationRange ?? null,
  };
}

export function normalizeProviderModels(items, options = {}) {
  if (!Array.isArray(items)) return [];
  return items
    .map(item => normalizeProviderModel(item, options))
    .filter(Boolean);
}
