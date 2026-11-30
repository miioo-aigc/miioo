import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/pages/StoryboardPage.jsx', import.meta.url), 'utf8');
const start = source.indexOf('  async function executeEpisodeGeneration(submit, episodeId) {');
const end = source.indexOf('    generatingEpisodeRef.current = { episodeId, isCurrent };', start);
const gate = source.slice(start, end);

test('整集分镜不再使用历史 pending 记录阻止新生成', () => {
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(gate, /getPendingTasks|pendingTasks\.some/);
});

test('整集分镜仍保留当前页面活跃批量任务防连点', () => {
  assert.match(gate, /generatingImages \|\| generatingVideos/);
  assert.match(gate, /正在批量生成图片或视频/);
});
