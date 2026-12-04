import test from 'node:test';
import assert from 'node:assert/strict';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
import { createConversationRecovery } from '../src/components/creation/CreationConversationRecovery.js';
import { createConversationOutputActions } from '../src/components/creation/CreationConversationOutputActions.js';
const turn = (revision = 1) => ({ id: 'T', sessionId: 'S', sequence: 1, revision, state: 'running', cards: [{ id: 'O', type: 'image', status: 'done' }] });
const target = { sessionId: 'S', turnId: 'T', outputId: 'O', slotIndex: 0 };
function seed() { const store = createCreationConversationStore('A'); store.applyTurnSnapshot(turn(), { ownerId: 'A', epoch: 0, sessionId: 'S' }); return store; }
test('恢复读取所有活动页，未加载历史轮次也恢复；查询失败不改任务终态', async () => {
  const store = seed(); let calls = 0;
  const recovery = createConversationRecovery(store, { listActiveTurns: async ({ cursor }) => { calls++; return cursor ? { items: [{ ...turn(3), state: 'completed' }] } : { items: [turn(2)], nextCursor: 'next' }; } });
  await recovery.run(); assert.equal(calls, 2); assert.equal(store.getState().turns.S.T.state, 'completed');
  const failed = createConversationRecovery(store, { listActiveTurns: async () => { throw new Error('离线'); } });
  await assert.rejects(failed.run()); assert.equal(store.getState().turns.S.T.state, 'completed');
});
test('账号变化撤销在途恢复，重复游标终止而不无限循环', async () => {
  const store = seed(); let resolve;
  const recovery = createConversationRecovery(store, { listActiveTurns: () => new Promise((r) => { resolve = r; }) });
  const promise = recovery.run(); store.reset('B'); resolve({ items: [turn(4)] });
  assert.equal(await promise, false); assert.deepEqual(store.getState().turns, {});
  const repeated = createConversationRecovery(store, { listActiveTurns: async () => ({ items: [], nextCursor: 'same' }) });
  await assert.rejects(repeated.run(), /重复/);
});
test('删除结果仅接收服务端新版本快照并保留槽位，旧状态不能恢复已删结果', async () => {
  const store = seed();
  const actions = createConversationOutputActions(store, { deleteOutput: async () => ({ ...turn(2), cards: [{ id: 'O', type: 'image', status: 'deleted' }] }) });
  await actions.delete({}, target);
  store.applyTurnSnapshot(turn(1), { ownerId: 'A', epoch: 0, sessionId: 'S' });
  assert.equal(store.getState().turns.S.T.cards[0].status, 'deleted');
  await assert.rejects(actions.delete({}, target), /变化/);
});
test('动作回执在账号切换后丢弃，未接下载保存不能假成功', async () => {
  const store = seed(); let resolve;
  const actions = createConversationOutputActions(store, { deleteOutput: () => new Promise((r) => { resolve = r; }) });
  const promise = actions.delete({}, target); store.reset('B'); resolve(turn(2));
  assert.equal(await promise, false);
  const next = createConversationOutputActions(seed(), { download: async () => new Blob(['data']) });
  await assert.rejects(next.download({}, target), /下载保存尚未接入/);
});
