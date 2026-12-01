const REFERENCE = new Set(['ready', 'forbidden', 'missing']);
const MEDIA = new Set(['ready', 'unavailable', 'forbidden', 'missing']);
const GENERATION = new Set(['ready', 'provider_forbidden', 'reauth_required', 'unavailable']);

const GENERATION_REASONS = {
  provider_forbidden: '当前 API Key 无法使用该真人素材，请切换 Key 或更换素材',
  reauth_required: '真人素材需要重新认证后才能生成',
  unavailable: '真人素材生成状态暂不可用，请刷新素材状态或检查 API Key',
};

/** 新旧真人素材解析协议统一适配；媒体和生成不可用不影响文档引用。 */
export function normalizeCanvasLiveMaterialAvailability(item, { resolveError = false } = {}) {
  const legacy = typeof item?.availability === 'string' ? item.availability : '';
  const referenceAvailability = REFERENCE.has(item?.reference_availability)
    ? item.reference_availability : 'ready';
  const mediaAvailability = MEDIA.has(item?.media_availability)
    ? item.media_availability : legacy === 'ready' ? 'ready'
      : MEDIA.has(legacy) ? legacy : 'unavailable';
  const generationAvailability = GENERATION.has(item?.generation_availability)
    ? item.generation_availability : legacy === 'ready' && !resolveError ? 'ready' : 'unavailable';
  return {
    referenceAvailability, mediaAvailability, generationAvailability,
    canReference: true,
    canPreview: mediaAvailability === 'ready',
    canGenerate: generationAvailability === 'ready',
    generationReason: item?.generation_unavailable_reason
      || GENERATION_REASONS[generationAvailability] || '',
    ...(resolveError ? { resolveError: true } : {}),
  };
}

export function getCanvasLiveMaterialGenerationBlock(asset) {
  if (!asset?.liveMaterialAssetId || asset.canGenerate !== false) return null;
  return asset.generationReason || GENERATION_REASONS[asset.generationAvailability]
    || GENERATION_REASONS.unavailable;
}

export function getCanvasGenerationErrorMessage(error) {
  const code = error?.code ?? error?.detail?.code;
  return ({
    LIVE_MATERIAL_PROVIDER_ACCESS_DENIED: '当前 API Key 无法使用该真人素材，请切换 Key 或更换素材',
    LIVE_MATERIAL_REAUTH_REQUIRED: '真人素材需要重新认证，请完成认证后重试',
    LIVE_MATERIAL_DELETED: '供应商侧真人素材已删除，请更换素材',
    PROVIDER_CREDENTIAL_INVALID: '当前 API Key 无效，请打开 API 配置更新后重试',
  })[code] || error?.message || '请重试';
}
