/** Contract boundary only. Bind verified HTTP functions later; no guessed endpoints. */
const fail = () => { throw new Error('会话接口响应结构无效'); };
const id = (value) => typeof value === 'string' && value ? value : fail();
const version = (value) => Number.isInteger(value) && value >= 0 ? value : fail();
const states = Object.freeze({ queued: 'pending', pending: 'pending', running: 'running', unknown: 'unknown',
  succeeded: 'done', done: 'done', failed: 'error', error: 'error', deleted: 'deleted' });
const state = (value) => Object.hasOwn(states, value) ? states[value] : fail();
export function normalizeConversationSession(raw) {
  if (!raw || typeof raw.title !== 'string') return fail();
  const date = raw.lastAcceptedAt ?? raw.last_submitted_at;
  if (typeof date !== 'string' || !Number.isFinite(Date.parse(date))) return fail();
  return { ...raw, id: id(raw.id), title: raw.title, revision: version(raw.revision ?? raw.version), lastAcceptedAt: date };
}
export function normalizeConversationTurn(raw, sessionId) {
  if (!raw || !Number.isInteger(raw.sequence) || raw.sequence < 1) return fail();
  const normalized = { ...raw, id: id(raw.id), sessionId: id(raw.sessionId ?? raw.session_id),
    revision: version(raw.revision ?? raw.version), sequence: raw.sequence, state: state(raw.state) };
  if (sessionId && normalized.sessionId !== sessionId) return fail();
  if (raw.cards !== undefined) {
    if (!Array.isArray(raw.cards)) return fail();
    normalized.cards = raw.cards.map((card) => {
      if (!card || !['image', 'video', 'audio'].includes(card.type)) return fail();
      const normalizedState = state(card.status);
      return { ...card, id: id(card.id), status: ['pending', 'running', 'unknown'].includes(normalizedState) ? 'loading' : normalizedState };
    });
  }
  return normalized;
}
export function normalizeConversationReceipt(raw, expected) {
  const requestId = id(raw?.requestId ?? raw?.client_request_id);
  if (requestId !== expected.requestId) return fail();
  const session = normalizeConversationSession(raw.session);
  if (expected.sessionId && session.id !== expected.sessionId) return fail();
  const turn = normalizeConversationTurn(raw.turn, session.id);
  // 轮次若携带原请求号，必须与外层回执一致，避免清除其他任务的待确认记录。
  for (const value of [raw.requestId, raw.client_request_id, turn.requestId, turn.client_request_id]) {
    if (value !== undefined && value !== requestId) return fail();
  }
  return { requestId, session, turn };
}
function page(raw, normalize) {
  if (!raw || !Array.isArray(raw.items)) return fail();
  const nextCursor = raw.nextCursor ?? raw.next_cursor ?? null;
  if (nextCursor !== null && typeof nextCursor !== 'string') return fail();
  if (raw.total !== undefined && (!Number.isInteger(raw.total) || raw.total < 0)) return fail();
  return { items: raw.items.map(normalize), nextCursor, ...(raw.total !== undefined ? { total: raw.total } : {}) };
}
/** api methods unwrap HTTP envelopes and use authFetch. Errors remain indeterminate
 * unless a verified rejection code explicitly says that no task was accepted. */
export function createConversationAdapter(api, { rejectionCodes = [] } = {}) {
  const call = async (name, args) => {
    if (typeof api?.[name] !== 'function') throw new Error('会话HTTP接口尚未绑定：' + name);
    try { return await api[name](args); } catch (source) {
      const error = new Error(source?.message || '会话请求失败', { cause: source });
      error.code = source?.code;
      // HTTP status alone cannot prove that a billable submission was rejected.
      error.definitiveRejection = name === 'submit' && rejectionCodes.includes(source?.code);
      throw error;
    }
  };
  return {
    listSessions: async (args) => page(await call('listSessions', args), normalizeConversationSession),
    listTurns: async (args) => page(await call('listTurns', args), (r) => normalizeConversationTurn(r, args.sessionId)),
    listActiveTurns: async (args) => page(await call('listActiveTurns', args), (r) => normalizeConversationTurn(r)),
    submit: async (args) => normalizeConversationReceipt(await call('submit', args), args),
    findSubmission: async (args) => {
      const raw = await call('findSubmission', args);
      return raw === null ? null : normalizeConversationReceipt(raw, args);
    },
    rename: async (args) => {
      const session = normalizeConversationSession(await call('rename', args));
      if (session.id !== args.sessionId) return fail();
      return session;
    },
    delete: (args) => call('delete', args),
  };
}
