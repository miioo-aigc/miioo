import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeSubjectImageEdits } from '../src/components/subject/SubjectImageEditMerge.js';

test('同资产缩略图与原图只展示一张，保留云端候选身份', () => {
  const candidate = { id: 'candidate', assetId: 'edited', sourceAssetId: 'edited', rawUrl: '/cloud.png' };
  const local = { id: 'pending-edit:task', creationAssetId: 'edited', remoteUrl: '/edit.png', localEdit: true };
  assert.deepEqual(mergeSubjectImageEdits([candidate], [local]), [candidate]);
});
test('云端尚未回填时展示本地结果，回填后自然合并', () => {
  const local = { id: 'local', creationAssetId: 'edited' };
  assert.deepEqual(mergeSubjectImageEdits([], [local]), [local]);
  const candidate = { id: 'candidate', assetId: 'edited' };
  assert.deepEqual(mergeSubjectImageEdits([candidate], [local]), [candidate]);
});
test('不同编辑结果共用源图也必须分别保留，不把输入血缘作为结果身份', () => {
  const original = { id: 'original', assetId: 'source' };
  const edits = ['one', 'two'].map(creationAssetId => ({ creationAssetId, source_asset_id: 'source' }));
  assert.deepEqual(mergeSubjectImageEdits([original], edits), [original, ...edits]);
});
test('历史记录无编号时按完全相同的媒体地址合并，处理中占位保留', () => {
  const candidate = { originalUrl: '/same.png' };
  const pending = { id: 'pending', uploading: true };
  assert.deepEqual(mergeSubjectImageEdits([candidate], [{ remoteUrl: '/same.png' }, pending]), [candidate, pending]);
});
test('本地重复回执合并且不修改输入', () => {
  const edits = [{ creationAssetId: 'same' }, { backendId: 'same' }];
  assert.deepEqual(mergeSubjectImageEdits([], edits), [edits[0]]);
  assert.equal(edits.length, 2);
});
test('刷新恢复时主体复制资产编号不同，按复制来源与编辑结果编号合并', () => {
  const local = JSON.parse(JSON.stringify({ id: 'local-record', creationAssetId: 'edit-result',
    backendId: 'edit-result', source_asset_id: 'original-input', remoteUrl: '/original-edit.png' }));
  const candidate = { id: 'candidate-record', assetId: 'subject-copy',
    sourceAssetId: 'edit-result', rawUrl: '/thumbnail.webp' };
  assert.deepEqual(mergeSubjectImageEdits([], [local]), [local]);
  assert.deepEqual(mergeSubjectImageEdits([candidate], [local]), [candidate]);
  assert.deepEqual(mergeSubjectImageEdits([candidate], [local]), [candidate]);
});
test('不同裁剪结果不能因为共享原图而被隐藏', () => {
  const candidate = { assetId: 'copy-one', sourceAssetId: 'edit-one' };
  const first = { creationAssetId: 'edit-one', source_asset_id: 'input' };
  const second = { creationAssetId: 'edit-two', source_asset_id: 'input' };
  assert.deepEqual(mergeSubjectImageEdits([candidate], [first, second]), [candidate, second]);
});

test('真实候选映射缺少资产编号和来源编号，仍按保留的原图地址匹配旧缓存', () => {
  const source = readFileSync(new URL('../src/components/subject/SubjectImageMappers.js', import.meta.url), 'utf8');
  const body = source.replace(/^import .*;$/gm, '').replace(/export /g, '');
  const map = new Function('normalizeImageUrl', body + '; return mapCandidateImages;')(url => url || null);
  const candidates = map([{ id: 'candidate-record', image_url: '/crop.png',
    thumbnail_url: '/thumb.webp', preview_url: '/preview.webp', source: 'asset-library' }]);
  const restored = JSON.parse(JSON.stringify([{ id: 'pending-edit:task',
    creationAssetId: 'edit-result', originalUrl: '/crop.png', remoteUrl: '/crop.png', localEdit: true }]));
  assert.equal(candidates[0].url, '/thumb.webp');
  assert.equal(candidates[0].originalUrl, '/crop.png');
  assert.deepEqual(mergeSubjectImageEdits(candidates, restored), candidates);
});

test('绑定回执的候选编号持久化后可匹配变动的受控媒体地址', () => {
  const candidate = { id: 'candidate-record', assetId: 'copied-asset', originalUrl: '/new-token' };
  const restored = JSON.parse(JSON.stringify({ id: 'local', creationAssetId: 'generated-asset',
    subjectImageId: 'candidate-record', subjectAssetId: 'copied-asset', originalUrl: '/old-token' }));
  assert.deepEqual(mergeSubjectImageEdits([candidate], [restored]), [candidate]);
});

test('主体详情切换候选时保留各自的生成快照，旧图不继承相邻图片参数', () => {
  const source = readFileSync(new URL('../src/components/subject/SubjectImageMappers.js', import.meta.url), 'utf8');
  const body = source.replace(/^import .*;$/gm, '').replace(/export /g, '');
  const map = new Function('normalizeImageUrl', body + '; return mapCandidateImages;')(url => url || null);
  const first = { modelName: '模型甲', references: [{ assetId: 'a' }, { assetId: 'b' }] };
  const last = { modelName: '模型乙', references: [] };
  const images = map([{ id: 'a', generation: first }, { id: 'old' }, { id: 'b', generation: last }]);
  assert.deepEqual(images.map(item => item.generation), [first, undefined, last]);
});
