import test from 'node:test';
import assert from 'node:assert/strict';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
import { createConversationManagement } from '../src/components/creation/CreationConversationManagement.js';
import { captureConversationScroll, restoreConversationScroll } from '../src/components/creation/CreationConversationScroll.js';

test('账号重置后管理迟到回执不覆盖新账号同名会话', async () => {
  const store = createCreationConversationStore('A');
  store.completeRead(store.beginRead(), { items: [{ id: 'same', title: 'A' }] });
  let resolve;
  const management = createConversationManagement(store, { rename: () => new Promise((done) => { resolve = done; }) });
  const pending = management.rename({ id: 'same' }, '旧响应');
  store.reset('B');
  store.completeRead(store.beginRead(), { items: [{ id: 'same', title: 'B' }] });
  resolve({ id: 'same', title: '旧响应', revision: 99 });
  assert.equal(await pending, false);
  assert.equal(store.getState().sessions.same.title, 'B');
});

test('北京时间零点新建空白图片会话，不恢复前日访问', async () => {
  const { createConversationEntry } = await import('../src/components/creation/CreationConversationEntry.js');
  const records = new Map();
  const storage = { getItem: (key) => records.get(key), setItem: (key, value) => records.set(key, value) };
  let now = new Date('2026-11-30T15:59:59.999Z');
  let serial = 0;
  const entry = createConversationEntry('A', storage, () => now, () => String(++serial));
  const old = entry.enter();
  entry.remember({ ...old, sessionId: 'old', genType: 'video' });
  assert.equal(entry.enter().sessionId, 'old');
  now = new Date('2026-11-30T16:00:00.000Z');
  const next = entry.enter();
  assert.equal(next.sessionId, null);
  assert.equal(next.genType, 'image');
  assert.equal(next.expiredTemporaryKey, old.temporaryKey);
  assert.notEqual(next.temporaryKey, old.temporaryKey);
  assert.equal(entry.enter().temporaryKey, next.temporaryKey);
});

test('滚动阅读保持可见轮次锚点，底部用户跟随更新', () => {
  let y = 20;
  const node = { dataset: { turnId: 'A' }, getBoundingClientRect: () => ({ top: y, bottom: y + 100 }) };
  const container = { scrollHeight: 1000, scrollTop: 100, clientHeight: 300, getBoundingClientRect: () => ({ top: 0 }), querySelectorAll: () => [node] };
  const previous = captureConversationScroll(container);
  y = 220; container.scrollHeight = 1200;
  restoreConversationScroll(container, previous);
  assert.equal(container.scrollTop, 300);
  restoreConversationScroll(container, { nearBottom: true });
  assert.equal(container.scrollTop, 1200);
});
test('会话管理重复操作去重，失败保留会话，容量使用服务端total', async () => {
  const store = createCreationConversationStore('A');
  store.completeRead(store.beginRead(), { items: [{ id: 'S', title: 'S' }] });
  let reject;
  const management = createConversationManagement(store, { delete: () => new Promise((_, r) => { reject = r; }) });
  const promise = management.delete({ id: 'S' });
  assert.equal(management.isPending('S'), true);
  assert.equal(await management.delete({ id: 'S' }), false);
  reject(new Error('失败')); await assert.rejects(promise);
  assert.ok(store.getState().sessions.S);
  assert.equal(management.canCreate({ total: 100 }), false);
  assert.equal(management.canCreate({ total: 99 }), true);
});
test('待确认任务阻止删除，服务端已删除提示并刷新', async () => {
  const store = createCreationConversationStore('A'); let refresh = 0, message;
  const management = createConversationManagement(store, { rename: async () => { throw Object.assign(new Error('删除'), { code: 'SESSION_DELETED' }); } }, { refresh: () => refresh++, notify: (value) => { message = value; } });
  await assert.rejects(management.rename({ id: 'S' }, 'new'));
  assert.equal(refresh, 1); assert.equal(message, '此会话已删除');
  store.beginSubmission({ requestId: 'r', sessionKey: 'B', sessionId: 'B', mediaType: 'image', input: {} });
  await assert.rejects(management.delete({ id: 'B' }), /未完成或待确认/);
});

test('异步回填ticket随切会话/类型失效，新操作ticket不受旧请求影响', async () => {
  const { createConversationActionGuard } = await import('../src/components/creation/CreationConversationActionGuard.js');
  const guard = createConversationActionGuard();
  const old = guard.ticket();
  assert.equal(old(), true);
  guard.invalidate();
  const current = guard.ticket();
  assert.equal(old(), false); assert.equal(current(), true);
  guard.invalidate(); assert.equal(current(), false);
});

test('会话编辑使用独立提交入口，早于旧编辑源准备/目的地调用；卡片禁止旧保存回退', async () => {
  const { readFile } = await import('node:fs/promises');
  const hook = await readFile(new URL('../src/hooks/useImageEditSubmission.js', import.meta.url), 'utf8');
  assert.ok(hook.indexOf('if (onSave?.submitEdit)') < hook.indexOf('await apiPrepareEditSource'));
  assert.ok(hook.includes('return result;'));
  const card = await readFile(new URL('../src/components/creation/CreationImageResultCard.jsx', import.meta.url), 'utf8');
  assert.ok(card.includes('useLocalImageEdits(conversationMode ? null : scope)'));
  assert.ok(card.includes('conversationMode ? onCreateImage : edits.save'));
});

test('编辑回执写入来源会话新轮次，切换视图不改变目的地，错误回执不落库', async () => {
  const { applyConversationEditReceipt } = await import('../src/components/creation/CreationConversationEditReceipt.js');
  const store = createCreationConversationStore('A');
  store.selectSession('other');
  const destination = { sessionId: 'source', turnId: 'original' };
  const account = { ownerId: 'A', epoch: 0 };
  const response = { turn: { id: 'edit', sessionId: 'source', sequence: 2, revision: 1 }, image: { id: 'image' } };
  assert.deepEqual(applyConversationEditReceipt(store, response, destination, account), { id: 'image' });
  assert.ok(store.getState().turns.source.edit);
  assert.equal(store.getState().activeSessionId, 'other');
  assert.throws(() => applyConversationEditReceipt(store, { ...response, turn: { ...response.turn, sessionId: 'wrong' } }, destination, account));
  store.reset('B');
  assert.equal(applyConversationEditReceipt(store, response, destination, account), null);
});
