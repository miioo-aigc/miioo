import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeStoryboardStats } from '../src/utils/storyboardStats.js';

test('统计整集分镜数量和总时长，独立于首屏渲染数量', () => {
  const items = Array.from({ length: 20 }, (_, index) => ({ duration: index % 2 === 0 ? 3 : '4s' }));
  assert.deepEqual(summarizeStoryboardStats(items), { count: 20, totalDuration: 70 });
});

test('无效时长不污染合计，但对应分镜仍计数', () => {
  assert.deepEqual(summarizeStoryboardStats([
    { duration: null },
    { duration: 'invalid' },
    { params: { duration: '2.5s' } },
  ]), { count: 3, totalDuration: 2.5 });
});
