import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const textFieldSource = await readFile(new URL('../src/components/ui/TextField.jsx', import.meta.url), 'utf8');
const subjectFieldsSource = await readFile(new URL('../src/components/subject/SubjectTextFields.jsx', import.meta.url), 'utf8');

test('主体提示词继续使用输入框内部字数计数器', () => {
  assert.match(subjectFieldsSource, /label="提示词"[\s\S]*?multiline[\s\S]*?maxLength=\{3000\}/);
  assert.doesNotMatch(subjectFieldsSource, /label="提示词"[\s\S]*?hideCounter/);
});

test('多行字数计数器使用右下角紧凑角标和局部遮罩', () => {
  assert.match(textFieldSource, /right-\[8px\] bottom-\[6px\]/);
  assert.match(textFieldSource, /rounded-\[4px\][\s\S]*?text-\[11px\]/);
  assert.match(textFieldSource, /background: 'rgba\(32, 32, 32, 0\.92\)'/);
  assert.match(textFieldSource, /boxShadow: '0 0 8px 4px rgba\(32, 32, 32, 0\.72\)'/);
});

test('多行文本保留小范围底部安全区，不增加独立底栏', () => {
  assert.match(textFieldSource, /multiline && showCounter \? 'pb-\[24px\]'/);
  assert.doesNotMatch(textFieldSource, /counter-footer|counterFooter/);
});
