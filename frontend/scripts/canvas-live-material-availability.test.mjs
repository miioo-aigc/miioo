import test from 'node:test';
import assert from 'node:assert/strict';
import { getCanvasGenerationErrorMessage, getCanvasLiveMaterialGenerationBlock, normalizeCanvasLiveMaterialAvailability } from '../src/components/canvas/CanvasLiveMaterialAvailability.js';

test('新协议拆分引用、媒体和生成权限', () => {
  const state = normalizeCanvasLiveMaterialAvailability({
    reference_availability: 'ready', media_availability: 'unavailable',
    generation_availability: 'provider_forbidden',
  });
  assert.equal(state.canReference, true);
  assert.equal(state.canPreview, false);
  assert.equal(state.canGenerate, false);
  assert.match(state.generationReason, /API Key/);
});

test('旧协议不可用和解析失败均保留引用并保守禁用生成', () => {
  for (const state of [
    normalizeCanvasLiveMaterialAvailability({ availability: 'forbidden' }),
    normalizeCanvasLiveMaterialAvailability(null, { resolveError: true }),
  ]) {
    assert.equal(state.canReference, true);
    assert.equal(state.canPreview, false);
    assert.equal(state.canGenerate, false);
  }
});

test('生成前检查及四类业务码返回可执行中文提示', () => {
  assert.match(getCanvasLiveMaterialGenerationBlock({ liveMaterialAssetId: 'id', canGenerate: false }), /刷新素材状态/);
  for (const code of ['LIVE_MATERIAL_PROVIDER_ACCESS_DENIED', 'LIVE_MATERIAL_REAUTH_REQUIRED', 'LIVE_MATERIAL_DELETED', 'PROVIDER_CREDENTIAL_INVALID']) {
    assert.match(getCanvasGenerationErrorMessage({ code }), /[\u3400-\u9fff]/u);
  }
});
