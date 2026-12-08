import { createStore } from 'zustand/vanilla';

/**
 * Conversation-only state. Does not read or mutate the legacy generation history store.
 * Internal normalized records (not a backend contract): IDs are strings, revision is a
 * monotonic server revision (required for turn snapshots), turns have sessionId and sequence.
 * A store belongs to one mounted account; reset revokes every outstanding ticket.
 */
const page = () => ({ ids: [], cursor: null, initialized: false, loading: false, error: null });
const initial = (ownerId, epoch = 0) => ({
  ownerId, epoch, activeSessionId: null, sessions: {}, sessionPage: page(),
  turns: {}, turnPages: {}, submissions: {}, deletedSessions: {},
});
const newer = (previous, incoming) => !previous || (
  previous.revision != null
    ? incoming.revision != null && incoming.revision >= previous.revision : true
);
const merge = (records, items) => {
  const next = { ...records };
  for (const item of items) if (newer(next[item.id], item)) next[item.id] = { ...next[item.id], ...item };
  return next;
};
const unique = (ids) => [...new Set(ids)];
const byAccepted = (records, ids) => [...ids].sort((a, b) =>
  String(records[b]?.lastAcceptedAt || '').localeCompare(String(records[a]?.lastAcceptedAt || '')));
const bySequence = (records, ids) => [...ids].sort((a, b) => records[a].sequence - records[b].sequence);

export function createCreationConversationStore(ownerId) {
  const store = createStore(() => initial(String(ownerId)));
  let serial = 0;
  let mutation = 0;
  const reads = new Map();
  const validAccount = (ticket) => ticket.ownerId === store.getState().ownerId && ticket.epoch === store.getState().epoch;
  const validRead = (ticket) => validAccount(ticket) && reads.get(ticket.key) === ticket
    && (!ticket.sessionId || !store.getState().deletedSessions[ticket.sessionId]);
  const updatePage = (state, sessionId, patch) => sessionId
    ? { turnPages: { ...state.turnPages, [sessionId]: { ...(state.turnPages[sessionId] || page()), ...patch } } }
    : { sessionPage: { ...state.sessionPage, ...patch } };

  return Object.assign(store, {
    applyTurnSnapshot(turn, ticket) {
      if (!validAccount(ticket) || store.getState().deletedSessions[ticket.sessionId]) return false;
      if (!turn?.id || turn.sessionId !== ticket.sessionId || !Number.isFinite(turn.revision) || !Number.isFinite(turn.sequence)) throw new Error('轮次快照归属或版本无效');
      const state = store.getState();
      const records = merge(state.turns[ticket.sessionId] || {}, [turn]);
      const previous = state.turnPages[ticket.sessionId] || page();
      store.setState({ turns: { ...state.turns, [ticket.sessionId]: records }, turnPages: { ...state.turnPages, [ticket.sessionId]: { ...previous, ids: bySequence(records, unique([...previous.ids, turn.id])) } } });
      return true;
    },
    reset(nextOwnerId) {
      reads.clear();
      mutation += 1;
      store.setState(initial(String(nextOwnerId), store.getState().epoch + 1), true);
    },
    selectSession(sessionId) {
      if (sessionId && store.getState().deletedSessions[sessionId]) return false;
      store.setState({ activeSessionId: sessionId });
      return true;
    },
    beginRead(sessionId = null, append = false) {
      const state = store.getState();
      if (sessionId && state.deletedSessions[sessionId]) return null;
      const current = sessionId ? state.turnPages[sessionId] || page() : state.sessionPage;
      // One pagination chain per resource; retries replace failed tickets.
      if (current.loading || (append && (!current.initialized || !current.cursor))) return null;
      const ticket = Object.freeze({ ownerId: state.ownerId, epoch: state.epoch,
        key: sessionId ? JSON.stringify(['turns', sessionId]) : 'sessions',
        sessionId, append, cursor: append ? current.cursor : null,
        limit: !sessionId && !append ? 20 : 10, serial: ++serial, mutation });
      reads.set(ticket.key, ticket);
      store.setState(updatePage(state, sessionId, { loading: true, error: null }));
      return ticket;
    },
    completeRead(ticket, { items, nextCursor = null, total }) {
      if (!validRead(ticket)) return false;
      if (!Array.isArray(items) || items.some((item) => !item?.id || (ticket.sessionId &&
        (item.sessionId !== ticket.sessionId || !Number.isFinite(item.sequence) || !Number.isFinite(item.revision))))) {
        throw new Error('会话分页数据不符合内部约定');
      }
      const state = store.getState();
      // A list response started before accept/rename/delete cannot overwrite those mutations.
      // Keep cached content and retry from the same cursor rather than swallowing a page.
      if (!ticket.sessionId && ticket.mutation !== mutation) {
        reads.delete(ticket.key);
        store.setState(updatePage(state, null, { loading: false, error: '对话列表已更新，请重新加载' }));
        return false;
      }
      reads.delete(ticket.key);
      if (ticket.sessionId) {
        const records = merge(state.turns[ticket.sessionId] || {}, items);
        const previous = state.turnPages[ticket.sessionId] || page();
        // Keep accepted/live rounds even when a recent-page refresh overlaps a submission.
        const ids = bySequence(records, unique([...previous.ids, ...items.map((item) => item.id)]));
        store.setState({ turns: { ...state.turns, [ticket.sessionId]: records },
          ...updatePage(state, ticket.sessionId, { ids, cursor: nextCursor, loading: false, initialized: true, error: null }) });
      } else {
        const visible = items.filter((item) => !state.deletedSessions[item.id]);
        const records = merge(state.sessions, visible);
        const ids = byAccepted(records, unique([...(ticket.append ? state.sessionPage.ids : []), ...visible.map((item) => item.id)]));
        store.setState({ sessions: records, ...updatePage(state, null,
          { ids, cursor: nextCursor, loading: false, initialized: true, error: null,
            total: Number.isInteger(total) && total >= 0 ? total : ticket.append ? state.sessionPage.total : undefined }) });
      }
      return true;
    },
    failRead(ticket, error) {
      if (!validRead(ticket)) return false;
      reads.delete(ticket.key);
      store.setState(updatePage(store.getState(), ticket.sessionId, { loading: false, error: error.message || String(error) }));
      return true;
    },
    renameSession(session) {
      const state = store.getState();
      if (!state.sessions[session.id] || state.deletedSessions[session.id] || !newer(state.sessions[session.id], session)) return false;
      mutation += 1;
      store.setState({ sessions: merge(state.sessions, [session]) });
      return true;
    },
    removeSession(sessionId) {
      const state = store.getState();
      mutation += 1;
      const sessions = { ...state.sessions };
      const turns = { ...state.turns };
      const turnPages = { ...state.turnPages };
      delete sessions[sessionId]; delete turns[sessionId]; delete turnPages[sessionId];
      store.setState({ sessions, turns, turnPages,
        activeSessionId: state.activeSessionId === sessionId ? null : state.activeSessionId,
        sessionPage: { ...state.sessionPage, ids: state.sessionPage.ids.filter((id) => id !== sessionId), total: undefined },
        deletedSessions: { ...state.deletedSessions, [sessionId]: true } });
    },
    beginSubmission({ requestId, sessionKey, sessionId = null, mediaType, input, draftContext }) {
      const state = store.getState();
      if (!requestId || !sessionKey || !['image', 'video', 'dubbing'].includes(mediaType)) throw new Error('提交信息不完整');
      if (sessionId && state.deletedSessions[sessionId]) throw new Error('此会话已删除');
      if (state.submissions[requestId]) throw new Error('此请求已登记，请查询原请求');
      const ticket = Object.freeze({ ownerId: state.ownerId, epoch: state.epoch, requestId, sessionKey, sessionId, mediaType });
      store.setState({ submissions: { ...state.submissions, [requestId]:
        { ...ticket, draftContext: draftContext ? { ...draftContext } : null, input: structuredClone(input), state: 'submitting', error: null } } });
      return ticket;
    },
    settleSubmission(ticket, stateName, error) {
      if (!validAccount(ticket)) return false;
      const state = store.getState();
      const previous = state.submissions[ticket.requestId];
      if (!previous || ['accepted', 'rejected'].includes(previous.state)) return false;
      if (!['unknown', 'rejected'].includes(stateName)) throw new Error('无效提交状态');
      store.setState({ submissions: { ...state.submissions, [ticket.requestId]:
        { ...previous, state: stateName, error: error?.message || null } } });
      return true;
    },
    acceptSubmission(ticket, { requestId, session, turn }) {
      if (!validAccount(ticket)) return false;
      const state = store.getState();
      const previous = state.submissions[ticket.requestId];
      if (!previous || state.deletedSessions[session?.id]) return false;
      if (requestId !== ticket.requestId || !session?.id || !turn?.id || turn.sessionId !== session.id
        || (ticket.sessionId && session.id !== ticket.sessionId) || !Number.isFinite(turn.sequence) || !Number.isFinite(turn.revision)) {
        throw new Error('提交回执与原请求不一致');
      }
      if (previous.state === 'accepted') return previous.turnId === turn.id && previous.acceptedSessionId === session.id;
      // A definitive rejection cannot later become an accepted local request.
      if (previous.state === 'rejected') return false;
      mutation += 1;
      const sessions = merge(state.sessions, [session]);
      const turns = merge(state.turns[session.id] || {}, [turn]);
      const previousPage = state.turnPages[session.id] || page();
      store.setState({ sessions, turns: { ...state.turns, [session.id]: turns },
        sessionPage: { ...state.sessionPage, ids: byAccepted(sessions, unique([...state.sessionPage.ids, session.id])), total: state.sessions[session.id] ? state.sessionPage.total : undefined },
        turnPages: { ...state.turnPages, [session.id]: { ...previousPage, ids: bySequence(turns, unique([...previousPage.ids, turn.id])) } },
        submissions: { ...state.submissions, [requestId]: { ...previous, state: 'accepted',
          acceptedSessionId: session.id, turnId: turn.id, error: null } } });
      // Never change selection here: the user may now be in a different conversation.
      return true;
    },
  });
}
