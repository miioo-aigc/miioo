import { createStore } from 'zustand/vanilla';
import { isGenerating } from '../api/CreationConversationAdapter.js';

/** 每个账号独立实例。请求按发起顺序合并，重置后旧账号的回执失效。 */
const page = () => ({ ids: [], cursor: null, initialized: false, loading: false, error: null });
const initial = (ownerId, epoch = 0) => ({
  ownerId, epoch, activeSessionId: null, sessions: {}, sessionPage: page(),
  turns: {}, turnPages: {}, submissions: {}, deletedSessions: {},
});
const mergeSessions = (records, items, fromReceipt = false) => {
  const next = { ...records };
  for (const item of items) {
    const previous = next[item.id];
    if (!previous || previous.lastAcceptedAt <= item.lastAcceptedAt) {
      // 生成回执可能早于最近一次重命名，即使它也带有手动命名标记。
      const keepTitle = previous?.titleCustomized && (fromReceipt || !item.titleCustomized);
      next[item.id] = keepTitle ? { ...item, title: previous.title, titleCustomized: true } : item;
    }
  }
  return next;
};
const unique = (ids) => [...new Set(ids)];
const byAccepted = (records, ids) => [...ids].sort((a, b) =>
  String(records[b].lastAcceptedAt).localeCompare(String(records[a].lastAcceptedAt)) || b.localeCompare(a));
const bySequence = (records, ids) => [...ids].sort((a, b) => records[a].sequence - records[b].sequence);

export function createCreationConversationStore(ownerId) {
  const store = createStore(() => initial(String(ownerId)));
  let serial = 0;
  let mutation = 0;
  const reads = new Map();
  const snapshots = new Map();
  const removedTurns = new Set();
  function mergeTurns(records, items, order) {
    const next = { ...records };
    for (const item of items) {
      const previous = next[item.id];
      if (previous && snapshots.get(item.id) > order) continue;
      if (previous && ['completed', 'ready', 'cancelled', 'deleted'].includes(previous.state) && isGenerating(item.state)) continue;
      snapshots.set(item.id, order);
      next[item.id] = item;
    }
    return next;
  }
  const validAccount = (ticket) => ticket.ownerId === store.getState().ownerId && ticket.epoch === store.getState().epoch;
  const validRead = (ticket) => validAccount(ticket) && reads.get(ticket.key) === ticket
    && (!ticket.sessionId || !store.getState().deletedSessions[ticket.sessionId]);
  const updatePage = (state, sessionId, patch) => sessionId
    ? { turnPages: { ...state.turnPages, [sessionId]: { ...(state.turnPages[sessionId] || page()), ...patch } } }
    : { sessionPage: { ...state.sessionPage, ...patch } };

  return Object.assign(store, {
    beginSnapshot(sessionId) {
      const { ownerId, epoch } = store.getState();
      return { ownerId, epoch, sessionId, serial: ++serial };
    },
    applyTurnSnapshot(turn, ticket) {
      if (removedTurns.has(turn.id)) return false;
      if (!validAccount(ticket) || store.getState().deletedSessions[ticket.sessionId]) return false;
      if (turn.sessionId !== ticket.sessionId) throw new Error('轮次快照归属无效');
      const state = store.getState();
      const records = mergeTurns(state.turns[ticket.sessionId], [turn], ticket.serial ?? ++serial);
      const previous = state.turnPages[ticket.sessionId] || page();
      store.setState({ turns: { ...state.turns, [ticket.sessionId]: records }, turnPages: { ...state.turnPages, [ticket.sessionId]: { ...previous, ids: bySequence(records, unique([...previous.ids, turn.id])) } } });
      return true;
    },
    reset(nextOwnerId) {
      reads.clear(); snapshots.clear(); removedTurns.clear();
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
      const state = store.getState();
      // A list response started before accept/rename/delete cannot overwrite those mutations.
      // Keep cached content and retry from the same cursor rather than swallowing a page.
      if (!ticket.sessionId && ticket.mutation !== mutation) {
        reads.delete(ticket.key);
        store.setState(updatePage(state, null, { loading: false }));
        return false;
      }
      reads.delete(ticket.key);
      if (ticket.sessionId) {
        items = items.filter(item => !removedTurns.has(item.id));
        const records = mergeTurns(state.turns[ticket.sessionId], items, ticket.serial);
        const previous = state.turnPages[ticket.sessionId] || page();
        // Keep accepted/live rounds even when a recent-page refresh overlaps a submission.
        const ids = bySequence(records, unique([...previous.ids, ...items.map((item) => item.id)]));
        store.setState({ turns: { ...state.turns, [ticket.sessionId]: records },
          ...updatePage(state, ticket.sessionId, { ids, cursor: nextCursor, loading: false, initialized: true, error: null }) });
      } else {
        const visible = items.filter((item) => !state.deletedSessions[item.id]);
        const records = mergeSessions(state.sessions, visible);
        const ids = byAccepted(records, unique([...(ticket.append ? state.sessionPage.ids : []), ...visible.map((item) => item.id)]));
        store.setState({ sessions: records, ...updatePage(state, null,
          { ids, cursor: nextCursor, loading: false, initialized: true, error: null,
            total }) });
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
      if (!state.sessions[session.id] || state.deletedSessions[session.id]) return false;
      mutation += 1;
      store.setState({ sessions: { ...state.sessions, [session.id]: { ...state.sessions[session.id], title: session.title, titleCustomized: true } } });
      return true;
    },
    removeTurn(ticket, turnId, session) {
      const state = store.getState();
      const id = ticket.sessionId;
      if (!validAccount(ticket) || session.id !== id || !state.turns[id]?.[turnId]) return false;
      mutation += 1;
      removedTurns.add(turnId);
      snapshots.delete(turnId);
      const records = { ...state.turns[id] };
      delete records[turnId];
      store.setState({ turns: { ...state.turns, [id]: records },
        sessions: mergeSessions(state.sessions, [session], true),
        ...updatePage(state, id, { ids: state.turnPages[id].ids.filter(key => key !== turnId) }) });
      return true;
    },
    removeSession(sessionId) {
      const state = store.getState();
      mutation += 1;
      const sessions = { ...state.sessions };
      const turns = { ...state.turns };
      const turnPages = { ...state.turnPages };
      for (const turnId of Object.keys(turns[sessionId] || {})) snapshots.delete(turnId);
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
      const ticket = Object.freeze({ ownerId: state.ownerId, epoch: state.epoch, requestId, sessionKey, sessionId, mediaType, serial: ++serial });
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
        { ...previous, state: stateName, error: stateName === 'unknown' ? '结果待确认，请查询原请求，勿重复提交' : error?.message } } });
      return true;
    },
    acceptSubmission(ticket, { requestId, session, turn }) {
      if (!validAccount(ticket)) return false;
      const state = store.getState();
      const previous = state.submissions[ticket.requestId];
      if (!previous || state.deletedSessions[session.id] || removedTurns.has(turn.id)) return false;
      if (requestId !== ticket.requestId || (ticket.sessionId && session.id !== ticket.sessionId)) {
        throw new Error('提交回执与原请求不一致');
      }
      if (previous.state === 'accepted') return previous.turnId === turn.id && previous.acceptedSessionId === session.id;
      // A definitive rejection cannot later become an accepted local request.
      if (previous.state === 'rejected') return false;
      mutation += 1;
      const sessions = mergeSessions(state.sessions, [session], true);
      const turns = mergeTurns(state.turns[session.id], [turn], ticket.serial);
      const previousPage = state.turnPages[session.id] || page();
      store.setState({ sessions, turns: { ...state.turns, [session.id]: turns },
        sessionPage: { ...state.sessionPage, ids: byAccepted(sessions, unique([...state.sessionPage.ids, session.id])), total: state.sessionPage.total == null || ticket.sessionId || state.sessions[session.id] ? state.sessionPage.total : state.sessionPage.total + 1 },
        turnPages: { ...state.turnPages, [session.id]: { ...previousPage, ids: bySequence(turns, unique([...previousPage.ids, turn.id])) } },
        submissions: { ...state.submissions, [requestId]: { ...previous, input: undefined, state: 'accepted',
          acceptedSessionId: session.id, turnId: turn.id, error: null } } });
      // Never change selection here: the user may now be in a different conversation.
      return true;
    },
  });
}
