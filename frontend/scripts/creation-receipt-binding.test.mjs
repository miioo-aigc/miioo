import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConversationAdapter } from '../src/api/CreationConversationAdapter.js';

const session = { id: 's', title: '会话', revision: 2, lastAcceptedAt: '2026-12-16T00:00:00Z' };
const turn = { id: 't', sessionId: 's', revision: 1, sequence: 1, state: 'running' };
for (const method of ['submit', 'findSubmission']) {
  test(method + '：首次提交可查回，拒绝错配的轮次与冲突的请求号', async () => {
    const args = { requestId: 'a' };
    const receipt = { requestId: 'a', session, turn };
    const api = createConversationAdapter({ [method]: async () => receipt });
    assert.equal((await api[method](args)).turn.id, 't');
    for (const patch of [{ requestId: 'b' }, { client_request_id: 'b' }, { sessionId: 'other' }]) {
      receipt.turn = { ...turn, ...patch };
      await assert.rejects(api[method](args), /会话接口响应结构无效/);
    }
    receipt.turn = { ...turn, requestId: 'a' };
    assert.equal((await api[method](args)).session.id, 's');
    receipt.client_request_id = 'b';
    await assert.rejects(api[method](args), /会话接口响应结构无效/);
  });
}
