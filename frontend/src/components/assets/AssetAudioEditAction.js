import { createEditJournal } from '../creation/CreationEditJournal.js';
import { normalizeConversationSession, normalizeConversationTurn } from '../../api/CreationConversationAdapter.js';

/** Asset is the source; the server atomically fixes today's destination on acceptance.
 * Pending identities survive reopening. No derived asset is appended optimistically. */
export function createAssetAudioEditAction({ transport, isCurrent, captureScope, getOwnerId, onAccepted, storage }) {
  const pending = new Map();
  return (source, options) => {
    const current = captureScope ? captureScope() : isCurrent;
    if (!current()) return Promise.reject(new Error('账号或项目已变化，请重新打开'));
    const projectId = source?.project_id || null;
    const sourceId = projectId ? source?.assetId || source?.id : source?.backendId || source?.audioId || source?.id;
    const ownerId = getOwnerId?.();
    if (!ownerId || !sourceId || !options.requestId) return Promise.reject(new Error('缺少账号、音频来源或请求编号'));
    if (options.mode === 'audio_speed') {
      if (!Number.isFinite(options.speed) || options.speed < 0.5 || options.speed > 3 || options.speed === 1 || options.preserve_pitch !== true) return Promise.reject(new Error('变速参数无效'));
    } else if (options.mode !== 'audio_trim' || !Number.isFinite(options.start_time) || !Number.isFinite(options.end_time) || options.start_time < 0 || options.end_time <= options.start_time) return Promise.reject(new Error('截取参数无效'));
    const sourceType = projectId ? 'project_asset' : 'creation_audio';
    const scope = { sessionId: 'asset-audio', turnId: sourceType, outputId: String(sourceId), slotIndex: projectId };
    const key = JSON.stringify([ownerId, scope, options.mode]);
    if (pending.has(key)) return pending.get(key);
    const journal = createEditJournal(ownerId, storage);
    const promise = (async () => {
      const previous = journal.read('editAssetAudio', scope, options.mode);
      let result;
      if (previous) {
        if (!transport?.findEdit) throw new Error('存在待确认的编辑请求，需接入原请求查询后才能继续保存');
        result = await transport.findEdit({ kind: 'editAssetAudio', sourceId, sourceType, projectId, mode: options.mode, ...previous });
        if (!result) throw new Error('原编辑请求尚未确认，请稍后重试');
      } else {
        if (!transport?.editAudio) throw new Error('资产音频编辑保存接口尚未接入');
        journal.save('editAssetAudio', scope, options.mode, options.requestId);
        try {
          result = await transport.editAudio({ sourceId, sourceType, projectId, destination: { mode: 'today_recent', timeZone: 'Asia/Shanghai' }, options });
        } catch (error) {
          if (error.rejected || error.definitiveRejection) journal.remove('editAssetAudio', scope, options.mode);
          throw error;
        }
      }
      if (!current() || getOwnerId() !== ownerId) throw new Error('账号或项目已变化，请重新打开');
      const requestId = previous?.requestId || options.requestId;
      // Retain acknowledged identity even when the accompanying snapshot is malformed.
      if (typeof result?.taskId === 'string' && result.taskId) journal.save('editAssetAudio', scope, options.mode, requestId, result.taskId);
      if (result?.requestId !== requestId || (previous?.taskId && previous.taskId !== result.taskId)) throw new Error('音频编辑回执请求编号不一致');
      const session = normalizeConversationSession(result.session);
      const turn = normalizeConversationTurn(result.turn && { ...result.turn,
        cards: result.turn.cards?.map(card => ({ ...card, status: card.status === 'loading' ? 'running' : card.status })),
      }, session.id);
      const card = turn.cards?.[0];
      if (turn.edit_type !== 'audio_edit' || turn.edit_mode !== options.mode || turn.cards?.length !== 1 || card?.type !== 'audio'
        || !['loading', 'done', 'error'].includes(card.status)
        || (card.status === 'loading' && !result.taskId)
        || (card.status === 'done' && (!card.audioUrl || String(card.id) === String(sourceId)))) throw new Error('音频编辑回执缺少独立轮次、结果或任务编号');
      const receipt = { ...result, session, turn };
      await onAccepted?.(receipt);
      if (card.status !== 'loading') journal.remove('editAssetAudio', scope, options.mode);
      return receipt;
    })().finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  };
}
