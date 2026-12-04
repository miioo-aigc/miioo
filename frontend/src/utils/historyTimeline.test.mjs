import assert from 'node:assert/strict';
import test from 'node:test';

import { groupHistoryItemsByCompletedDate } from './historyTimeline.js';

test('按上海自然日分组并按完成时间倒序', () => {
  const groups = groupHistoryItemsByCompletedDate([
    { id: 'old', completed_at: '2026-12-01T08:00:00+08:00' },
    { id: 'new', completed_at: '2026-12-03T09:00:00+08:00' },
    { id: 'same-day', completed_at: '2026-12-03T18:00:00+08:00' },
    { id: 'utc-boundary', completed_at: '2026-12-02T15:30:00Z' },
  ]);

  assert.deepEqual(groups.map(({ date }) => date), ['2026-12-03', '2026-12-02', '2026-12-01']);
  assert.deepEqual(groups[0].items.map(({ id }) => id), ['same-day', 'new']);
  assert.deepEqual(groups[1].items.map(({ id }) => id), ['utc-boundary']);
});

test('无时区完成时间按东八区解析，分页追加后同一天只有一个分组', () => {
  const groups = groupHistoryItemsByCompletedDate([
    { id: 'first', completed_at: '2026-12-03 08:00:00' },
    { id: 'appended', completed_at: '2026-12-03 16:00:00' },
  ]);

  assert.equal(groups.length, 1);
  assert.equal(groups[0].date, '2026-12-03');
  assert.deepEqual(groups[0].items.map(({ id }) => id), ['appended', 'first']);
});
