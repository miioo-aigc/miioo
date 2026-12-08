/** One account-scoped boundary for explicit server deletion, shared by every transport action. */
export function withDeletedSessionHandling(store, transport, { onExit = () => {}, notify = () => {}, refresh = () => {} } = {}) {
  if (!transport) return transport;
  const requests = new Map();
  return Object.fromEntries(Object.entries(transport).map(([name, value]) => [name, typeof value !== 'function' ? value : async (...args) => {
    const state = store.getState();
    const input = args[0] || {};
    if (input.requestId && input.sessionId) requests.set(input.requestId, input.sessionId);
    const sessionId = input.sessionId || input.destination?.sessionId || requests.get(input.requestId)
      || state.submissions[input.requestId]?.sessionId;
    try {
      return await value.apply(transport, args);
    } catch (error) {
      const current = store.getState();
      if (error.code === 'SESSION_DELETED' && current.ownerId === state.ownerId && current.epoch === state.epoch && sessionId) {
        error.definitiveRejection = true;
        if (!current.deletedSessions[sessionId]) {
          // Save the old scoped draft and close details before removing the active target.
          onExit(sessionId, current.activeSessionId === sessionId);
          store.removeSession(sessionId);
          notify('此会话已删除，已刷新会话列表');
          void Promise.resolve().then(refresh).catch(() => {});
        }
      }
      throw error;
    }
  }]));
}
