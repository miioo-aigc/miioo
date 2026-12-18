import { needsConfirmation } from '../../api/CreationConversationAdapter.js';

/** Server mutations are injected; local checks never replace authoritative server validation. */
export function createConversationManagement(store, transport, { notify = () => {}, refresh = () => {} } = {}) {
  const pending = new Set();
  const valid = (ownerId, epoch) => store.getState().ownerId === ownerId && store.getState().epoch === epoch;
  async function mutate(kind, session, title) {
    if (pending.has(session.id)) return false;
    if (kind === 'rename' && !title?.trim()) throw new Error('请输入对话名称');
    const state = store.getState();
    if (state.deletedSessions[session.id]) { notify('此会话已删除'); refresh(); return false; }
    if (kind === 'delete' && (Object.values(state.turns[session.id] || {}).some(needsConfirmation)
      || Object.values(state.submissions).some((submission) => submission.sessionId === session.id && ['submitting', 'unknown'].includes(submission.state)))) {
      throw new Error('此会话有未完成或待确认任务，暂时无法删除');
    }
    if (typeof transport?.[kind] !== 'function') throw new Error('会话管理接口尚未接入');
    pending.add(session.id);
    try {
      const response = await transport[kind]({ sessionId: session.id, title: title?.trim() });
      if (!valid(state.ownerId, state.epoch)) return false;
      if (kind === 'rename') store.renameSession(response);
      else store.removeSession(session.id);
      return true;
    } catch (error) {
      if (!valid(state.ownerId, state.epoch)) return false;
      if (error.code === 'SESSION_DELETED' && !store.getState().deletedSessions[session.id]) { store.removeSession(session.id); notify('此会话已删除'); refresh(); }
      throw error;
    } finally { pending.delete(session.id); }
  }
  return { rename: (session, title) => mutate('rename', session, title), delete: (session) => mutate('delete', session),
    isPending: (id) => pending.has(id),
    canCreate: ({ total, maxSessions = 100 }) => Number.isFinite(total) && total < maxSessions };
}

/** Same-origin tabs only exchange invalidation IDs; authoritative state is re-read. */
export function subscribeConversationInvalidation(ownerId, onInvalidate) {
  if (typeof BroadcastChannel === 'undefined') return { publish() {}, dispose() {} };
  const channel = new BroadcastChannel(JSON.stringify(['creation-conversations-v1', String(ownerId)]));
  channel.onmessage = ({ data }) => {
    if (data?.type === 'changed' && typeof data.sessionId === 'string') onInvalidate(data.sessionId);
  };
  return { publish(sessionId) { channel.postMessage({ type: 'changed', sessionId }); }, dispose() { channel.close(); } };
}
