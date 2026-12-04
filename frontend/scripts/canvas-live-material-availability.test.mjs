import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertCanvasLiveMaterialsGeneratable,
  getCanvasGenerationErrorMessage,
  isLiveMaterialOnlySaveFailure,
  normalizeCanvasLiveMaterialAvailability,
} from '../src/components/canvas/CanvasLiveMaterialAvailability.js';

test('新协议分别表达引用、媒体和生成能力', () => {
  const state = normalizeCanvasLiveMaterialAvailability({
    availability: 'unavailable',
    reference_availability: 'ready',
    media_availability: 'unavailable',
    generation_availability: 'provider_forbidden',
  });
  assert.equal(state.canReference, true);
  assert.equal(state.canPreview, false);
  assert.equal(state.canGenerate, false);
  assert.match(state.generationReason, /API Key/);
});

test('旧协议不可预览时仍保留引用并保守禁止生成', () => {
  const state = normalizeCanvasLiveMaterialAvailability({ availability: 'unavailable' });
  assert.equal(state.canReference, true);
  assert.equal(state.canPreview, false);
  assert.equal(state.canGenerate, false);
});

test('真人素材生成前检查只阻止不可生成引用', () => {
  assert.doesNotThrow(() => assertCanvasLiveMaterialsGeneratable([{ asset: {
    liveMaterialAssetId: 'id', availability: 'ready', generationAvailability: 'ready',
  } }]));
  assert.throws(() => assertCanvasLiveMaterialsGeneratable([{ asset: {
    liveMaterialAssetId: 'id', availability: 'ready', generationAvailability: 'reauth_required',
  } }]), /重新认证/);
});

test('生成业务码转换为稳定中文提示', () => {
  assert.match(getCanvasGenerationErrorMessage({ code: 'LIVE_MATERIAL_PROVIDER_ACCESS_DENIED' }), /API Key/);
  assert.match(getCanvasGenerationErrorMessage({ detail: { code: 'LIVE_MATERIAL_REAUTH_REQUIRED' } }), /重新认证/);
  assert.match(getCanvasGenerationErrorMessage({ rawPayload: { code: 'LIVE_MATERIAL_DELETED' } }), /已删除/);
  assert.match(getCanvasGenerationErrorMessage({ rawPayload: { detail: { code: 'PROVIDER_CREDENTIAL_INVALID' } } }), /无效/);
});

test('保存错误只含真人素材时识别灰度期阻断', () => {
  assert.equal(isLiveMaterialOnlySaveFailure({ code: 'ASSET_UNAVAILABLE', detail: {
    asset_ids: [], live_material_asset_ids: ['id'],
  } }), true);
  assert.equal(isLiveMaterialOnlySaveFailure({ code: 'ASSET_UNAVAILABLE', detail: {
    asset_ids: ['asset'], live_material_asset_ids: ['id'],
  } }), false);
});
