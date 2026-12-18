import { isGenerating } from '../../api/CreationConversationAdapter.js';

/** 操作始终绑定服务端原槽位，删除、恢复和停止只应用读回的轮次。 */
export function createConversationOutputActions(store, transport, { onDownload } = {}) {
  const pending = new Set();
  async function perform(kind, card, destination) {
    const { sessionId, turnId, slotIndex, outputId } = destination;
    const state = store.getState();
    const turn = state.turns[sessionId]?.[turnId];
    const slot = turn?.cards[slotIndex];
    if (kind === 'stopDubbing') {
      if (turn?.mediaType !== 'audio' || !isGenerating(turn.state)) return false;
    } else if (!slot || slot.id !== outputId || slot.status === 'deleted') {
      throw new Error('此结果已变化，请刷新后重试');
    }
    if (kind === 'recover') {
      if (slot.status !== 'materialization_failed' || !slot.recoverable) return false;
    } else if (kind !== 'stopDubbing' && !slot.historyId) {
      throw new Error('此结果尚未登记到生成历史');
    }
    if (kind === 'download' && !onDownload) throw new Error('下载保存尚未接入');
    const key = JSON.stringify([kind, turnId, kind === 'recover' ? turn.taskId : outputId]);
    if (pending.has(key)) return false;
    pending.add(key);
    const ticket = store.beginSnapshot(sessionId);
    try {
      const result = await transport[kind]({ sessionId, turnId, taskId: turn.taskId, mediaType: turn.mediaType, historyId: slot?.historyId });
      const current = store.getState();
      if (current.ownerId !== ticket.ownerId || current.epoch !== ticket.epoch || current.deletedSessions[sessionId]) return false;
      if (kind === 'download') onDownload(result, card);
      else if (kind !== 'saveToAsset') store.applyTurnSnapshot(result, ticket);
      return true;
    } finally { pending.delete(key); }
  }
  return {
    saveToAsset: (card, target) => perform('saveToAsset', card, target),
    delete: (card, target) => perform('deleteOutput', card, target),
    download: (card, target) => perform('download', card, target),
    recover: (card, target) => perform('recover', card, target),
    stopDubbing: (card, target) => perform('stopDubbing', card, target),
  };
}
