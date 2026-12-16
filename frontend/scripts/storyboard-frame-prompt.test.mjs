import test from 'node:test';
import assert from 'node:assert/strict';
import { bindFramePromptSubjects } from '../src/utils/StoryboardFramePrompt.js';
const subjects = [{ id:'abc', name:'角色' }];
test('恢复旧裸主体编号，保留已有标签、未知编号及普通名称', () => {
  assert.equal(bindFramePromptSubjects('[abc]与@[abc]和[unknown]、角色', subjects), '@[abc]与@[abc]和[unknown]、角色');
});
test('大小写兼容、空值与重复转换稳定，不产生双重标记', () => {
  assert.equal(bindFramePromptSubjects('[ABC]', subjects), '@[ABC]');
  const once = bindFramePromptSubjects('[abc]', subjects);
  assert.equal(bindFramePromptSubjects(once, subjects), once);
  assert.equal(bindFramePromptSubjects(null, subjects), '');
});
