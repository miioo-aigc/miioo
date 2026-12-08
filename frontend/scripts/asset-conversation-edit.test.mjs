import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssetConversationEditAction } from '../src/components/assets/AssetConversationEditAction.js';
import { enterAcceptedAssetConversation } from '../src/components/creation/CreationConversationEntry.js';
const disk = () => { const m = new Map(); return { getItem: k => m.get(k), setItem: (k,v) => m.set(k,v), removeItem: k => m.delete(k) }; };
const item = { id: 'history-source', media_type: 'image', source: { session_id: 'yesterday' } };
const receipt = requestId => ({ requestId, session: { id: 'today-recent', title: '今日最近提交', revision: 1, lastAcceptedAt: new Date().toISOString() }, turn: { id: 'new-round', sessionId: 'today-recent', sequence: 2, revision: 1, state: 'running', edit_type: 'image_edit', edit_mode: 'crop', cards: [{ id: 'slot', type: 'image', status: 'loading' }] } });
test('library identity is preserved without querying an uncertain history edit', async () => {
  const storage = disk(); const sources = [];
  const action = createAssetConversationEditAction({ ownerId: 'u', storage, isCurrent: () => true, onAccepted() {}, uuid: () => 'r',
    transport: { submitAssetEdit: async args => { sources.push(args.source); if (args.source.resource_type === 'generation_history') throw Error('offline'); return receipt(args.requestId); }, findAssetEdit: async () => { throw Error('wrong pending scope'); } } });
  await assert.rejects(action(item, { mode: 'crop' }));
  await action({ ...item, resource: { resource_type: 'library_item', resource_id: item.id } }, { mode: 'crop' });
  assert.deepEqual(sources.map(source => source.resource_type), ['generation_history', 'library_item']);
});
test('acceptance requests server today routing and navigates while still processing', async () => {
  const storage = disk(); let route;
  const save = createAssetConversationEditAction({ ownerId: 'u', storage, isCurrent: () => true, uuid: () => 'r',
    transport: { submitAssetEdit: async args => { assert.deepEqual(args.destination, { mode: 'today_recent' }); assert.deepEqual(args.source, { resource_type: 'generation_history', resource_id: item.id }); return receipt(args.requestId); }, findAssetEdit: async () => null },
    onAccepted: r => { assert.equal(r.turn.cards[0].status, 'loading'); enterAcceptedAssetConversation('u', r, { storage, genType: 'image', navigate: url => { route = url; } }); } });
  await save(item, { mode: 'crop' });
  assert.equal(route, '/workspace/create?view=conversation-live');
  assert.equal(JSON.parse(storage.getItem(JSON.stringify(['creation-entry-v1','u']))).sessionId, 'today-recent');
});
test('lost response is recovered with original identity despite changed options', async () => {
  const storage = disk(); let calls = 0;
  const action = transport => createAssetConversationEditAction({ ownerId: 'u', storage, isCurrent: () => true, onAccepted() {}, uuid: () => 'old', transport });
  await assert.rejects(action({ submitAssetEdit: async () => { calls++; throw Error('offline'); }, findAssetEdit() {} })(item, { mode: 'crop' }));
  await action({ submitAssetEdit: async () => { calls++; }, findAssetEdit: async ({ requestId }) => { assert.equal(requestId, 'old'); return receipt(requestId); } })(item, { mode: 'crop', requestId: 'new' });
  assert.equal(calls, 1);
});
test('late response after leaving cannot navigate; missing transport cannot call legacy saving', async () => {
  let current = true; let finish; let navigations = 0;
  const save = createAssetConversationEditAction({ ownerId: 'u', storage: disk(), isCurrent: () => current, onAccepted: () => navigations++, uuid: () => 'r', transport: { submitAssetEdit: () => new Promise(r => { finish = r; }), findAssetEdit() {} } });
  const p = save(item, { mode: 'crop' }); current = false; finish(receipt('r')); await assert.rejects(p, { name: 'AbortError' }); assert.equal(navigations, 0);
  const missing = createAssetConversationEditAction({ ownerId: 'u', storage: disk(), isCurrent: () => true });
  await assert.rejects(missing(item, { mode: 'crop' }), /尚未接入/);
});
