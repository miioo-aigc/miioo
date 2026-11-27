import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('项目列表重命名复用文本输入组件并限制为50字', () => {
  const page = read('../src/pages/ProjectList.jsx');
  const textField = read('../src/components/ui/TextField.jsx');

  assert.match(page, /const PROJECT_NAME_MAX_LENGTH = 50;/);
  assert.match(page, /<TextField[\s\S]*?maxLength=\{PROJECT_NAME_MAX_LENGTH\}[\s\S]*?inputRef=\{inputRef\}/);
  assert.doesNotMatch(page, /maxLength=\{200\}/);
  assert.match(textField, /\{value\.length\}\/\{maxLength\}/);
});
