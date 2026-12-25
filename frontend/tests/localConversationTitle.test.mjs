import test from 'node:test';
import assert from 'node:assert/strict';
import { localConversationIndex } from '../src/components/creation/LocalConversationIndex.js';

function setup() {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  return () => localConversationIndex('owner', storage);
}

test('默认名称不写入正式会话', () => {
  const local = setup()();
  local.create('draft:a');
  assert.deepEqual(local.promote('draft:a', '1'), []);
});

test('首次受理后保留最后一次手动名称和正式编号，刷新后仍可同步', () => {
  const reload = setup();
  const local = reload();
  local.create('draft:a');
  local.rename('draft:a', '初稿');
  local.rename('draft:a', ' 新对话 2 ');
  local.create('draft:b');
  local.promote('draft:a', '1');
  const pending = reload().read().find(item => item.sessionId === '1');
  assert.equal(pending.title, '新对话 2');
  assert.deepEqual(local.remove(pending.id).map(item => item.id), ['draft:b']);
});
