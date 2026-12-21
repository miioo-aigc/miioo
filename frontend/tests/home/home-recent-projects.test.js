import test from 'node:test';
import { claimExample, exampleCards } from '../../src/components/home/HomeExamples.js';
test('示例优先展示已发布卡片，个人副本存在时去重', () => {
  const examples = exampleCards({ canvas: null, drama: { slot: 'drama', title: '短剧', revision: 1, coverUrl: '/cover' } }, 2, { getItem: () => '1' });
  assert.equal(examples[0].cover, '/cover');
  assert.deepEqual(selectHomeCards([project(1, '01')], examples).cards.map(p => p.id), [1, 'official-canvas']);
});
test('领取画布和轮询故事板任务', async () => {
  assert.equal(await claimExample('canvas', async () => ({ slot: 'canvas', status: 'ready', projectId: 'a' })), 'a');
  const paths = [];
  const id = await claimExample('drama', async path => {
    paths.push(path);
    return { slot: 'drama', status: 'pending', jobId: 'j', projectId: paths.length === 3 ? 'b' : null };
  }, async () => {});
  assert.equal(id, 'b');
  assert.deepEqual(paths, ['/drama/claim', '/claims/j', '/claims/j']);
});
import assert from 'node:assert/strict';
import { selectHomeCards, projectEditedTime } from '../../src/components/home/HomeRecentProjects.js';
const project = (id, day, type = 'canvas') => ({ id, name: '真实项目' + id, project_type: type, updated_at: '2026-12-' + day + 'T12:00:00+08:00', created_at: '2026-01-01T00:00:00Z' });
test('zero, one and two projects fill official slots in order', () => {
  assert.deepEqual(selectHomeCards([]).cards.map(p => p.id), ['official-canvas', 'official-storyboard']);
  assert.equal(selectHomeCards([]).compact, false);
  const one = selectHomeCards([project(1, '01')]);
  assert.equal(one.compact, true);
  assert.deepEqual(one.cards.map(p => p.id), [1, 'official-canvas', 'official-storyboard']);
  const two = selectHomeCards([project(1, '01'), project(2, '02', 'video')]);
  assert.equal(two.compact, true);
  assert.deepEqual(two.cards.map(p => p.id), [2, 1, 'official-canvas']);
});
test('edited examples rank as personal projects and never reappear as fillers', () => {
  const canvas = { ...project(1, '03'), sourceExampleId: 'official-canvas' };
  const storyboard = { ...project(2, '04', 'video'), source_example_id: 'official-storyboard' };
  const one = selectHomeCards([canvas]);
  assert.equal(one.compact, false);
  assert.deepEqual(one.cards.map(p => p.id), [1, 'official-storyboard']);
  assert.deepEqual(selectHomeCards([canvas, project(3, '05')]).cards.map(p => p.id), [3, 1, 'official-storyboard']);
  assert.deepEqual(selectHomeCards([canvas, storyboard]).cards.map(p => p.id), [2, 1]);
});
test('more than two merges creation entries and shows newest three across types', () => {
  const result = selectHomeCards([project(1, '01'), project(2, '04', 'video'), project(3, '03'), project(4, '02')]);
  assert.equal(result.compact, true);
  assert.deepEqual(result.cards.map(p => p.id), [2, 3, 4]);
  assert.equal(result.cards[0].kind, 'storyboard');
});
test('uses edit timestamps, deduplicates and excludes templates', () => {
  const result = selectHomeCards([project(1, '01'), project(1, '03'), { ...project(2, '04'), is_template: true }, project(3, '02')]);
  assert.deepEqual(result.cards.map(p => p.id), [1, 3, 'official-canvas']);
  assert.equal(projectEditedTime({ created_at: '2026-12-01' }), null);
  assert.equal(projectEditedTime({ updated_at: 'bad' }), null);
});
test('official targets are unconfigured until real documents are provided', () => {
  assert.ok(selectHomeCards([]).cards.every(p => p.projectId === null));
});

test("按项目最后编辑时间排序，缺少时使用项目更新时间", () => {
  const story = { ...project(2, "01", "video"), last_edited_at: "2026-12-05T04:00:00Z" };
  const result = selectHomeCards([project(1, "04"), story, project(3, "03")]);
  assert.deepEqual(result.cards.map(p => p.id), [2, 1, 3]);
  assert.equal(projectEditedTime(result.cards[0]), "2026-12-05 12:00:00");
});
test("没有有效编辑时间的项目排在有时间的项目之后", () => {
  const result = selectHomeCards([{ id: 1 }, project(2, "02")]);
  assert.deepEqual(result.cards.map(p => p.id), [2, 1, "official-canvas"]);
});
