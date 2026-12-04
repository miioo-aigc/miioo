import test from 'node:test';
import assert from 'node:assert/strict';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
import { createCreationConversationController } from '../src/components/creation/CreationConversationController.js';

const session = (id, date = '2026-11-30T10:00:00Z', revision = 1) => ({ id, title: id, lastAcceptedAt: date, revision });
const turn = (id, sessionId, sequence, revision = 1, state = 'pending') => ({ id, sessionId, sequence, revision, state });
const request = (requestId, sessionId = 'A') => ({ requestId, sessionId, sessionKey: sessionId || 'temporary', mediaType: 'image', input: { prompt: '独立输入', references: [] } });
const receipt = (requestId, sessionId = 'A', sequence = 1) => ({ requestId, session: session(sessionId), turn: turn(requestId + '-turn', sessionId, sequence) });
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

test('列表首20后10，内容每10轮，合并去重并按轮次升序，失败保留游标和内容', () => {
  const store = createCreationConversationStore('甲');
  const first = store.beginRead();
  assert.equal(first.limit, 20);
  assert.equal(store.beginRead(), null);
  store.completeRead(first, { items: [session('A')], nextCursor: 'next' });
  const more = store.beginRead(null, true);
  assert.equal(more.limit, 10); assert.equal(more.cursor, 'next');
  store.failRead(more, new Error('离线'));
  assert.deepEqual(store.getState().sessionPage.ids, ['A']);
  assert.equal(store.getState().sessionPage.cursor, 'next');
  const recent = store.beginRead('A');
  assert.equal(recent.limit, 10);
  store.completeRead(recent, { items: [turn('t2', 'A', 2)], nextCursor: 'older' });
  store.completeRead(store.beginRead('A', true), { items: [turn('t2', 'A', 2), turn('t1', 'A', 1)] });
  assert.deepEqual(store.getState().turnPages.A.ids, ['t1', 't2']);
});

test('切会话后迟到回执仍归原会话；不跳转；重复查回不产生重复轮次', () => {
  const store = createCreationConversationStore('甲');
  const ticket = store.beginSubmission(request('r'));
  store.selectSession('B');
  assert.equal(store.acceptSubmission(ticket, receipt('r')), true);
  assert.equal(store.getState().activeSessionId, 'B');
  store.acceptSubmission(ticket, receipt('r'));
  assert.deepEqual(store.getState().turnPages.A.ids, ['r-turn']);
  assert.throws(() => store.beginSubmission(request('r')), /查询原请求/);
});

test('账号重置及删除使旧响应失效；删除不会被列表迟到响应复活', () => {
  const store = createCreationConversationStore('甲');
  const read = store.beginRead('A');
  const ticket = store.beginSubmission(request('r'));
  store.reset('乙');
  assert.equal(store.completeRead(read, { items: [turn('t', 'A', 1)] }), false);
  assert.equal(store.acceptSubmission(ticket, receipt('r')), false);
  const list = store.beginRead();
  store.removeSession('A');
  assert.equal(store.completeRead(list, { items: [session('A')] }), false);
  assert.deepEqual(store.getState().sessionPage.ids, []);
  assert.throws(() => store.beginSubmission(request('another')), /此会话已删除/);
});

test('旧轮次快照不覆盖已完成结果；读取错误不改任务状态', () => {
  const store = createCreationConversationStore('甲');
  store.completeRead(store.beginRead('A'), { items: [turn('t', 'A', 1, 3, 'completed')] });
  store.completeRead(store.beginRead('A'), { items: [turn('t', 'A', 1, 2, 'pending')] });
  store.failRead(store.beginRead('A'), new Error('500'));
  assert.equal(store.getState().turns.A.t.state, 'completed');
  assert.equal(store.getState().turnPages.A.error, '500');
});

test('重命名不改变列表顺序；接收新提交后旧列表不得覆盖名称与排序', () => {
  const store = createCreationConversationStore('甲');
  store.completeRead(store.beginRead(), { items: [session('A'), session('B', '2026-11-30T11:00:00Z')] });
  const oldRead = store.beginRead();
  store.renameSession({ id: 'A', title: '新名字', revision: 2 });
  assert.deepEqual(store.getState().sessionPage.ids, ['B', 'A']);
  assert.equal(store.completeRead(oldRead, { items: [session('A')] }), false);
  assert.equal(store.getState().sessions.A.title, '新名字');
});

test('拒绝错误归属的回执和分页，不污染任何会话', () => {
  const store = createCreationConversationStore('甲');
  const ticket = store.beginSubmission(request('r'));
  assert.throws(() => store.acceptSubmission(ticket, receipt('r', 'B')), /不一致/);
  assert.throws(() => store.completeRead(store.beginRead('A'), { items: [turn('wrong', 'B', 1)] }), /不符合/);
  assert.deepEqual(store.getState().turns, {});
});

test('提交快照与新草稿独立；网络丢响应进入unknown，查回成功仅接收一次', async () => {
  const store = createCreationConversationStore('甲');
  let sends = 0, queries = 0;
  const controller = createCreationConversationController(store, {
    submit: async () => { sends++; throw new Error('断网'); },
    findSubmission: async () => { queries++; return receipt('r'); },
  });
  const input = request('r');
  await controller.submit(input);
  input.input.prompt = '新草稿';
  assert.equal(store.getState().submissions.r.input.prompt, '独立输入');
  assert.equal(store.getState().submissions.r.state, 'unknown');
  await controller.lookupSubmission('r');
  assert.equal(store.getState().submissions.r.state, 'accepted');
  assert.equal(sends, 1); assert.equal(queries, 1);
});

test('明确拒绝保留快照；查询失败保留unknown，且不重新提交', async () => {
  const store = createCreationConversationStore('甲');
  const controller = createCreationConversationController(store, {
    submit: async ({ requestId }) => { throw Object.assign(new Error('拒绝'), { definitiveRejection: requestId === 'rejected' }); },
    findSubmission: async () => { throw new Error('500'); },
  });
  await controller.submit(request('rejected'));
  assert.equal(store.getState().submissions.rejected.state, 'rejected');
  await controller.submit(request('unknown'));
  await controller.lookupSubmission('unknown');
  assert.equal(store.getState().submissions.unknown.state, 'unknown');
});

test('并发提交反序返回仍按服务端sequence展示；不自动带上历史上下文', async () => {
  const store = createCreationConversationStore('甲');
  const responses = { one: deferred(), two: deferred() };
  const sent = [];
  const controller = createCreationConversationController(store, { submit: (input) => { sent.push(input); return responses[input.requestId].promise; } });
  const one = controller.submit(request('one'));
  const two = controller.submit(request('two'));
  responses.two.resolve(receipt('two', 'A', 2)); await two;
  responses.one.resolve(receipt('one', 'A', 1)); await one;
  assert.deepEqual(store.getState().turnPages.A.ids, ['one-turn', 'two-turn']);
  assert.deepEqual(sent[1].input, { prompt: '独立输入', references: [] });
});

test('读取与提交未返回时卸载撤销回调；未配置transport不会登记假任务', async () => {
  const store = createCreationConversationStore('甲');
  const read = deferred(), send = deferred();
  const controller = createCreationConversationController(store, { listSessions: () => read.promise, submit: () => send.promise });
  const loading = controller.loadSessions();
  const sending = controller.submit(request('r'));
  controller.dispose();
  read.resolve({ items: [session('A')] }); send.resolve(receipt('r'));
  await Promise.all([loading, sending]);
  assert.deepEqual(store.getState().sessions, {});
  assert.deepEqual(store.getState().submissions, {});
  const disabled = createCreationConversationController(store);
  await assert.rejects(disabled.submit(request('new')), /尚未接入/);
  assert.deepEqual(store.getState().submissions, {});
});

test('无版本轮次不能覆盖已确认终态；分页错误保留原数据供重试', () => {
  const store = createCreationConversationStore('甲');
  store.completeRead(store.beginRead('A'), { items: [turn('t', 'A', 1, 3, 'completed')] });
  const ticket = store.beginRead('A');
  const invalid = turn('t', 'A', 1); delete invalid.revision;
  assert.throws(() => store.completeRead(ticket, { items: [invalid] }), /不符合/);
  store.failRead(ticket, new Error('缺少版本'));
  assert.equal(store.getState().turns.A.t.state, 'completed');
  assert.ok(store.beginRead('A'));
});

test('查询复用在途请求；明确拒绝与已接收请求不再查回', async () => {
  const store = createCreationConversationStore('甲');
  const result = deferred();
  let queries = 0;
  const controller = createCreationConversationController(store, {
    submit: async () => { throw new Error('丢响应'); },
    findSubmission: async () => { queries++; return result.promise; },
  });
  await controller.submit(request('r'));
  const first = controller.lookupSubmission('r');
  const second = controller.lookupSubmission('r');
  assert.equal(queries, 1);
  result.resolve(receipt('r'));
  await Promise.all([first, second]);
  assert.equal(await controller.lookupSubmission('r'), null);
  assert.equal(queries, 1);
});
