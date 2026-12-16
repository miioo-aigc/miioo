import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
import { createCreationConversationController } from '../src/components/creation/CreationConversationController.js';

const turn = (id, sequence, revision, status) => ({ id, sessionId: 's', sequence, revision,
  input: { references: ['independent-input'] }, cards: [{ id: 'output-' + id, type: 'image', status }] });

test('历史同步覆盖已加载旧轮次，删除和恢复留在原槽位，不改变游标或输入', async () => {
  const store = createCreationConversationStore('a');
  store.selectSession('s');
  store.completeRead(store.beginRead('s'), { items: [turn('recent', 2, 1, 'done'), turn('old', 1, 1, 'done')], nextCursor: 'keep' });
  let revision = 2;
  const cursors = [];
  const controller = createCreationConversationController(store, { listTurns: async ({ cursor }) => {
    cursors.push(cursor);
    return cursor ? { items: [turn('old', 1, revision, revision === 2 ? 'deleted' : 'done')] }
      : { items: [turn('recent', 2, revision, 'done')], nextCursor: 'older' };
  } });
  await controller.refreshLoadedTurns('s');
  assert.equal(store.getState().turns.s.old.cards[0].status, 'deleted');
  assert.deepEqual(store.getState().turns.s.old.input.references, ['independent-input']);
  assert.equal(store.getState().turnPages.s.cursor, 'keep');
  revision = 3; await controller.refreshLoadedTurns('s');
  assert.deepEqual(store.getState().turnPages.s.ids, ['old', 'recent']);
  assert.equal(store.getState().turns.s.old.cards[0].id, 'output-old');
  assert.equal(store.getState().turns.s.old.cards[0].status, 'done');
  assert.deepEqual(cursors, [null, 'older', null, 'older']);
});

test('切账号或删除会话后迟到的历史刷新不会重建旧数据', async () => {
  for (const invalidate of [(store) => store.reset('b'), (store) => store.removeSession('s')]) {
    const store = createCreationConversationStore('a');
    store.completeRead(store.beginRead('s'), { items: [turn('old', 1, 1, 'done')] });
    let release;
    const controller = createCreationConversationController(store, { listTurns: () => new Promise((resolve) => { release = resolve; }) });
    const pending = controller.refreshLoadedTurns('s');
    invalidate(store); release({ items: [turn('old', 1, 2, 'deleted')] });
    assert.equal(await pending, false);
    assert.equal(store.getState().turns.s, undefined);
  }
});

const server = await createTestViteServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
after(() => server.close());
test('资产通知只接收同账号跨标签消息，取消订阅后不再响应', async () => {
  const previous = { window: globalThis.window, document: globalThis.document, localStorage: globalThis.localStorage, BroadcastChannel: globalThis.BroadcastChannel };
  const channel = new EventTarget(); channel.postMessage = () => {};
  globalThis.window = new EventTarget(); window.BroadcastChannel = true;
  globalThis.document = new EventTarget(); document.visibilityState = 'visible';
  previous.sessionStorage = globalThis.sessionStorage;
  globalThis.sessionStorage = { length: 0, getItem: () => null, removeItem() {}, setItem() {} };
  globalThis.localStorage = { ...globalThis.sessionStorage };
  globalThis.BroadcastChannel = function () { return channel; };
  try {
    const { publishAssetChange, subscribeAssetChanges } = await server.ssrLoadModule('/src/utils/assetManagementEvents.js');
    const { setAuthSession } = await server.ssrLoadModule('/src/api/request.js');
    setAuthSession({ userId: 'a', sessionId: 'test-a' });
    const received = []; const stop = subscribeAssetChanges((event) => received.push(event));
    publishAssetChange('history', { action: 'delete', historyIds: ['history-only'] });
    const remote = (ownerId) => { const event = new Event('message'); event.data = { domain: 'history', ownerId }; channel.dispatchEvent(event); };
    remote('b'); remote('a');
    assert.equal(received.length, 2);
    assert.deepEqual(received[0].detail.historyIds, ['history-only']);
    stop(); remote('a'); assert.equal(received.length, 2);
  } finally { Object.assign(globalThis, previous); }
});
