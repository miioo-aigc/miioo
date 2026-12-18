import { awaitingAudioHistory, needsConfirmation } from '../../api/CreationConversationAdapter.js';

/** 每次从已接收的轮次收集在途 ID，含上轮恢复发现和两次轮询之间刚提交的任务。 */
export function createConversationRecovery(store, transport) {
  let running = null;
  let disposed = false;
  let offset = 0;
  return {
    run() {
      if (disposed) return Promise.resolve(false);
      if (running) return running;
      const ticket = store.beginSnapshot();
      const { turns } = store.getState();
      const activeTurnIds = Object.values(turns).flatMap(session => Object.values(session)
        .filter(turn => needsConfirmation(turn) || turn.cards.some(awaitingAudioHistory)).map(turn => turn.id));
      // 超过 50 时轮换关注范围，避免为每组 ID 重读整条活动分页链。
      const watchTurnIds = [...activeTurnIds.slice(offset), ...activeTurnIds.slice(0, offset)].slice(0, 50);
      running = (async () => {
        let cursor = null;
        const visited = new Set();
        do {
          const result = await transport.listActiveTurns({ cursor, watchTurnIds });
          const current = store.getState();
          if (disposed || current.ownerId !== ticket.ownerId || current.epoch !== ticket.epoch) return false;
          for (const turn of result.items) store.applyTurnSnapshot(turn, { ...ticket, sessionId: turn.sessionId });
          cursor = result.nextCursor;
          if (cursor && visited.has(cursor)) throw new Error('任务恢复游标重复');
          visited.add(cursor);
        } while (cursor);
        offset = activeTurnIds.length > 50 ? (offset + 50) % activeTurnIds.length : 0;
        return true;
      })().finally(() => { running = null; });
      return running;
    },
    dispose() { disposed = true; },
  };
}
