import test from 'node:test';
import assert from 'node:assert/strict';
import { projectOverviewShots } from './projectOverviewShots.js';

test('同镜头图片候选不产生额外位置，只有已定稿视频被展示', () => {
  const rows = projectOverviewShots([{ id: 'candidate-image', storyboard_id: 'shot1', episode_id: 'e1', media_type: 'image' }, { id: 'candidate-video', storyboard_id: 'shot1', episode_id: 'e1', media_type: 'video', is_finalized: true }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].finalized_media.media_type, 'video');
});
test('未定稿保留空位，不误用普通媒体字段或另一分集的定稿', () => {
  const rows = projectOverviewShots([{ id: 'shot1', episode_id: 'e1', media: { url: '/candidate.jpg' }, finalized_media: null }, { id: 'shot1', episode_id: 'e2', finalized_media: { media_type: 'image' } }]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].finalized_media, null);
  assert.equal(rows[1].finalized_media.media_type, 'image');
});
