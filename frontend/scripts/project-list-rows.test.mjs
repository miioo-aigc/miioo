import test from 'node:test';
import assert from 'node:assert/strict';
import { projectListRows } from '../src/utils/ProjectListRows.js';

test('画布与故事板按编辑时间倒序，显示北京时间，搜索不改变顺序', () => {
  const projects = [
    { name: '项目一', created_at: '2026-12-24', updated_at: '2026-12-30', last_edited_at: '2026-12-25' },
    { name: '项目二', createdAt: '2026-01-01', lastEditedAt: '2026-12-26T04:39:08Z' },
    { name: '其他', updatedAt: '2026-12-27' },
  ];
  assert.deepEqual(projectListRows(projects).map(row => row.project.name), ['其他', '项目二', '项目一']);
  const rows = projectListRows(projects, '项目');
  assert.equal(rows[0].timeLabel, '2026-12-26 12:39');
  assert.equal(rows[1].project, projects[0]);
});

test('无效编辑时间回退到更新或创建时间，未知时间排最后，保留官方标签', () => {
  const rows = projectListRows([{ name: '未知' }, { name: '旧', created_at: '2025-01-01T00:00:00Z' },
    { name: '新', last_edited_at: 'bad', updated_at: '2026-01-01T00:00:00Z' }]);
  assert.deepEqual(rows.map(row => row.timeLabel), ['2026-01-01 08:00', '2025-01-01 08:00', '未知']);
  assert.equal(projectListRows([{ name: '示例', official: true }])[0].timeLabel, '官方示例');
});

test('两类列表优先显示最近活动时间，按毫秒排序，兼容旧数据', () => {
  const projects = [
    { name: '画布', lastActivityAt: '2026-12-24T16:01:02.001Z', updatedAt: '2026-01-01' },
    { name: '故事板', lastActivityAt: '2026-12-24T16:01:02.900Z', lastEditedAt: '2025-01-01' },
    { name: '旧数据', lastActivityAt: 'bad', updated_at: '2026-12-23' },
  ];
  const rows = projectListRows(projects);
  assert.deepEqual(rows.map(row => row.project.name), ['故事板', '画布', '旧数据']);
  assert.deepEqual(rows.map(row => row.timeLabel), ['2026-12-25 00:01', '2026-12-25 00:01', '2026-12-23 00:00']);
});
