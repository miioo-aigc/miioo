import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssetAudioEditAction } from '../src/components/assets/AssetAudioEditAction.js';
import { enterAcceptedAudioConversation } from '../src/components/creation/CreationConversationEntry.js';
function disk() { const m = new Map(); return { getItem: k => m.get(k), setItem: (k,v) => m.set(k,v), removeItem: k => m.delete(k) }; }
const options = { mode: 'audio_trim', requestId: 'r', start_time: 0, end_time: 2 };
function receipt(status = 'loading', requestId = 'r') { return { requestId, taskId: 'task', session: { id: 'today', title: '今日', revision: 1, lastAcceptedAt: '2026-12-04T02:00:00Z' }, turn: { id: 'new-turn', sessionId: 'today', revision: 1, sequence: 1, state: status === 'loading' ? 'running' : status, edit_type: 'audio_edit', edit_mode: 'audio_trim', cards: [{ id: 'new-output', type: 'audio', status, ...(status === 'done' ? { audioUrl: '/new.wav' } : {}) }] } }; }
function action(transport, extra = {}) { return createAssetAudioEditAction({ transport, storage: disk(), isCurrent: () => true, getOwnerId: () => 'u', ...extra }); }
test('asset edit requests server today routing and accepts asynchronous round without asset', async () => {
  let accepted;
  const save = action({ editAudio: async args => { assert.deepEqual(args.destination, { mode: 'today_recent', timeZone: 'Asia/Shanghai' }); assert.equal(args.projectId, 'p'); assert.equal(args.sourceType, 'project_asset'); return receipt(); } }, { onAccepted: r => { accepted = r; } });
  await save({ assetId: 'source', project_id: 'p' }, options);
  assert.equal(accepted.turn.cards[0].status, 'loading');
});
test('unknown response reopens by original request even when options and date change', async () => {
  const storage = disk(); let calls = 0;
  const save = action({ editAudio: async () => { calls++; throw new Error('offline'); } }, { storage });
  await assert.rejects(save({ id: 'source' }, options), /offline/);
  let seen;
  const reopen = action({ editAudio: async () => { calls++; }, findEdit: async args => { seen = args; return receipt(); } }, { storage });
  await reopen({ id: 'source' }, { ...options, requestId: 'new', end_time: 3 });
  assert.equal(calls, 1); assert.equal(seen.requestId, 'r'); assert.equal(seen.kind, 'editAssetAudio');
});
test('duplicate saves share promise; late scope response cannot navigate', async () => {
  let current = true; let finish; let accepted = false;
  const save = action({ editAudio: () => new Promise(r => { finish = r; }) }, { isCurrent: () => current, onAccepted: () => { accepted = true; } });
  const a = save({ id: 'source' }, options); const b = save({ id: 'source' }, options);
  assert.equal(a,b); current = false; finish(receipt()); await assert.rejects(a, /账号/); assert.equal(accepted,false);
});
for (const invalid of ['asset-only', 'request', 'session', 'task', 'overwrite']) test('reject malformed ' + invalid, async () => {
  const r = receipt(invalid === 'overwrite' ? 'done' : 'loading');
  if (invalid === 'asset-only') { delete r.turn; delete r.session; }
  if (invalid === 'request') r.requestId = 'wrong';
  if (invalid === 'session') r.turn.sessionId = 'wrong';
  if (invalid === 'task') delete r.taskId;
  if (invalid === 'overwrite') r.turn.cards[0].id = 'source';
  let called = false; const save = action({ editAudio: async () => r }, { onAccepted: () => { called = true; } });
  await assert.rejects(save({ id: 'source' }, options)); assert.equal(called,false);
});
test('terminal success clears pending identity and next edit can submit', async () => {
  let calls = 0;
  const save = action({ editAudio: async args => { calls++; return receipt('done',args.options.requestId); } });
  await save({ id: 'source' }, options); await save({ id: 'source' }, { ...options, requestId: 'next' }); assert.equal(calls,2);
});
test('confirmed target is remembered and opened; no browser-side today lookup', () => {
  const storage = disk(); let url;
  enterAcceptedAudioConversation('u', receipt(), { storage, navigate: x => { url=x; } });
  const saved = JSON.parse(storage.getItem(JSON.stringify(['creation-entry-v1','u'])));
  assert.equal(saved.sessionId, 'today'); assert.equal(saved.genType,'dubbing'); assert.match(url,/conversation-live/);
});

for (const status of ['processing', 'ready']) {
  test(`音频编辑识别当前会话回执 ${status} 并校验请求归属`, async () => {
    const result = receipt();
    Object.assign(result.turn, { requestId: 'r', mediaType: 'audio', input: {}, state: status === 'ready' ? 'completed' : 'processing' });
    Object.assign(result.turn.cards[0], { index: 0, status, originalUrl: status === 'ready' ? '/new.wav' : undefined });
    const save = action({ editAudio: async () => result });
    const accepted = await save({ id: 'source' }, options);
    assert.equal(accepted.turn.cards[0].status, status === 'ready' ? 'done' : 'loading');
    result.turn.requestId = 'other';
    await assert.rejects(action({ editAudio: async () => result })({ id: 'source' }, options), /归属/);
  });
}
