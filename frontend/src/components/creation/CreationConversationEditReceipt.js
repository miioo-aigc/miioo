/** Validate edit destination before committing any result into conversation state. */
export function applyConversationEditReceipt(store, response, destination, account) {
  const now = store.getState();
  if (account.ownerId !== now.ownerId || account.epoch !== now.epoch || now.deletedSessions[destination.sessionId]) return null;
  if (!response?.turn || response.turn.id === destination.turnId || response.turn.sessionId !== destination.sessionId || !response.image) throw new Error('编辑回执缺少独立轮次或结果');
  if (!store.applyTurnSnapshot(response.turn, { ...account, sessionId: destination.sessionId })) return null;
  return response.image;
}
