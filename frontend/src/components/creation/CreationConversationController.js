import { createMediaEditAction } from './CreationMediaEditAction.js';
import { acceptCreationDraftScope } from './CreationDraftStorage.js';
import { rememberDubbing } from '../../utils/dubbingAnnotations.js';

/**
 * Transport-injected orchestration for the new conversation contract.
 * No default transport: old Shot endpoints cannot satisfy atomic submission or recovery.
 * API adapter must normalize envelopes before calling this controller.
 * Accepted receipts migrate scoped drafts, then notify the host to synchronize its editor
 * and selection. The host compares the original scope and draft revision.
 */
export function createCreationConversationController(store, transport, { journal, onAccepted, editStorage, onEditChange, getEditSignal, onResume, wait } = {}) {
  const method = (name) => {
    if (typeof transport?.[name] !== 'function') throw new Error(`会话接口尚未接入：${name}`);
    return transport[name].bind(transport);
  };
  const current = (ticket) => {
    const state = store.getState();
    return state.ownerId === ticket.ownerId && state.epoch === ticket.epoch;
  };
  const edit = createMediaEditAction({ ownerId: store.getState().ownerId, transport, storage: editStorage, onChange: onEditChange, onResume, wait });
  const loads = new Map();
  const refreshes = new Map();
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
      const applied = store.completeRead(ticket, result);
      // 首轮受理或管理操作与旧分页重叠时，只重新读取被作废的那一页。
      if (!applied && !sessionId && current(ticket) && !abort.signal.aborted) return load(null, append);
      return applied;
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
        const receipt = await query({ requestId: ticket.requestId, sessionId: ticket.sessionId });
        // An inconclusive lookup is still unknown, never an invitation to resubmit.
        if (!receipt) return null;
        return await accepted(ticket, receipt);
      } catch (error) {
        const deleted = error.code === 'SESSION_DELETED';
        store.settleSubmission(ticket, deleted ? 'rejected' : 'unknown', error);
        if (deleted && current(ticket)) journal?.remove(ticket.requestId);
        return null;
      } finally { lookups.delete(ticket.requestId); }
    })();
    lookups.set(ticket.requestId, promise);
    return promise;
  }

  async function submit(input) {
    const send = method('submit');
    const pending = Object.values(store.getState().submissions).some(item => item.sessionKey === input.sessionKey
      && (item.state === 'unknown' || (!input.sessionId && item.state === 'submitting')));
    if (pending) throw new Error('此对话有待确认的提交，请先查询原请求');
    const ticket = store.beginSubmission(input);
    submissions.set(ticket.requestId, ticket);
    // 直传与版本查询不计费。仅在即将提交轮次时登记查回日志。
    let body = store.getState().submissions[ticket.requestId].input;
    const displayPrompt = body.displayPrompt;
    try {
      if (transport.prepareSubmission) body = await transport.prepareSubmission({ mediaType: ticket.mediaType, input: body });
      if (!current(ticket) || store.getState().deletedSessions[ticket.sessionId]) return null;
      journal?.save(ticket, input.draftContext);
    } catch (error) {
      store.settleSubmission(ticket, 'rejected', error);
      return null;
    }
    const { requestId, sessionId, mediaType } = ticket;
    if (mediaType === 'dubbing' && displayPrompt) rememberDubbing([requestId], displayPrompt);
    let receipt;
    try {
      receipt = await send({ requestId, sessionId, mediaType, input: body });
    } catch (error) {
      // Only an explicit server rejection is definitive. A lost response might be billed.
      const rejected = error.definitiveRejection === true;
      if (rejected && current(ticket) && error.code === 'SESSION_LIMIT_REACHED') {
        store.setState({ sessionPage: { ...store.getState().sessionPage, total: 100 } });
        error.message = '会话已达100个上限，请删除不需要的会话，或选择已有会话继续创作';
      }
      store.settleSubmission(ticket, rejected ? 'rejected' : 'unknown', error);
      if (current(ticket) && rejected) journal?.remove(ticket.requestId);
      return null;
    }
    return accepted(ticket, receipt);
  }

  return {
    submitEdit(card, { sessionId, turnId, slotIndex, outputId }, options) {
      const ticket = store.beginSnapshot(sessionId);
      const editSignal = getEditSignal?.();
      const slot = store.getState().turns[sessionId]?.[turnId]?.cards[slotIndex];
      if (!slot || slot.id !== outputId || slot.assetId !== card.assetId || slot.status !== 'ready' || !slot.historyId) {
        return Promise.reject(new Error('来源素材已变化，请重新打开'));
      }
      const source = { type: 'creation_turn', turnId, cardIndex: slot.index, assetId: slot.assetId };
      return edit({ sessionId, source, mediaType: slot.type, options,
        isCurrent: () => !editSignal?.aborted && current(ticket) && !store.getState().deletedSessions[sessionId],
        onTurn: turn => store.applyTurnSnapshot(turn, store.beginSnapshot(sessionId)) });
    },
    setOnAccepted(callback) { onAccepted = callback; },
    loadSessions: ({ append = false } = {}) => load(null, append),
    loadTurns: (sessionId, { append = false } = {}) => load(sessionId, append),
    refreshLoadedTurns(sessionId) {
      if (refreshes.has(sessionId)) return refreshes.get(sessionId);
      const { turns } = store.getState();
      const remaining = new Set(Object.keys(turns[sessionId] || {}));
      if (!remaining.size) return Promise.resolve(false);
      const ticket = store.beginSnapshot(sessionId);
      const abort = new AbortController();
      loads.set(ticket, abort);
      const promise = (async () => {
        let cursor = null;
        const visited = new Set();
        do {
          const result = await method('listTurns')({ sessionId, cursor, limit: 50, signal: abort.signal });
          if (!current(ticket) || abort.signal.aborted || store.getState().deletedSessions[sessionId]) return false;
          for (const turn of result.items) {
            if (remaining.has(turn.id)) store.applyTurnSnapshot(turn, ticket);
            remaining.delete(turn.id);
          }
          cursor = result.nextCursor;
          if (cursor && visited.has(cursor)) throw new Error('会话刷新游标重复');
          visited.add(cursor);
        } while (cursor && remaining.size);
        return true;
      })().finally(() => { loads.delete(ticket); refreshes.delete(sessionId); });
      refreshes.set(sessionId, promise);
      return promise;
    },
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
    submit,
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
