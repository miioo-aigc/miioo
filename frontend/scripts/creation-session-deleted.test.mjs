import test from 'node:test';
import assert from 'node:assert/strict';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
import { createCreationConversationController } from '../src/components/creation/CreationConversationController.js';
import { withDeletedSessionHandling } from '../src/components/creation/CreationConversationDeleted.js';

const deleted = () => Object.assign(new Error('deleted'), { code: 'SESSION_DELETED' });
const request = { requestId: 'r', sessionId: 's', sessionKey: 's', mediaType: 'image', input: { prompt: 'keep' } };

test('explicit deletion rejects submission, removes journal and exits active target once', async () => {
  const store = createCreationConversationStore('a'); store.selectSession('s');
  const calls = [];
  const transport = withDeletedSessionHandling(store, { submit: async () => { throw deleted(); } }, {
    onExit: (id, active) => { assert.equal(store.getState().activeSessionId, 's'); calls.push([id, active]); },
    notify: () => calls.push('notify'), refresh: () => calls.push('refresh'),
  });
  const removed = [];
  const controller = createCreationConversationController(store, transport, { journal: { save() {}, remove: id => removed.push(id) } });
  await controller.submit(request);
  assert.equal(store.getState().activeSessionId, null);
  assert.equal(store.getState().deletedSessions.s, true);
  assert.equal(store.getState().submissions.r.state, 'rejected');
  assert.equal(store.getState().submissions.r.input.prompt, 'keep');
  assert.deepEqual(removed, ['r']);
  assert.deepEqual(calls, [['s', true], 'notify', 'refresh']);
});

test('recovered unknown request uses stored session identity; ordinary timeout remains unknown', async () => {
  const store = createCreationConversationStore('a');
  const transport = withDeletedSessionHandling(store, { submit: async () => { throw new Error('timeout'); }, findSubmission: async () => { throw deleted(); } });
  const controller = createCreationConversationController(store, transport);
  await controller.submit(request);
  assert.equal(store.getState().submissions.r.state, 'unknown');
  assert.equal(store.getState().deletedSessions.s, undefined);
  await controller.lookupSubmission('r');
  assert.equal(store.getState().submissions.r.state, 'rejected');
  assert.equal(store.getState().deletedSessions.s, true);
});

test('edit and read deletion share boundary; another selected session is preserved', async () => {
  for (const [name, input] of [['editVideo', { destination: { sessionId: 's' } }], ['listTurns', { sessionId: 's' }]]) {
    const store = createCreationConversationStore('a'); store.selectSession('other');
    const calls = [];
    const transport = withDeletedSessionHandling(store, { [name]: async () => { throw deleted(); } }, { onExit: (id, active) => calls.push([id, active]) });
    await assert.rejects(transport[name](input));
    assert.equal(store.getState().activeSessionId, 'other');
    assert.deepEqual(calls, [['s', false]]);
  }
});

test('late error from another account cannot remove current session or notify', async () => {
  const store = createCreationConversationStore('a'); let reject;
  const transport = withDeletedSessionHandling(store, { listTurns: () => new Promise((_, no) => { reject = no; }) }, { notify: () => assert.fail('stale notification') });
  const pending = transport.listTurns({ sessionId: 's' });
  store.reset('b'); store.selectSession('s'); reject(deleted());
  await assert.rejects(pending);
  assert.equal(store.getState().activeSessionId, 's');
  assert.equal(store.getState().deletedSessions.s, undefined);
});
