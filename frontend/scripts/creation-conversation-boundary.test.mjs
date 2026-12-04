import test from 'node:test';
import assert from 'node:assert/strict';
import { createSubmissionJournal } from '../src/components/creation/CreationSubmissionJournal.js';
import { createCreationConversationController } from '../src/components/creation/CreationConversationController.js';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
import { createConversationAdapter, normalizeConversationTurn } from '../src/api/CreationConversationAdapter.js';
const memory = () => { const m = new Map(); return { get length() { return m.size; }, key: i => [...m.keys()][i], getItem: k => m.get(k), setItem: (k,v) => m.set(k,v), removeItem: k => m.delete(k), m }; };
const input = { requestId: 'r', sessionId: 's', sessionKey: 's', mediaType: 'image', input: { prompt: 'private' } };
const session = { id: 's', title: '会话', version: 2, last_submitted_at: '2026-11-30T01:00:00Z' };
const turn = { id: 't', session_id: 's', version: 1, sequence: 1, state: 'queued' };
const receipt = { client_request_id: 'r', session, turn };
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
 const api=createConversationAdapter({listTurns:async()=>({items:[turn],next_cursor:'c',total:1})});
 const result=await api.listTurns({sessionId:'s'}); assert.equal(result.items[0].state,'pending'); assert.equal(result.nextCursor,'c');
 await assert.rejects(api.listTurns({sessionId:'other'}));
 for(const state of ['toString','new-state']) assert.throws(()=>normalizeConversationTurn({...turn,state}));
 assert.throws(()=>normalizeConversationTurn({...turn,version:undefined}));
});
test('仅配置的拒绝码可确定未受理；错请求回执保留unknown',async()=>{
 const endpoint=async()=>{throw Object.assign(new Error('reject'),{code:'LIMIT',definitiveRejection:true});};
 await assert.rejects(createConversationAdapter({submit:endpoint}).submit(input),e=>e.definitiveRejection===false);
 await assert.rejects(createConversationAdapter({submit:endpoint},{rejectionCodes:['LIMIT']}).submit(input),e=>e.definitiveRejection===true);
 const journal=createSubmissionJournal('a',memory()); const store=createCreationConversationStore('a');
 await createCreationConversationController(store,createConversationAdapter({submit:async()=>({...receipt,client_request_id:'other'})}),{journal}).submit(input);
 assert.equal(store.getState().submissions.r.state,'unknown'); assert.equal(journal.read().length,1);
});
