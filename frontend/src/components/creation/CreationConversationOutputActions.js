/** All output writes are confirmed server turn snapshots, never optimistic array edits. */
export function createConversationOutputActions(store, transport, { onDownload } = {}) {
  const pending = new Set();
  async function perform(kind, card, destination) {
    const state = store.getState();
    const turn = state.turns[destination.sessionId]?.[destination.turnId];
    const slot = turn?.cards?.[destination.slotIndex];
    if (!slot || slot.id !== destination.outputId || slot.status === 'deleted') throw new Error('此结果已变化，请刷新后重试');
    if (state.deletedSessions[destination.sessionId]) throw new Error('此会话已删除');
    if (kind === 'download' && !onDownload) throw new Error('下载保存尚未接入');
    if (typeof transport?.[kind] !== 'function') throw new Error('此操作的会话接口尚未接入');
    const key = JSON.stringify([kind, destination.sessionId, destination.turnId, destination.outputId]);
    if (pending.has(key)) return false;
    pending.add(key);
    try {
      const result = await transport[kind]({ ...destination, mediaType: slot.type, card });
      if (kind === 'saveToAsset' && !result?.assetId) throw new Error('保存回执缺少资产编号');
      const current = store.getState();
      if (current.ownerId !== state.ownerId || current.epoch !== state.epoch || current.deletedSessions[destination.sessionId]) return false;
      if (kind === 'download') onDownload(result, card);
      else if (kind !== 'saveToAsset') store.applyTurnSnapshot(result, { ownerId: state.ownerId, epoch: state.epoch, sessionId: destination.sessionId });
      return true;
    } finally { pending.delete(key); }
  }
  return { saveToAsset: (card, target) => perform('saveToAsset', card, target), delete: (card, target) => perform('deleteOutput', card, target),
    download: (card, target) => perform('download', card, target) };
}
