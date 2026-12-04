import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isManualBlankPromptProtected } from '../src/utils/storyboardManualBlank.js';

test('手动空白分镜标识写入 gen_params 并可在刷新后恢复', async () => {
  const source = await readFile(new URL('../src/utils/storyboardDataAdapter.js', import.meta.url), 'utf8');
  assert.match(source, /isManualBlank: Boolean\(be\.is_manual_blank \?\? be\.isManualBlank \?\? genParams\.manual_blank \?\? genParams\.manualBlank\)/);
  assert.match(source, /shot\.isManualBlank \? \{ manual_blank: true \} : \{\}/);
});

test('两个新增空白分镜入口在创建请求前就携带持久标识', async () => {
  const source = await readFile(new URL('../src/pages/StoryboardPage.jsx', import.meta.url), 'utf8');
  assert.equal((source.match(/makeStoryboardShot\([^\n]+isManualBlank: true/g) || []).length, 2);
});

test('空白保护仅由用户亲自编辑对应提示词后解除', () => {
  assert.equal(isManualBlankPromptProtected(true, {}), true);
  assert.equal(isManualBlankPromptProtected(true, { prompt: '系统默认提示词' }), true);
  assert.equal(isManualBlankPromptProtected(true, { prompt_user_edited: true }), false);
  assert.equal(isManualBlankPromptProtected(true, { frame_prompt_user_edited: true }, 'frame_prompt'), false);
  assert.equal(isManualBlankPromptProtected(true, { prompt_user_edited: true }, 'frame_prompt'), true);
  assert.equal(isManualBlankPromptProtected(false, {}), false);
});
