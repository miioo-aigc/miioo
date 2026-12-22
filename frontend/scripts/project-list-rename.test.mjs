import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAME_MAX_LENGTH, normalizeName, validateName } from '../src/utils/nameRules.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('项目列表重命名复用文本输入组件并限制为50字', () => {
  const page = read('../src/pages/ProjectList.jsx');
  const field = read('../src/components/ui/NameField.jsx');

  assert.equal(NAME_MAX_LENGTH, 50);
  assert.match(page, /<NameField[\s\S]*?inputRef=\{inputRef\}/);
  assert.doesNotMatch(page, /maxLength=\{200\}/);
  assert.match(field, /<TextField[\s\S]*?suffix=\{counter\}/);
  assert.match(field, /\{Array.from\(value\).length\}\/\{maxLength\}/);
});

test('粘贴时先过滤符号再按实际字数限制，保留常用标点和扩展汉字', () => {
  const valid = '《测试》A-1_（二） 𠮷';
  assert.equal(normalizeName(`${valid}@#★😀\n`), valid);
  assert.equal(normalizeName('😀' + '𠮷'.repeat(51)), '𠮷'.repeat(50));
  assert.equal(validateName('𠮷'.repeat(50)), '');
  for (const invalid of ['', '   ', '项目@', '字'.repeat(51)]) assert.ok(validateName(invalid));
});
