import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCanvasLiveMaterialPayload, resolveVideoReferenceUrl } from '../src/utils/CertifiedVideoReferences.js';
import { formatCreationTaskFailure } from '../src/utils/CreationTaskFailureMessage.js';
import { resolveCanvasDocumentAssets } from '../src/components/canvas/CanvasAssetResolver.js';

const id = '10000000-0000-4000-8000-000000000001';
test('认证身份去重、类型保护及地址优先级', () => {
  const asset = { liveMaterialAssetId: id, groupId: 'g', groupType: 'AIGC', assetRefUrl: 'asset://upstream', originalUrl: '/original', url: '/preview' };
  assert.deepEqual(buildCanvasLiveMaterialPayload([asset, asset]), { asset_ids: [id], group_id: 'g', group_type: 'AIGC' });
  assert.equal(resolveVideoReferenceUrl(asset), 'asset://upstream');
  assert.equal(resolveVideoReferenceUrl({ ...asset, assetRefUrl: null }), '/original');
  assert.equal(resolveVideoReferenceUrl({ url: 'blob:temporary' }), undefined);
  assert.throws(() => buildCanvasLiveMaterialPayload([asset, { ...asset, groupType: 'LivenessFace' }]), /不同认证类型/);
});
test('刷新恢复认证身份，不把认证地址作为预览地址', async () => {
  const [node] = await resolveCanvasDocumentAssets('canvas', [{ id: 'image', type: 'image', data: { asset: { liveMaterialAssetId: id } } }], async () => ({
    live_material_items: [{ live_material_asset_id: id, media_type: 'image', group_id: 'g', group_type: 'AIGC',
      reference_availability: 'ready', media_availability: 'unavailable', generation_availability: 'ready', asset_ref_url: 'asset://upstream' }],
  }));
  assert.equal(node.data.asset.url, undefined);
  assert.equal(node.data.asset.assetRefUrl, 'asset://upstream');
  assert.equal(node.data.asset.groupType, 'AIGC');
  assert.equal(node.data.asset.canGenerate, true);
});
test('中文原因保留，并展示模型、原因码和上游，长文截断', () => {
  const message = formatCreationTaskFailure('错误原因：首帧命中隐私风控。\n模型：model\n原因码：CONTENT_SAFETY_BLOCKED\n上游原始信息：sensitive policy', '通用失败');
  for (const part of ['首帧命中隐私风控。', '模型：model', '原因码：CONTENT_SAFETY_BLOCKED', '上游：sensitive policy']) assert.ok(message.includes(part));
  assert.ok(formatCreationTaskFailure('content policy violation').includes('上游：content policy violation'));
  assert.ok(formatCreationTaskFailure('错误原因：具体原因\n上游原始信息：' + 'a'.repeat(900)).endsWith('…'));
});
