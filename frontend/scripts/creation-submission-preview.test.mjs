import test from 'node:test';
import assert from 'node:assert/strict';
import { createSubmissionPreviewTransport } from '../src/components/creation/CreationSubmissionPreviewTransport.js';
const memory = () => { const data = new Map(); return { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) }; };
const request = { requestId: 'r', sessionId: null, mediaType: 'image', input: { prompt: '验收', files: [new Blob(['private'])] } };
test('模拟受理不依赖网络，刷新保留回执且不会持久化附件', async () => {
  const storage = memory(); const options = { storage, key: 'a', wait: async () => {} };
  const transport = createSubmissionPreviewTransport(options);
  const receipt = await transport.submit(request);
  assert.equal(receipt.turn.prompt, '验收');
  assert.equal((await transport.listSessions({ limit: 10 })).items.length, 1);
  assert.deepEqual(await createSubmissionPreviewTransport(options).findSubmission({ requestId: 'r' }), receipt);
  assert.equal(storage.getItem('a').includes('private'), false);
  assert.equal((await createSubmissionPreviewTransport({ ...options, key: 'b' }).listSessions({})).items.length, 0);
});
test('丢响应、查询失败和未查到均可查回原请求，明确拒绝不建会话', async () => {
  for (const scenario of ['lost', 'query-error', 'not-found', 'reject']) {
    const transport = createSubmissionPreviewTransport({ storage: memory(), key: scenario, wait: async () => {} });
    transport.setScenario(scenario);
    await assert.rejects(transport.submit(request), error => scenario !== 'reject' || error.definitiveRejection === true);
    if (scenario === 'query-error') await assert.rejects(transport.findSubmission({ requestId: 'r' }));
    if (scenario === 'not-found') assert.equal(await transport.findSubmission({ requestId: 'r' }), null);
    const receipt = await transport.findSubmission({ requestId: 'r' });
    assert.equal(Boolean(receipt), scenario !== 'reject');
  }
});
