/** DEV harness only. No network, uploads, billing or real generation calls. */
export function createSubmissionPreviewTransport({ storage, key, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }) {
  let data;
  try { data = JSON.parse(storage.getItem(key)); } catch { /* empty harness */ }
  data ||= { sessions: {}, turns: {}, receipts: {} };
  let scenario = 'success';
  const save = () => storage.setItem(key, JSON.stringify(data));
  const page = (items, cursor, limit = 10) => {
    const offset = Number(cursor || 0);
    return { items: items.slice(offset, offset + limit), nextCursor: offset + limit < items.length ? String(offset + limit) : null, total: items.length };
  };
  return {
    setScenario(value) { scenario = value; },
    async listSessions({ cursor, limit }) { return page(Object.values(data.sessions).sort((a, b) => b.lastSubmittedAt.localeCompare(a.lastSubmittedAt)), cursor, limit); },
    async listTurns({ sessionId, cursor, limit }) { return page(Object.values(data.turns[sessionId] || {}).sort((a, b) => a.sequence - b.sequence), cursor, limit); },
    async listActiveTurns() { return { items: [], nextCursor: null }; },
    async submit({ requestId, sessionId, mediaType, input }) {
      const selected = scenario;
      await wait(selected === 'slow' ? 8000 : 3000);
      if (selected === 'reject') throw Object.assign(new Error('本地模拟：请求明确未受理，输入已保留'), { definitiveRejection: true });
      if (data.receipts[requestId]) return data.receipts[requestId].receipt;
      const id = sessionId || 'local-session-' + requestId;
      const session = { id, title: data.sessions[id]?.title || input.prompt.slice(0, 24) || '本地验收对话',
        revision: (data.sessions[id]?.revision || 0) + 1, lastSubmittedAt: new Date().toISOString() };
      const turn = { id: 'local-turn-' + requestId, sessionId: id, revision: 1, sequence: Object.keys(data.turns[id] || {}).length + 1,
        state: 'done', label: ({ image: '图片生成', video: '视频生成', dubbing: '配音生成' })[mediaType],
        prompt: input.prompt, cards: [], model: input.model || '' };
      const receipt = { requestId, session, turn };
      data.sessions[id] = session;
      data.turns[id] = { ...data.turns[id], [turn.id]: turn };
      data.receipts[requestId] = { receipt, queryFailures: selected === 'query-error' ? 1 : 0, misses: selected === 'not-found' ? 1 : 0 };
      save();
      if (['lost', 'query-error', 'not-found'].includes(selected)) throw new Error('本地模拟：响应丢失，受理结果待确认');
      return receipt;
    },
    async findSubmission({ requestId }) {
      await wait(800);
      const record = data.receipts[requestId];
      if (!record) return null;
      if (record.queryFailures > 0) { record.queryFailures--; save(); throw new Error('本地模拟：查询失败，请再次查询'); }
      if (record.misses > 0) { record.misses--; save(); return null; }
      return record.receipt;
    },
    async rename({ sessionId, title }) {
      data.sessions[sessionId] = { ...data.sessions[sessionId], title, revision: data.sessions[sessionId].revision + 1 };
      save(); return data.sessions[sessionId];
    },
    async delete({ sessionId }) { delete data.sessions[sessionId]; delete data.turns[sessionId]; save(); },
  };
}
