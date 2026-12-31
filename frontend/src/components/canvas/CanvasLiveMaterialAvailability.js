const REFERENCE = new Set(['ready', 'forbidden', 'missing']);
const MEDIA = new Set(['ready', 'unavailable', 'forbidden', 'missing']);
const GENERATION = new Set(['ready', 'provider_forbidden', 'reauth_required', 'deleted', 'unavailable']);

const valueIn = (value, allowed, fallback) => typeof value === 'string' && allowed.has(value) ? value : fallback;

export function normalizeCanvasLiveMaterialAvailability(item = {}, { resolveError = false } = {}) {
  const legacy = valueIn(item.availability, MEDIA, 'unavailable');
  const referenceAvailability = valueIn(item.reference_availability, REFERENCE,
    ['forbidden', 'missing'].includes(legacy) ? legacy : 'ready');
  const mediaAvailability = resolveError ? 'unavailable' : valueIn(item.media_availability, MEDIA, legacy);
  const generationAvailability = resolveError ? 'unavailable'
    : valueIn(item.generation_availability, GENERATION, legacy === 'ready' ? 'ready' : 'unavailable');
  const reasons = {
    provider_forbidden: '当前 API Key 无法使用该真人素材，请切回原 API Key 或更换素材',
    reauth_required: '真人素材需要重新认证后才能继续生成',
    deleted: '供应商侧真人素材已删除，请更换素材',
    unavailable: resolveError ? '真人素材状态读取失败，请检查网络或 API Key 后重试' : '当前真人素材暂不可用于生成',
  };
  return {
    referenceAvailability, mediaAvailability, generationAvailability,
    canReference: referenceAvailability === 'ready',
    canPreview: mediaAvailability === 'ready',
    canGenerate: generationAvailability === 'ready',
    generationReason: item.generation_unavailable_reason || reasons[generationAvailability] || '',
  };
}

export function getCanvasLiveMaterialGenerationBlock(asset) {
  if (!asset?.liveMaterialAssetId) return null;
  const status = normalizeCanvasLiveMaterialAvailability({
    availability: asset.availability,
    reference_availability: asset.referenceAvailability ?? asset.reference_availability,
    media_availability: asset.mediaAvailability ?? asset.media_availability,
    generation_availability: asset.generationAvailability ?? asset.generation_availability,
    generation_unavailable_reason: asset.generationReason ?? asset.generation_unavailable_reason,
  }, { resolveError: Boolean(asset.resolveError) });
  return status.canGenerate ? null : status;
}

export function assertCanvasLiveMaterialsGeneratable(sources = []) {
  const blocked = sources.map((source) => getCanvasLiveMaterialGenerationBlock(source?.asset)).filter(Boolean);
  if (!blocked.length) return;
  const reasons = [...new Set(blocked.map((item) => item.generationReason).filter(Boolean))];
  throw new Error(reasons[0] || `有 ${blocked.length} 个真人素材当前不可用于生成`);
}

const GENERATION_ERROR_MESSAGES = {
  LIVE_MATERIAL_PROVIDER_ACCESS_DENIED: '当前 API Key 无法使用该真人素材，请切回原 API Key 或更换素材',
  LIVE_MATERIAL_REAUTH_REQUIRED: '真人素材需要重新认证后才能继续生成',
  LIVE_MATERIAL_DELETED: '供应商侧真人素材已删除，请更换素材',
  PROVIDER_CREDENTIAL_INVALID: '当前 API Key 无效，请前往 API 配置检查',
};

import { modelFailureMessage } from '../../utils/ProviderModelMessages.js';

export function getCanvasGenerationErrorMessage(error, fallback = '请重试') {
  const code = error?.code ?? error?.detail?.code ?? error?.rawPayload?.code ?? error?.rawPayload?.detail?.code;
  return GENERATION_ERROR_MESSAGES[code] || modelFailureMessage(error?.message || error, fallback, code);
}

export function isLiveMaterialOnlySaveFailure(error) {
  const detail = error?.detail ?? error?.rawPayload?.detail;
  const code = error?.code ?? detail?.code;
  return code === 'ASSET_UNAVAILABLE'
    && Array.isArray(detail?.live_material_asset_ids) && detail.live_material_asset_ids.length > 0
    && (!Array.isArray(detail?.asset_ids) || detail.asset_ids.length === 0);
}
