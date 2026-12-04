/** Transport boundary for audio edits. Retries retain the same idempotency key. */
export function createAudioEditAction(store, transport, onChanged, { journal } = {}) {
  const pending = new Map();
  return async (source, destination, options) => {
    if (typeof transport?.editAudio !== 'function') throw new Error('音频编辑保存接口尚未接入');
    const account = store.getState();
    const slot = account.turns[destination.sessionId]?.[destination.turnId]?.cards?.[destination.slotIndex];
    if (account.deletedSessions[destination.sessionId]) throw new Error('此会话已删除');
    if (!slot || slot.id !== destination.outputId || slot.status !== 'done') throw new Error('源音频已变化，请重新打开');
    const mode = options.mode || 'audio_trim';
    if (!options.requestId) throw new Error('缺少请求编号');
    if (mode === 'audio_speed') {
      if (!Number.isFinite(options.speed) || options.speed < 0.5 || options.speed > 3 || options.speed === 1 || options.preserve_pitch !== true) throw new Error('变速倍率必须在0.5×到3.0×之间且保持音调');
    } else if (mode !== 'audio_trim' || !Number.isFinite(options.start_time) || !Number.isFinite(options.end_time) || options.start_time < 0 || options.end_time <= options.start_time) throw new Error('截取参数无效');
    const key = JSON.stringify([account.ownerId, account.epoch, destination, options.requestId]);
    if (pending.has(key)) return pending.get(key);
    const promise = (async () => {
      const result = await transport.editAudio({ source, destination, options });
      const current = store.getState();
      if (current.ownerId !== account.ownerId || current.epoch !== account.epoch) throw new Error('账号已变化，请重新打开');
      if (current.deletedSessions[destination.sessionId]) throw new Error('此会话已删除');
      const turn = result?.turn;
      if (!turn?.id || turn.id === destination.turnId || turn.sessionId !== destination.sessionId || !turn.cards?.some(card => card.type === 'audio') || turn.edit_type !== 'audio_edit' || turn.edit_mode !== mode) throw new Error('音频编辑回执缺少独立轮次或操作信息');
      if (!store.applyTurnSnapshot(turn, { ownerId: account.ownerId, epoch: account.epoch, sessionId: destination.sessionId })) throw new Error('结果归属已变化，请刷新查看');
      if (turn.cards.every(card => ['done', 'error', 'deleted'].includes(card.status))) journal?.remove('editAudio', destination, mode);
      onChanged?.(destination.sessionId);
      return result;
    })();
    pending.set(key, promise);
    try { return await promise; } finally { pending.delete(key); }
  };
}
