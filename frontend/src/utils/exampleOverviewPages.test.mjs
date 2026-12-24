import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleOverviewPages } from './exampleOverviewPages.js';
import { projectOverviewMedia } from './projectOverviewMedia.js';

const episodes = [{ id: 'ep-1', title: '初见' }, { id: 'ep-2', episodeNumber: 3 }];
const media = [
  { id: 'old', type: 'video', url: '/old.mp4' },
  { id: 'new', type: 'video', url: '/new.mp4', posterUrl: '/cover.jpg' },
  { id: 'image', type: 'image', url: '/shot.jpg' },
];
const old = { episodeId: 'ep-1', mediaId: 'old', completedAt: '2026-12-23T09:00:00Z' };
const fresh = { ...old, mediaId: 'new', completedAt: '2026-12-23T10:00:00Z' };
function read(films, episode = 'ep-1') {
  const data = { episodes, films, shots: [{ id: 'shot', episodeId: 'ep-1', imageId: 'image' }] };
  return exampleOverviewPages({ revision: 7, data, media }, episode);
}

test('相同发布版本再次进入时使用新成片，详情播放器获得公开地址和海报', () => {
  assert.equal(read([old]).exports.items[0].url, '/old.mp4');
  const video = projectOverviewMedia(read([fresh]).exports.items[0], 'exports');
  assert.equal(video.url, '/new.mp4');
  assert.equal(video.type, 'video');
  assert.equal(video.poster_url, '/cover.jpg');
  assert.equal(video.resource, null);
});

test('按公开分集排序和去重，切换分镜不改变成片', () => {
  const films = [{ ...old, episodeId: 'ep-2' }, fresh, old];
  const rows = read(films).exports.items;
  assert.deepEqual(rows.map(row => [row.name, row.url]), [['第1集 初见', '/new.mp4'], ['第3集', '/old.mp4']]);
  assert.deepEqual(read(films, 'ep-2').exports.items, rows);
  assert.equal(read([old, fresh]).exports.items[0].url, '/new.mp4');
});

test('旧响应或错误引用不影响分镜，也不直接采用未关联的视频地址', () => {
  for (const films of [undefined, [], [null, { ...old, episodeId: 'unknown' }, { ...old, mediaId: 'image' },
    { ...old, completedAt: 'invalid' }, { ...old, mediaId: 'missing', url: '/ignored.mp4' }]]) {
    const pages = read(films);
    assert.deepEqual(pages.exports.items, []);
    assert.equal(pages.storyboards.items[0].finalized_media.url, '/shot.jpg');
  }
});
