import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('分镜图片和视频均在按钮与提交入口校验当前提示词', async () => {
  const image = await readFile(new URL('../src/components/storyboard/GenerateImagePanel.jsx', import.meta.url), 'utf8');
  const video = await readFile(new URL('../src/components/storyboard/GenerateVideoPanel.jsx', import.meta.url), 'utf8');
  assert.match(image, /if \(!prompt\.trim\(\)\)/);
  assert.match(image, /disabledReason=\{!prompt\.trim/);
  assert.match(video, /if \(!activePrompt\.trim\(\)\)/);
  assert.match(video, /disabledReason=\{!\(referenceMode === VIDEO_REFERENCE_MODES\.FRAME/);
});

test('主体生成按钮为空提示词时禁用并显示原因', async () => {
  const page = await readFile(new URL('../src/pages/SubjectPage.jsx', import.meta.url), 'utf8');
  const action = await readFile(new URL('../src/components/subject/SubjectGenerationAction.jsx', import.meta.url), 'utf8');
  assert.match(page, /disabled=\{[^\n]+!promptText\.trim\(\)/);
  assert.match(page, /disabledReason=\{!promptText\.trim/);
  assert.match(action, /Tooltip label=\{disabledReason\}/);
});
