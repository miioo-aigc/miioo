import test from 'node:test';
import assert from 'node:assert/strict';
import { createSubmissionJournal } from '../src/components/creation/CreationSubmissionJournal.js';
import { createCreationConversationController } from '../src/components/creation/CreationConversationController.js';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
import { createConversationAdapter, normalizeConversationTurn } from '../src/api/CreationConversationAdapter.js';
const memory = () => { const m = new Map(); return { get length() { return m.size; }, key: i => [...m.keys()][i], getItem: k => m.get(k), setItem: (k,v) => m.set(k,v), removeItem: k => m.delete(k), m }; };
const input = { requestId: 'r', sessionId: 's', sessionKey: 's', mediaType: 'image', input: { prompt: 'private' } };
const session = { id: 's', title: '会话', lastAcceptedAt: '2026-11-30T01:00:00Z' };
const turn = { id: 't', sessionId: 's', requestId: 'r', input: {}, cards: [], mediaType: 'image', sequence: 1, state: 'queued' };
const receipt = { requestId: 'r', session, turn };
test('刷新仅查回不重发，账号隔离且不保存正文', async () => {
 const storage=memory(); const journal=createSubmissionJournal('a',storage);
 await createCreationConversationController(createCreationConversationStore('a'),{submit:async()=>{throw new Error('lost');}},{journal}).submit(input);
 assert.equal(JSON.stringify([...storage.m.values()]).includes('private'),false);
 assert.deepEqual(createSubmissionJournal('b',storage).read(),[]);
 const store=createCreationConversationStore('a'); let reads=0;
 const next=createCreationConversationController(store,createConversationAdapter({findSubmission:async()=>{reads++; return receipt;}}),{journal});
 await Promise.all([next.resumePendingSubmissions(),next.resumePendingSubmissions()]);
 assert.equal(reads,1); assert.equal(store.getState().submissions.r.state,'accepted');
 assert.deepEqual(store.getState().turnPages.s.ids,['t']); assert.equal(journal.read().length,0);
});
test('存储失败阻止发送，未查到受理结果保留记录',async()=>{
 let sends=0;
 await createCreationConversationController(createCreationConversationStore('a'),{submit:()=>{sends++;}},{journal:createSubmissionJournal('a',null)}).submit(input);
 assert.equal(sends,0);
 const journal=createSubmissionJournal('a',memory()); journal.save(input);
 await createCreationConversationController(createCreationConversationStore('a'),{findSubmission:async()=>null},{journal}).resumePendingSubmissions();
 assert.equal(journal.read().length,1);
});
test('保存草稿UUID版本；切账号后迟到查回不写入新账号',async()=>{
 const journal=createSubmissionJournal('a',memory());
 journal.save(input,{sessionKey:'s',revision:'draft-uuid'});
 assert.equal(journal.read()[0].draftContext.revision,'draft-uuid');
 let resolve; const pending=new Promise(r=>{resolve=r;});
 const store=createCreationConversationStore('a');
 const controller=createCreationConversationController(store,createConversationAdapter({findSubmission:()=>pending}),{journal});
 const resumed=controller.resumePendingSubmissions(); store.reset('b'); resolve(receipt); await resumed;
 assert.deepEqual(store.getState().sessions,{}); assert.equal(journal.read().length,1);
});
test('状态分页字段映射和错归属、未知状态校验',async()=>{
 const api=createConversationAdapter({listTurns:async()=>({items:[turn],nextCursor:'c',total:1})});
 const result=await api.listTurns({sessionId:'s'}); assert.equal(result.items[0].state,'queued'); assert.equal(result.nextCursor,'c');
 await assert.rejects(api.listTurns({sessionId:'other'}));
 for(const state of ['toString','new-state']) assert.throws(()=>normalizeConversationTurn({...turn,state}));
 assert.throws(()=>normalizeConversationTurn({...turn, sessionId: undefined, session_id: 's'}));
 assert.equal(normalizeConversationTurn(turn).sessionId, 's');
});
test('仅明确的 4xx 业务拒绝解锁。网关错误和非白名单拒绝仍须查回', async () => {
  for (const [status, code, definitive] of [
    [409, 'SESSION_DELETED', true], [409, 'SESSION_LIMIT_REACHED', true], [409, 'IDEMPOTENCY_CONFLICT', true],
    [404, 'ASSET_NOT_FOUND', true], [404, 'MATERIAL_NOT_FOUND', true], [409, 'MATERIAL_NOT_ACTIVE', true],
    [409, 'VIDEO_CAPABILITIES_STALE', true], [409, 'VOICE_UNAVAILABLE', true],
    [400, 'BODY_INVALID', true], [400, 'IMAGE_INPUT_INVALID', true], [400, 'VIDEO_INPUT_INVALID', true],
    [400, 'AUDIO_INPUT_INVALID', true], [400, 'OTHER', false], [408, 'TIMEOUT', false], [408, 'SESSION_DELETED', false],
    [400, 'VIDEO_MODE_UNSUPPORTED', true], [429, 'AUDIO_CONCURRENCY_LIMIT', true],
    [429, 'VIDEO_QUOTA_EXCEEDED', true], [429, 'RATE_LIMITED', false],
    [503, 'VOICE_UNAVAILABLE', false], [500, 'SESSION_DELETED', false], [undefined, 'SESSION_LIMIT_REACHED', false],
  ]) {
    const journal = createSubmissionJournal('a', memory());
    const store = createCreationConversationStore('a');
    const api = createConversationAdapter({ submit: async () => {
      throw Object.assign(new Error('reject'), { status, code, definitiveRejection: true });
    } });
    await createCreationConversationController(store, api, { journal }).submit(input);
    assert.equal(store.getState().submissions.r.state, definitive ? 'rejected' : 'unknown', status + ' ' + code);
    assert.equal(journal.read().length, definitive ? 0 : 1);
  }
});
test('错请求回执保留 unknown 和原始请求号', async () => {
  const journal = createSubmissionJournal('a', memory());
  const store = createCreationConversationStore('a');
  const api = createConversationAdapter({ submit: async () => ({ ...receipt, requestId: 'other' }) });
  await createCreationConversationController(store, api, { journal }).submit(input);
  assert.equal(store.getState().submissions.r.state, 'unknown');
  assert.equal(journal.read()[0].requestId, 'r');
});
test('Mio 轮次和每个独立槽位保留原始状态；拒绝未声明状态', () => {
  const states = ['accepted','queued','submitted','processing','materializing','completed','ready','partial',
    'failed','cancelled','unknown','materialization_failed','deleted'];
  const cards = states.map((status, index) => ({ id: 'c' + index, index, type: 'image', status }));
  for (const state of states) {
    const result = normalizeConversationTurn({ ...turn, cards, state });
    assert.equal(result.state, state);
    assert.deepEqual(result.cards.map(item => item.status), states);
  }
  assert.throws(() => normalizeConversationTurn({ ...turn, cards: [{ ...cards[0], status: 'loading' }] }));
});
