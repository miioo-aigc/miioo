import test from 'node:test';
import assert from 'node:assert/strict';
import { canvasCoverChange } from '../src/components/canvas/CanvasCover.js';

const image = { sourceId: 'a', mediaType: 'image', assetId: 'image', completedAt: '2026-12-18T01:00:00Z' };
const video = { sourceId: 'b', mediaType: 'video', assetId: 'movie', firstFrameAssetId: 'frame', completedAt: '2026-12-18T01:01:00Z' };
const project = { coverVersion: 3, coverCandidates: [video, image] };
test('跨画布按完成时间选择首帧，不使用视频原件', () => {
  assert.deepEqual(canvasCoverChange(project), { expectedCoverVersion: 3, coverAssetId: 'frame', coverSourceId: 'b', coverSourceCompletedAt: video.completedAt });
  assert.equal(canvasCoverChange({ ...project, coverCandidates: [{ ...image, completedAt: '2026-12-18T01:02:00Z' }, video] }).coverAssetId, 'image');
});
test('旧接口、空白项目、未就绪首帧和重复结果不写', () => {
  for (const snapshot of [{}, { coverVersion: 1, coverCandidates: [] }, { ...project, coverCandidates: [image, { ...video, firstFrameAssetId: null }] },
    { ...project, coverAssetId: 'frame', coverSourceId: 'b' }]) assert.equal(canvasCoverChange(snapshot), null);
});
test('删除来源后回退，完整空集合才清空', () => {
  const previous = { ...project, coverAssetId: 'frame', coverSourceId: 'b' };
  assert.equal(canvasCoverChange({ ...previous, coverCandidates: [image] }).coverAssetId, 'image');
  assert.equal(canvasCoverChange({ ...previous, coverCandidates: [] }).coverAssetId, null);
  assert.equal(canvasCoverChange({ ...previous, coverCandidates: null }), null);
});
