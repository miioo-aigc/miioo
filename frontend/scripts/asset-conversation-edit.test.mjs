import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssetConversationEditAction } from '../src/components/assets/AssetConversationEditAction.js';
import { readFileSync } from 'node:fs';
import { assetImageTurn, imagePreview } from '../src/components/assets/AssetImageTurn.js';
const disk = () => { const m = new Map(); return { getItem: k => m.get(k), setItem: (k,v) => m.set(k,v), removeItem: k => m.delete(k) }; };
const item = { id: 'history-source', media_type: 'image', source: { session_id: 'yesterday' } };
const receipt = requestId => ({ requestId, session: { id: 'today-recent', title: '今日最近提交', revision: 1, lastAcceptedAt: new Date().toISOString() }, turn: { requestId, mediaType: 'image', id: 'new-round', sessionId: 'today-recent', sequence: 2, revision: 1, state: 'running', edit_type: 'image_edit', edit_mode: 'upscale', cards: [{ id: 'slot', type: 'image', status: 'loading' }] } });
test('library identity is preserved without querying an uncertain history edit', async () => {
  const storage = disk(); const sources = [];
  const action = createAssetConversationEditAction({ ownerId: 'u', storage, isCurrent: () => true, onAccepted() {}, uuid: () => 'r',
    transport: { usesTurns: true, submitAssetEdit: async args => { sources.push(args.source); if (args.source.resource_type === 'generation_history') throw Error('offline'); return receipt(args.requestId); }, findAssetEdit: async () => { throw Error('wrong pending scope'); } } });
  await assert.rejects(action(item, { mode: 'upscale' }));
  await action({ ...item, resource: { resource_type: 'library_item', resource_id: item.id } }, { mode: 'upscale' });
  assert.deepEqual(sources.map(source => source.resource_type), ['generation_history', 'library_item']);
});
test('资产库智能超清留在原入口，按受理会话和轮次取回预览', async () => {
  const storage = disk();
  const calls = [];
  const result = { type: 'image', status: 'ready', imageUrl: '/edited.webp' };
  const api = {
    prepareSubmission: async ({ input }) => input,
    listSessions: async () => ({ items: [{ id: 'other', title: '普通创作' }] }),
    submit: async ({ requestId, sessionId, input }) => {
      assert.equal(sessionId, undefined);
      assert.equal(input.files[0].assetId, 'original');
      calls.push('受理');
      return receipt(requestId);
    },
    rename: async ({ sessionId, title }) => {
      calls.push([sessionId, title]);
      return { id: sessionId, title };
    },
    getTurn: async args => { calls.push(args); return { cards: [result] }; },
  };
  const source = readFileSync(new URL('../src/hooks/useHistoryMediaEdits.js', import.meta.url), 'utf8');
  const deps = {
    useMemo: fn => fn(), useAssetAsyncScope: () => () => ({ isCurrent: () => true }),
    getAuthSessionGeneration: () => 1, creationConversationTransport: api,
    assetImageTurn: (client, asset, current) => assetImageTurn(client, asset, current, () => new Date('2026-12-18T04:00:00Z'), 'u'),
    createAssetConversationEditAction: args => createAssetConversationEditAction({ ...args, storage, uuid: () => 'r' }),
    imagePreview, window: { location: Object.freeze({ href: '/workspace/assets' }) },
    enterAcceptedAssetConversation: () => assert.fail('不应自动跳转'),
  };
  const hook = new Function(...Object.keys(deps), '"use strict"; return ' + source.split('export default ')[1])(...Object.values(deps));
  const edits = hook({ enabled: true, ownerId: 'u', item: { ...item, asset_id: 'original' } });
  const preview = await edits.image.submitEdit({ options: { mode: 'upscale', target_resolution: '2K' } });
  assert.deepEqual(preview, result);
  assert.deepEqual(calls, ['受理', ['today-recent', '二次编辑 · 12月18日'], { sessionId: 'today-recent', turnId: 'new-round' }]);
  assert.equal(deps.window.location.href, '/workspace/assets');
  assert.equal(storage.getItem(JSON.stringify(['creation-entry-v1','u'])), undefined);
});
test('lost response is recovered with original identity despite changed options', async () => {
  const storage = disk(); let calls = 0;
  const action = transport => createAssetConversationEditAction({ ownerId: 'u', storage, isCurrent: () => true, onAccepted() {}, uuid: () => 'old', transport });
  await assert.rejects(action({ usesTurns: true, submitAssetEdit: async () => { calls++; throw Error('offline'); }, findAssetEdit() {} })(item, { mode: 'upscale' }));
  await action({ usesTurns: true, submitAssetEdit: async () => { calls++; }, findAssetEdit: async ({ requestId }) => { assert.equal(requestId, 'old'); return receipt(requestId); } })(item, { mode: 'upscale', requestId: 'new' });
  assert.equal(calls, 1);
});
test('late response after leaving cannot navigate; missing transport cannot call legacy saving', async () => {
  let current = true; let finish; let navigations = 0;
  const save = createAssetConversationEditAction({ ownerId: 'u', storage: disk(), isCurrent: () => current, onAccepted: () => navigations++, uuid: () => 'r', transport: { usesTurns: true, submitAssetEdit: () => new Promise(r => { finish = r; }), findAssetEdit() {} } });
  const p = save(item, { mode: 'upscale' }); current = false; finish(receipt('r')); await assert.rejects(p, { name: 'AbortError' }); assert.equal(navigations, 0);
  const missing = createAssetConversationEditAction({ ownerId: 'u', storage: disk(), isCurrent: () => true });
  await assert.rejects(missing(item, { mode: 'upscale' }), /尚未接入/);
});

test('命名未返回会话或返回其他会话时，保留已受理的原轮次，不重复生成', async () => {
  for (const rename of [async () => undefined, async () => ({ id: 'other' }), async () => { throw Error('offline'); }]) {
    let submits = 0;
    const api = {
      prepareSubmission: async ({ input }) => input,
      listSessions: async () => ({ items: [] }),
      submit: async ({ requestId }) => { submits++; return receipt(requestId); },
      rename,
    };
    const current = () => true;
    const transport = assetImageTurn(api, { ...item, asset_id: 'original' }, current, undefined, 'u');
    const save = createAssetConversationEditAction({ ownerId: 'u', storage: disk(), isCurrent: current,
      transport, uuid: () => 'r', onAccepted: r => assert.equal(r.session.id, r.turn.sessionId) });
    const [first, second] = await Promise.all([save(item, { mode: 'upscale' }), save(item, { mode: 'upscale' })]);
    assert.equal(first.session.id, 'today-recent');
    assert.equal(first.turn.id, second.turn.id);
    assert.equal(submits, 1);
  }
});
