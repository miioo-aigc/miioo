/** Explicitly invoked recovery pass. Backend pages include active rounds outside loaded history. */
export function createConversationRecovery(store, transport) {
  let running = null;
  let disposed = false;
  return {
    run() {
      if (disposed) return Promise.resolve(false);
      if (running) return running;
      const { ownerId, epoch } = store.getState();
      const current = () => !disposed && store.getState().ownerId === ownerId && store.getState().epoch === epoch;
      running = (async () => {
        if (!transport?.listActiveTurns) throw new Error('任务恢复接口尚未接入');
        let cursor = null;
        const visited = new Set();
        do {
          const result = await transport.listActiveTurns({ cursor });
          if (!current()) return false;
          if (!Array.isArray(result.items)) throw new Error('任务恢复数据无效');
          for (const turn of result.items) store.applyTurnSnapshot(turn, { ownerId, epoch, sessionId: turn.sessionId });
          cursor = result.nextCursor || null;
          if (cursor && visited.has(cursor)) throw new Error('任务恢复游标重复');
          visited.add(cursor);
        } while (cursor);
        return true;
      })().finally(() => { running = null; });
      return running;
    },
    dispose() { disposed = true; },
  };
}
