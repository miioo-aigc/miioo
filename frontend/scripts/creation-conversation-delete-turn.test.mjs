import test from 'node:test';
import assert from 'node:assert/strict';
import { canDeleteTurn, createConversationAdapter } from '../src/api/CreationConversationAdapter.js';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';

const turn = { id: 't', sessionId: 's', sequence: 6, state: 'completed', cards: [] };
const session = { id: 's', title: '上一批', lastAcceptedAt: '2026-12-22T00:00:00Z' };

test('批次及全部卡片均结束后才允许删除', () => {
  assert.ok(canDeleteTurn(turn));
  assert.ok(canDeleteTurn({ ...turn, state: 'failed' }));
  for (const state of ['accepted', 'processing', 'materializing', 'unknown']) {
    assert.ok(!canDeleteTurn({ ...turn, state }));
    assert.ok(!canDeleteTurn({ ...turn, cards: [{ status: state }] }));
  }
});

test('批次删除校验成功标志、批次及会话归属', async () => {
  const result = { deleted: true, turnId: 't', session };
  const api = createConversationAdapter({ deleteTurn: async () => result });
  const remove = (turnId, sessionId) => api.deleteTurn({ turnId, sessionId });
  assert.equal((await remove('t', 's')).title, session.title);
  await assert.rejects(remove('other', 's'));
  await assert.rejects(remove('t', 'other'));
  result.deleted = false;
  await assert.rejects(remove('t', 's'));
});

test('只移除目标批次，旧分页和快照不能恢复记录，删空保留会话和手动名称', () => {
  const store = createCreationConversationStore('user');
  store.completeRead(store.beginRead(), { items: [{ ...session, title: '第六批' }] });
  store.selectSession('s');
  const other = { ...turn, id: 'other', sequence: 5 };
  store.completeRead(store.beginRead('s'), { items: [other, turn] });
  const read = store.beginRead('s');
  const ticket = store.beginSnapshot('s');
  assert.ok(store.removeTurn(ticket, 't', session));
  store.completeRead(read, { items: [turn] });
  assert.equal(store.applyTurnSnapshot(turn, ticket), false);
  assert.deepEqual(store.getState().turnPages.s.ids, ['other']);
  assert.equal(store.getState().sessions.s.title, session.title);
  store.renameSession({ id: 's', title: '我的会话' });
  store.removeTurn(ticket, 'other', session);
  assert.deepEqual(store.getState().turnPages.s.ids, []);
  assert.equal(store.getState().activeSessionId, 's');
  assert.equal(store.getState().sessions.s.title, '我的会话');
});
