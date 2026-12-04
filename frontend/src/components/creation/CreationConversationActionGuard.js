/** Discard asynchronous input actions when navigation, type or account has changed. */
export function createConversationActionGuard() {
  let generation = 0;
  return {
    invalidate() { generation += 1; },
    ticket() { const captured = generation; return () => captured === generation; },
  };
}
