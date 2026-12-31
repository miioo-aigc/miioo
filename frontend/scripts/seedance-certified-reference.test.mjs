import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSeedanceCertifiedAsset as normalize, validCreationAssetId } from '../src/components/creation/CreationAssetSelection.js';
import { resolvePublicErrorMessage } from '../src/utils/ProviderModelMessages.js';
import { storyboardFields } from '../src/api/StoryboardV1Adapter.js';
import { applyCandidateHistory } from '../src/utils/StoryboardGenerationDetail.js';

const id = 'bdf105bc-17a6-4b85-8536-0101a38b4ae9';
test('虚拟认证图使用本地编号，过滤线路地址与历史复合编号', () => {
  const file = normalize({ id: 'history-1-0', liveMaterialAssetId: id, isAigcMaterial: true, sourceUrl: 'asset://old', fileUrl: '/image' });
  assert.equal(file.materialId, id);
  assert.equal(file.assetId, id);
  assert.equal(file.isLiveMaterial, true);
  assert.equal(file.previewUrl, '/image');
  assert.equal(validCreationAssetId('gen-1-0'), undefined);
  assert.equal(normalize({ id }), null);
});
test('认证视频无封面时预览留空，有封面时只使用图片', () => {
  const item = { id, groupType: 'AIGC', type: 'video/mp4', videoUrl: '/v.mp4', previewUrl: '/v.mp4', posterUrl: 'asset://old' };
  assert.equal(normalize(item).videoUrl, '/v.mp4');
  assert.equal(normalize(item).previewUrl, null);
  assert.equal(normalize({ ...item, first_frame_url: '/cover.jpg' }).posterUrl, '/cover.jpg');
});
test('分镜混合参考按编号类型去重，不提交单线路地址', () => {
  const video = { refImages: [{ assetId: id }, { materialId: id, assetRefUrl: 'asset://old' }, { assetId: 'face', isLiveMaterial: true }],
    refVideos: [{ materialId: 'movie', type: 'video/mp4' }] };
  assert.deepEqual(storyboardFields({ gen_params: { creation_form: { video } } }).creationForm.references, [
    { assetId: id, mediaType: 'image' }, { materialId: id, mediaType: 'image' },
    { materialId: 'face', mediaType: 'image' }, { materialId: 'movie', mediaType: 'video' },
  ]);
});
test('分镜历史不会用同编号普通资产代替认证素材', () => {
  const value = applyCandidateHistory({}, { sourceSnapshot: { parameters: { references: [{ materialId: id }] } } }, [
    { materialId: id, available: true, originalUrl: '/cert' }, { assetId: id, available: true, originalUrl: '/ordinary' },
  ]);
  assert.equal(value.metadata.asset_bindings[0].url, '/cert');
});
test('优先后端中文，裸错误码回退中文提示', () => {
  const code = 'MATERIAL_GROUP_NOT_READY';
  assert.equal(resolvePublicErrorMessage({ code, message: '请切回原线路' }), '请切回原线路');
  assert.match(resolvePublicErrorMessage({ code, message: code }), /尚未就绪/);
});
