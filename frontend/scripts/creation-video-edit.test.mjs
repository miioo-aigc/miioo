import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideoEditAction } from '../src/components/creation/CreationVideoEditAction.js';
import { createEditJournal, withEditRecovery } from '../src/components/creation/CreationEditJournal.js';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
const destination = { sessionId: 's', turnId: 'source', outputId: 'v', slotIndex: 0 };
test('reopened video keeps original request identity through polling and journal cleanup', async () => {
  const entries = new Map();
  const journal = createEditJournal('u', { getItem: k => entries.get(k), setItem: (k, v) => entries.set(k, v), removeItem: k => entries.delete(k) });
  journal.save('editVideo', destination, 'upscale', 'original');
  const env = setup({});
  let submitted = false;
  const transport = withEditRecovery({
    editVideo: async () => { submitted = true; },
    findEdit: async args => { assert.equal(args.requestId, 'original'); return receipt(); },
    getVideoEdit: async args => {
      assert.equal(args.requestId, 'original');
      assert.equal(journal.read('editVideo', destination, 'upscale').requestId, 'original');
      return receipt('done', 2);
    },
  }, journal);
  const action = createVideoEditAction(env.store, transport, undefined, { journal, wait: async () => {} });
  await action({}, destination, { mode: 'upscale' });
  assert.equal(submitted, false);
  assert.equal(journal.read('editVideo', destination, 'upscale'), null);
});
function receipt(status = 'loading', revision = 1, mode = 'upscale') {
  return { taskId: 'task', turn: { id: 'edited', sessionId: 's', sequence: 2, revision,
    edit_type: 'video_edit', edit_mode: mode, cards: [{ id: 'out', type: mode === 'frame_extract' ? 'image' : 'video', status,
      ...(status === 'done' ? mode === 'frame_extract' ? { imageUrl: '/frame.png' } : { videoUrl: '/edited.mp4' } : {}) }] } };
}
function setup(transport, wait = async () => {}) {
  const store = createCreationConversationStore('u');
  store.applyTurnSnapshot({ id: 'source', sessionId: 's', sequence: 1, revision: 1, cards: [{ id: 'v', type: 'video', status: 'done' }] }, { ownerId: 'u', epoch: 0, sessionId: 's' });
  let serial = 0;
  const action = createVideoEditAction(store, transport, undefined, { wait, requestId: () => 'r' + ++serial });
  return { store, action, state: () => action.getSnapshot(destination, 'upscale') };
}
test('accepted round appears before completion; duplicate submit shares one request', async () => {
  let release; let count = 0; let started = 0;
  const env = setup({ editVideo: async () => { count++; return receipt(); }, getVideoEdit: async () => receipt('done', 2) }, () => new Promise(resolve => { release = resolve; }));
  const pending = env.action({}, destination, { mode: 'upscale' }, () => started++);
  const duplicate = env.action({}, destination, { mode: 'upscale' });
  await Promise.resolve();
  assert.equal(env.state().busy, true); assert.equal(started, 1);
  assert.equal(env.store.getState().turns.s.edited.cards[0].status, 'loading');
  release(); const result = await pending; await duplicate;
  assert.equal(count, 1); assert.equal(result.video_url, '/edited.mp4');
  assert.equal(env.state().busy, false); assert.equal(env.state().result.video_url, result.video_url);
  assert.deepEqual(env.store.getState().turnPages.s.ids, ['source', 'edited']);
});
test('read failure retry only reads accepted task, retaining original parameters', async () => {
  let submits = 0; let reads = 0;
  const env = setup({ editVideo: async () => { submits++; return receipt(); }, getVideoEdit: async () => { if (++reads === 1) throw new Error('offline'); return receipt('done', 2); } });
  await assert.rejects(env.action({}, destination, { mode: 'upscale', resolution: '4K' }), /offline/);
  assert.equal(env.state().pending.accepted, true);
  await env.action({}, destination, { mode: 'upscale', resolution: '1080P' });
  assert.equal(submits, 1); assert.equal(reads, 2);
});
test('unknown submit retry reuses same request id and original options', async () => {
  const requests = [];
  const env = setup({ editVideo: async ({ options }) => { requests.push(options); if (requests.length === 1) throw new Error('offline'); return receipt('done'); } });
  await assert.rejects(env.action({}, destination, { mode: 'upscale', resolution: '4K' }));
  await env.action({}, destination, { mode: 'upscale', resolution: '1080P' });
  assert.equal(requests[0].requestId, requests[1].requestId); assert.equal(requests[1].resolution, '4K');
});
test('switching selected session keeps completion in source session', async () => {
  const env = setup({ editVideo: async () => receipt(), getVideoEdit: async () => { env.store.selectSession('other'); return receipt('done', 2); } });
  await env.action({}, destination, { mode: 'upscale' });
  assert.equal(env.store.getState().activeSessionId, 'other'); assert.equal(env.store.getState().turns.s.edited.cards[0].status, 'done');
});
for (const boundary of ['account', 'deleted']) test(boundary + ' discards late completion', async () => {
  let resolve;
  const env = setup({ editVideo: () => new Promise(done => { resolve = done; }) });
  const pending = env.action({}, destination, { mode: 'upscale' });
  if (boundary === 'account') env.store.reset('other');
  else env.store.setState({ deletedSessions: { s: true } });
  resolve(receipt('done'));
  await assert.rejects(pending, boundary === 'account' ? /账号/ : /已删除/);
  assert.equal(env.store.getState().turns.s?.edited, undefined);
});
for (const invalid of ['session', 'mode', 'type', 'source', 'url', 'task']) test('invalid ' + invalid + ' receipt rejected before mutation', async () => {
  const bad = receipt('done');
  if (invalid === 'session') bad.turn.sessionId = 'other';
  if (invalid === 'mode') bad.turn.edit_mode = 'trim';
  if (invalid === 'type') bad.turn.cards[0].type = 'audio';
  if (invalid === 'source') bad.turn.id = 'source';
  if (invalid === 'url') delete bad.turn.cards[0].videoUrl;
  if (invalid === 'task') { bad.turn.cards[0].status = 'loading'; delete bad.taskId; }
  const env = setup({ editVideo: async () => bad });
  await assert.rejects(env.action({}, destination, { mode: 'upscale' }), /回执/);
  assert.equal(env.store.getState().turns.s.edited, undefined);
});
test('terminal failure writes failed round and next explicit submit uses new key', async () => {
  const keys = []; const env = setup({ editVideo: async ({ options }) => { keys.push(options.requestId); return receipt(keys.length === 1 ? 'error' : 'done'); } });
  await assert.rejects(env.action({}, destination, { mode: 'upscale' }), /视频编辑失败/);
  assert.equal(env.store.getState().turns.s.edited.cards[0].status, 'error');
  assert.equal(env.state().pending, null);
  await env.action({}, destination, { mode: 'upscale' }); assert.notEqual(keys[0], keys[1]);
});
test('frame receipt normalized for existing frame callback', async () => {
  const env = setup({ editVideo: async () => receipt('done', 1, 'frame_extract') });
  const result = await env.action({}, destination, { mode: 'frame_extract', timestamp: 0 });
  assert.equal(result.original_url, '/frame.png'); assert.equal(result.video_url, undefined);
});
test('out of order revision cannot overwrite accepted snapshot', async () => {
  const env = setup({ editVideo: async () => receipt('loading', 3), getVideoEdit: async () => receipt('done', 2) });
  await assert.rejects(env.action({}, destination, { mode: 'upscale' }), /版本倒退/);
  assert.equal(env.store.getState().turns.s.edited.revision, 3);
});
test('malformed accepted snapshot preserves task id for read-only retry', async () => {
  let submits = 0; let reads = 0;
  const env = setup({ editVideo: async () => { submits++; return { taskId: 'task' }; }, getVideoEdit: async () => { reads++; return receipt('done'); } });
  await assert.rejects(env.action({}, destination, { mode: 'upscale' }), /回执/);
  await env.action({}, destination, { mode: 'upscale' });
  assert.equal(submits, 1); assert.equal(reads, 1);
});
