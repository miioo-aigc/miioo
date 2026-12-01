import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/components/LoginAlternatives.jsx', import.meta.url), 'utf8');

test('OneLinkAI 登录按钮与微信按钮共用结构样式并显示图标和文字', () => {
  assert.ok(source.includes('<OnelinkIcon />'));
  assert.ok(source.includes('<span>OneLinkAI登录</span>'));
  assert.match(source, /viewBox="0 0 184 184"/);
  assert.ok(source.includes('opacity-60 transition-opacity group-hover/onelink:opacity-100 group-disabled/onelink:opacity-40'));
  assert.ok(source.includes("entryClass + ' group/onelink disabled:text-text-disabled'"));
});

test('OneLinkAI 登录入口不再使用 Tooltip', () => {
  assert.doesNotMatch(source, /import Tooltip/);
  assert.doesNotMatch(source, /<Tooltip/);
  assert.doesNotMatch(source, /使用OneLinkAI账号登录/);
});
