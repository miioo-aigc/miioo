import test from 'node:test';
import assert from 'node:assert/strict';
import { conversationSubmission, applySubmissionAcceptance } from '../src/components/creation/CreationConversationSubmission.js';
import { createCreationConversationController } from '../src/components/creation/CreationConversationController.js';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';

test('完整输入去除回调，保留参考文件和参数；待确认时阻止重发', () => {
  const blob = new Blob(['reference']);
  const payload = { genType: 'video', prompt: 'original', files: [blob], videoDuration: 8, submittedRevision: 'v1', onFail() {}, onCancel() {} };
  const context = { sessionKey: 'tmp', sessionId: null, submissions: {}, requestId: 'r' };
  const request = conversationSubmission(payload, context);
  assert.equal(request.input.files[0], blob);
  assert.equal(request.input.videoDuration, 8);
  assert.doesNotThrow(() => structuredClone(request.input));
  assert.deepEqual(request.draftContext, { sessionKey: 'tmp', revision: 'v1' });
  for (const state of ['submitting', 'unknown']) assert.throws(() => conversationSubmission(payload, { ...context, submissions: { r: { sessionKey: 'tmp', state } } }));
  assert.doesNotThrow(() => conversationSubmission(payload, { ...context, submissions: { r: { sessionKey: 'other', state: 'unknown' } } }));
});

test('首次受理只提升当前临时会话，切换类型不清其他输入，迟到回执不跳转', () => {
  const calls = [];
  const args = { ticket: { sessionKey: 'tmp', sessionId: null, mediaType: 'image' }, receipt: { session: { id: 's' } },
    submission: { draftContext: { revision: 'v1' } }, sessionKey: 'tmp', genType: 'image',
    acceptEditor: (revision) => calls.push(revision), promote: (id) => calls.push(id) };
  assert.equal(applySubmissionAcceptance(args), true);
  assert.deepEqual(calls, ['v1', 's']);
  calls.length = 0;
  applySubmissionAcceptance({ ...args, genType: 'video' });
  assert.deepEqual(calls, ['s']);
  calls.length = 0;
  assert.equal(applySubmissionAcceptance({ ...args, sessionKey: 'another' }), false);
  assert.deepEqual(calls, []);
});

test('丢响应后查回触发受理回调；重复查询和账号失效不重复触发', async () => {
  const store = createCreationConversationStore('a'); const calls = [];
  const receipt = { requestId: 'r', session: { id: 's' }, turn: { id: 't', sessionId: 's', sequence: 1, revision: 1 } };
  const controller = createCreationConversationController(store, { submit: async () => { throw new Error('lost'); }, findSubmission: async () => receipt }, { onAccepted: (ticket) => calls.push(ticket.requestId) });
  await controller.submit({ requestId: 'r', sessionKey: 'tmp', mediaType: 'image', input: { prompt: 'x' } });
  assert.deepEqual(calls, []);
  await controller.lookupSubmission('r'); await controller.lookupSubmission('r');
  assert.deepEqual(calls, ['r']);
  store.reset('b'); await controller.lookupSubmission('r');
  assert.deepEqual(calls, ['r']);
});
