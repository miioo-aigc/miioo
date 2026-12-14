import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/api/ScriptDialogue.js', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replaceAll('export ', '');
function setup(requestJson, extra = {}) {
  const env = { requestJson, authFetchStream: async () => { throw new Error('未注入流'); },
    getAuthSessionGeneration: () => 1, assertAuthSessionGeneration() {}, apiListModels: async () => [],
    runProjectWrite: async (_scope, _input, execute) => execute({ requestId: 'stable' }, () => {}), ...extra };
  return new Function(...Object.keys(env), source + ';return {readScriptHistory,stopScriptDialogue,streamScriptDialogue};')(...Object.values(env));
}
test('历史使用真实序号翻页，过滤状态和工具，不伪造对话', async () => {
  const calls = []; const api = setup(async url => {
    calls.push(url);
    return calls.length === 1 ? { items: [{ seq: 2, role: 'user', text: '生成' }, { seq: 3, role: 'tool' }], hasMore: true, nextAfterSeq: 3 }
      : { items: [{ seq: 4, role: 'assistant', text: '正文', interrupted: true }], hasMore: false, nextAfterSeq: 4 };
  });
  const items = await api.readScriptHistory('c');
  assert.equal(items.length, 2); assert.equal(items[1].content, '正文'); assert.equal(items[1].status, 'interrupted');
  assert.match(calls[1], /afterSeq=3/);
});
test('历史损坏或游标不推进抛错，不能当作空历史', async () => {
  for (const value of [{}, { items: [], hasMore: true, nextAfterSeq: -1 }]) {
    await assert.rejects(setup(async () => value).readScriptHistory('c'));
  }
});
test('停止需查原回执确认，unknown 不谎报已停止', async () => {
  for (const status of ['cancelled', 'unknown']) {
    const calls = []; const api = setup(async (url, options) => {
      calls.push({ url, ...options });
      if (url.endsWith('/script')) return { conversationId: 'c' };
      if (url.endsWith('/cancel')) return { requested: true, requestId: 'original' };
      return { status };
    });
    if (status === 'unknown') await assert.rejects(api.stopScriptDialogue('p'));
    else assert.equal((await api.stopScriptDialogue('p')).status, 'interrupted');
    assert.equal(calls.at(-1).url, '/api/v1/conversations/c/requests/original');
  }
});
test('完成回执后独立采纳，使用原轮次及冻结修订，流在提交前建立', async () => {
  const calls = []; let connected = false, reads = 0;
  const api = setup(async (url, options) => {
    calls.push({ url, ...options });
    if (url.endsWith('/dialogue')) return { conversationId: 'c' };
    if (url.endsWith('/script')) return { revision: 7 };
    if (url.includes('/history?')) return { items: ++reads === 1 ? [] : [{ role: 'assistant', seq: 2, text: '已保存回复' }], hasMore: false };
    if (url.endsWith('/messages')) { assert.equal(connected, true); return { requestId: 'stable', status: 'completed' }; }
    if (url.endsWith('/adoptions')) return { applied: false, revision: 7, text: '旧正文' };
    throw new Error(url);
  }, { authFetchStream: async (_url, { signal }) => {
    connected = true;
    return new Response(new ReadableStream({ start(controller) {
      signal.addEventListener('abort', () => controller.close(), { once: true });
    } }), { headers: { 'Content-Type': 'text/event-stream' } });
  } });
  let result;
  const text = await api.streamScriptDialogue('p', { message: '讨论人物' }, { onEvent: event => { result = event; } });
  assert.equal(text, '已保存回复'); assert.equal(result.applied, false);
  const adoption = calls.find(call => call.url.endsWith('/adoptions'));
  assert.equal(adoption.body.turnRequestId, 'stable'); assert.equal(adoption.body.baseRevision, 7);
  assert.equal(calls.filter(call => call.url.endsWith('/messages')).length, 1);
});
