import test from 'node:test';
import assert from 'node:assert/strict';
import { readDeletedNames, rememberDeletedName, restoreDeletedText } from '../src/utils/DeletedSubjectText.js';

test('删除后重复引用还原为普通文字，未知主体、素材和历史记录不变', () => {
  const names = new Map([['abc', '会议室']]);
  const shots = [{ desc: '@[ABC]里，@[abc]外，@[unknown]', videoPrompt: '@[abc]', history: ['@[abc]'], url: '@[abc]' }];
  const restored = restoreDeletedText(shots, names);
  assert.equal(restored[0].desc, '会议室里，会议室外，@[unknown]');
  assert.equal(restored[0].videoPrompt, '会议室');
  assert.equal(restored[0].history, shots[0].history);
  assert.equal(restored[0].url, '@[abc]');
  assert.equal(shots[0].videoPrompt, '@[abc]');
  assert.equal(restoreDeletedText(restored, names), restored);
});

test('名称按账号及项目隔离', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) } });
  t.after(() => { if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete globalThis.localStorage; });
  rememberDeletedName('a', 'p', 'ABC', '会议室');
  assert.equal(readDeletedNames('a', 'p').get('abc'), '会议室');
  assert.equal(readDeletedNames('b', 'p').size, 0);
  assert.equal(readDeletedNames('a', 'q').size, 0);
});
