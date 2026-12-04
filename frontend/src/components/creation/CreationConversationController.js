import { acceptCreationDraftScope } from './CreationDraftStorage.js';

/**
 * Transport-injected orchestration for the new conversation contract.
 * No default transport: old Shot endpoints cannot satisfy atomic submission or recovery.
 * API adapter must normalize envelopes before calling this controller.
 * Accepted receipts migrate scoped drafts, then notify the host to synchronize its editor
 * and selection. The host compares the original scope and draft revision.
 */
export function createCreationConversationController(store, transport, { journal, onAccepted } = {}) {
  const method = (name) => {
    if (typeof transport?.[name] !== 'function') throw new Error(`会话接口尚未接入：${name}`);
    return transport[name].bind(transport);
  };
  const current = (ticket) => {
    const state = store.getState();
    return state.ownerId === ticket.ownerId && state.epoch === ticket.epoch;
  };
  const loads = new Map();
  const submissions = new Map();
  const lookups = new Map();

  async function load(sessionId, append) {
    const read = method(sessionId ? 'listTurns' : 'listSessions');
    const ticket = store.beginRead(sessionId, append);
    if (!ticket) return false;
    const abort = new AbortController();
    loads.set(ticket, abort);
    try {
      const result = await read({ sessionId, cursor: ticket.cursor, limit: ticket.limit, signal: abort.signal });
      return store.completeRead(ticket, result);
    } catch (error) {
      store.failRead(ticket, error);
      return false;
    } finally { loads.delete(ticket); }
  }

  async function accepted(ticket, receipt) {
    if (!store.acceptSubmission(ticket, receipt)) return null;
    const submission = store.getState().submissions[ticket.requestId];
    if (submission?.draftContext) {
      await acceptCreationDraftScope({ ownerId: ticket.ownerId, fromKey: submission.draftContext.sessionKey,
        toKey: receipt.session.id, mediaType: ticket.mediaType,
        submittedRevision: submission.draftContext.revision, isCurrent: () => current(ticket) });
    }
    if (current(ticket)) {
      journal?.remove(ticket.requestId);
      onAccepted?.(ticket, receipt);
    }
    return current(ticket) ? receipt : null;
  }

  async function lookup(ticket) {
    if (!current(ticket)) return null;
    const pending = store.getState().submissions[ticket.requestId];
    if (!pending || pending.state !== 'unknown') return null;
    const query = method('findSubmission');
    if (lookups.has(ticket.requestId)) return lookups.get(ticket.requestId);
    const promise = (async () => {
      try {
        const receipt = await query({ requestId: ticket.requestId });
        // An inconclusive lookup is still unknown, never an invitation to resubmit.
        if (!receipt) return null;
        return await accepted(ticket, receipt);
      } catch (error) {
        store.settleSubmission(ticket, 'unknown', error);
        return null;
      } finally { lookups.delete(ticket.requestId); }
    })();
    lookups.set(ticket.requestId, promise);
    return promise;
  }

  return {
    setOnAccepted(callback) { onAccepted = callback; },
    loadSessions: ({ append = false } = {}) => load(null, append),
    loadTurns: (sessionId, { append = false } = {}) => load(sessionId, append),
    async resumePendingSubmissions() {
      const identity = store.getState();
      const results = [];
      for (const record of journal?.read() || []) {
        if (store.getState().epoch !== identity.epoch || store.getState().ownerId !== identity.ownerId) break;
        if (store.getState().ownerId !== record.ownerId) continue;
        if (!store.getState().submissions[record.requestId]) {
          const ticket = store.beginSubmission({ ...record, input: {} });
          submissions.set(ticket.requestId, ticket);
          store.settleSubmission(ticket, 'unknown');
        }
        if (store.getState().submissions[record.requestId]?.state === 'accepted') {
          const saved = store.getState().submissions[record.requestId];
          const state = store.getState();
          await accepted(submissions.get(record.requestId), { requestId: record.requestId,
            session: state.sessions[saved.acceptedSessionId], turn: state.turns[saved.acceptedSessionId]?.[saved.turnId] });
          continue;
        }
        const ticket = submissions.get(record.requestId);
        if (ticket) results.push(await lookup(ticket));
      }
      return results;
    },
    async submit(input) {
      const send = method('submit');
      const ticket = store.beginSubmission(input);
      submissions.set(ticket.requestId, ticket);
      try { journal?.save(ticket, input.draftContext); } catch (error) {
        store.settleSubmission(ticket, 'rejected', error);
        return null;
      }
      try {
        const payload = { ...input }; delete payload.draftContext;
        const receipt = await send({ ...payload, input: store.getState().submissions[ticket.requestId].input });
        return await accepted(ticket, receipt);
      } catch (error) {
        // Only an explicit server rejection is definitive. A lost response might be billed.
        store.settleSubmission(ticket, error.definitiveRejection === true ? 'rejected' : 'unknown', error);
        if (current(ticket) && error.definitiveRejection === true) journal?.remove(ticket.requestId);
        return null;
      }
    },
    lookupSubmission(requestId) {
      const ticket = submissions.get(requestId);
      if (!ticket) throw new Error('当前账号没有此待确认请求');
      return lookup(ticket);
    },
    dispose() {
      for (const [ticket, abort] of loads) {
        abort.abort();
        store.failRead(ticket, new Error('会话读取已结束'));
      }
      loads.clear(); submissions.clear(); lookups.clear();
      // Account epoch also revokes in-flight submission/lookup callbacks.
      store.reset(store.getState().ownerId);
    },
  };
}
