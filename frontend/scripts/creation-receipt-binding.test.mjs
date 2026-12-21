import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConversationAdapter } from '../src/api/CreationConversationAdapter.js';

const session = { id: 's', title: '会话', lastAcceptedAt: '2026-12-16T00:00:00Z' };
const turn = { id: 't', sessionId: 's', requestId: 'a', sequence: 1, mediaType: 'image', state: 'submitted', input: {}, cards: [] };
for (const method of ['submit', 'findSubmission']) {
  test(method + '：首次提交可查回，拒绝错配的轮次与冲突的请求号', async () => {
    const args = { requestId: 'a' };
    const receipt = { requestId: 'a', session, turn };
    const api = createConversationAdapter({ [method]: async () => receipt });
    assert.equal((await api[method](args)).turn.id, 't');
    for (const patch of [{ requestId: 'b' }, { requestId: undefined }, { sessionId: 'other' }]) {
      receipt.turn = { ...turn, ...patch };
      await assert.rejects(api[method](args), /会话接口响应结构无效/);
    }
    receipt.turn = { ...turn, requestId: 'a' };
    assert.equal((await api[method](args)).session.id, 's');
    receipt.requestId = 'b';
    await assert.rejects(api[method](args), /会话接口响应结构无效/);
  });
}

test('编辑会话保留业务日期、任务种类、真实来源和操作，查回删除为确定拒绝', async () => {
  const edited = { ...turn, taskKind: 'local', taskId: null, input: {
    operation: 'image.crop', source: { type: 'library_item', itemId: 'item', assetId: 'asset' },
    parameters: { resultAssetId: 'png' },
  } };
  const api = createConversationAdapter({ submit: async () => ({
    requestId: 'a', session: { ...session, sessionType: 'daily_edit', businessDate: '2026-12-18' }, turn: edited,
  }), findSubmission: async () => { throw Object.assign(Error('已删除'), { code: 'SESSION_DELETED', status: 409 }); } });
  const result = await api.submit({ requestId: 'a' });
  assert.equal(result.session.sessionType, 'daily_edit');
  assert.equal(result.session.businessDate, '2026-12-18');
  assert.equal(result.turn.taskKind, 'local');
  assert.equal(result.turn.input.operation, 'image.crop');
  assert.deepEqual(result.turn.input.source, edited.input.source);
  await assert.rejects(api.findSubmission({ requestId: 'a' }), { definitiveRejection: true, status: 409 });
});
