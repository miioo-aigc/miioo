import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const adapter = readFileSync(new URL('../src/utils/storyboardDataAdapter.js', import.meta.url), 'utf8');
const start = adapter.indexOf('export function resolvePersistedVideoPrompt');
const end = adapter.indexOf('/** 后端分镜响应', start);
const resolve = new Function(adapter.slice(start, end).replace('export ', '') + '; return resolvePersistedVideoPrompt;')();
test('服务端最新提示词覆盖旧表单，重复恢复稳定', () => {
  const be = { video_prompt: '镜头推进；台词与旁白：你好' };
  const prompt = resolve(be, { prompt: '旧内容' });
  assert.equal(prompt, be.video_prompt);
  assert.equal(resolve(be, { prompt }), prompt);
});
test('空文本不回填，缺字段兼容旧表单', () => {
  assert.equal(resolve({ video_prompt: '' }, { prompt: '旧内容' }), '');
  assert.equal(resolve({}, { prompt: '草稿' }), '草稿');
  assert.equal(resolve({ video_prompt_generation: '配置' }), '配置');
});
test('首尾帧生成不污染全能参考，兼容旧模式字段', () => {
  const be = { video_prompt: '首尾帧', video_frame_prompt: '首尾帧' };
  assert.equal(resolve(be, { referenceMode: 'frame', prompt: '@主体 全能参考' }), '@主体 全能参考');
  assert.equal(resolve(be, { tab: 'frame', prompt: '全能参考' }), '全能参考');
  assert.equal(resolve(be, { referenceMode: 'full', prompt: '旧值' }), '首尾帧');
});
test('恢复规则接入数据转换，未保存编辑保护保留', () => {
  assert.ok(adapter.includes('prompt: resolvePersistedVideoPrompt(be, persistedCreationForm.video)'));
  const page = readFileSync(new URL('../src/pages/StoryboardPage.jsx', import.meta.url), 'utf8');
  assert.ok(page.includes('dirtyIds.has(String(shotId)) && local[shotId]'));
});
test('完整项目列表过滤画布，保留普通与历史项目并隔离迟到响应', async () => {
  const source = readFileSync(new URL('../src/api/project.js', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('export async function apiGetWorkflowProjects'), source.indexOf('export async function apiGetProject(')).replace('export ', '');
  let calls = 0;
  const load = new Function('apiGetProjects', body + '; return apiGetWorkflowProjects;')(async () => {
    calls++;
    return [...Array.from({ length: 200 }, (_, i) => ({ id: i, project_type: 'canvas' })), { id: 'legacy' }, { id: 'normal', project_type: 'video' }];
  });
  assert.deepEqual((await load()).map(p => p.id).sort(), ['legacy', 'normal']);
  assert.equal(calls, 1);
  let current = true;
  const pending = load({ isCurrent: () => current });
  current = false;
  assert.deepEqual(await pending, []);
});
test('资产弹窗使用项目过滤及会话检查', () => {
  const source = readFileSync(new URL('../src/components/AssetPickerModal.jsx', import.meta.url), 'utf8');
  assert.ok(source.includes('await apiGetWorkflowProjects({ isCurrent })'));
});
