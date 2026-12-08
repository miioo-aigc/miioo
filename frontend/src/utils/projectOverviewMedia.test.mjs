import test from 'node:test';
import assert from 'node:assert/strict';
import { projectOverviewMedia } from './projectOverviewMedia.js';

test('未定稿镜头不能使用候选预览或候选授权身份', () => {
  assert.equal(projectOverviewMedia({ id: 'shot', url: '/candidate', media_type: 'image', finalized_media: null }, 'storyboards'), null);
});
test('只取实际定稿的媒体和授权身份，不混入镜头身份', () => {
  const value = projectOverviewMedia({ id: 'shot', resource_type: 'business_reference', resource_id: 'wrong', finalized_media: { media: { preview_url: '/adopted', content_type: 'video/mp4' }, resource: { resource_type: 'business_reference', resource_id: 'ref' } } }, 'storyboards');
  assert.equal(value.type, 'video');
  assert.equal(value.url, '/adopted');
  assert.deepEqual(value.resource, { resource_type: 'business_reference', resource_id: 'ref' });
});
test('只有 media_id 或普通 id 时允许查看，但禁止伪造下载保存引用', () => {
  const value = projectOverviewMedia({ id: 'audio', media_id: 'blob', url: '/audio' }, 'audio');
  assert.equal(value.type, 'audio');
  assert.equal(value.resource, null);
});
test('既有成片被标记只查看下载，未知媒体不按扩展名猜类型', () => {
  assert.equal(projectOverviewMedia({ url: '/old-export' }, 'exports').historicalExport, true);
  assert.equal(projectOverviewMedia({ finalized_media: { url: '/guess.png' } }, 'storyboards'), null);
});
