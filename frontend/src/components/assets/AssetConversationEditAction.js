import { createEditJournal } from '../creation/CreationEditJournal.js';
import { normalizeConversationReceipt } from '../../api/CreationConversationAdapter.js';

/** Acceptance fixes the destination. Unknown submissions are queried, never replayed. */
export function createAssetConversationEditAction({ ownerId, transport, isCurrent, onAccepted, storage, uuid = () => crypto.randomUUID() }) {
  const journal = createEditJournal(ownerId, storage);
  const pending = new Map();
  return (item, options) => {
    if (!ownerId || !isCurrent()) return Promise.reject(new Error('账号或入口已变化，请重新打开'));
    if (!transport?.submitAssetEdit || !transport?.findAssetEdit) return Promise.reject(new Error('资产编辑的会话受理及请求查回接口尚未接入，未提交旧编辑流程'));
    const mode = options.edit_mode || options.mode;
    const type = item.media_type;
    if (!mode || !['image', 'video', 'audio'].includes(type)) return Promise.reject(new Error('编辑类型无效'));
    const source = item.resource || { resource_type: 'generation_history', resource_id: item.id };
    if (!['generation_history', 'library_item'].includes(source.resource_type) || !source.resource_id) return Promise.reject(new Error('缺少可编辑的资产来源身份'));
    const scope = { sessionId: 'asset-edit', turnId: type, outputId: source.resource_type === 'generation_history' ? source.resource_id : source.resource_type + ':' + source.resource_id, slotIndex: null };
    const key = JSON.stringify([scope, mode]);
    if (pending.has(key)) return pending.get(key);
    const work = (async () => {
      const previous = journal.read('assetEdit', scope, mode);
      const requestId = previous?.requestId || options.requestId || options.idempotency_key || uuid();
      let raw;
      if (previous) {
        raw = await transport.findAssetEdit({ requestId });
        if (!raw) throw new Error('原编辑请求尚未确认，请继续查询，不会重复提交');
      } else {
        journal.save('assetEdit', scope, mode, requestId);
        try {
          raw = await transport.submitAssetEdit({ requestId, source, mediaType: type,
            destination: { mode: 'today_recent' }, options: { ...options, requestId } });
        } catch (error) {
          if (error.definitiveRejection) journal.remove('assetEdit', scope, mode);
          throw error;
        }
      }
      if (!isCurrent()) throw new DOMException('入口或账号已变化，原受理记录保留', 'AbortError');
      const receipt = transport.usesTurns ? raw : normalizeConversationReceipt({ ...raw, turn: { ...raw.turn, cards: raw.turn?.cards?.map(card => ({ ...card, status: card.status === "loading" ? "running" : card.status })) } }, { requestId });
      const outputType = mode === 'frame_extract' ? 'image' : type;
      const matches = transport.usesTurns
        ? receipt.requestId === requestId && receipt.turn.requestId === requestId && receipt.session.id === receipt.turn.sessionId && receipt.turn.mediaType === outputType
        : receipt.turn.edit_type === type + '_edit' && receipt.turn.edit_mode === mode;
      if (!matches
        || receipt.turn.cards?.length !== 1 || receipt.turn.cards[0].type !== outputType) throw new Error('编辑受理回执缺少对应的新轮次，原请求已保留');
      await onAccepted(receipt, outputType);
      journal.remove('assetEdit', scope, mode);
      return receipt;
    })().finally(() => pending.delete(key));
    pending.set(key, work);
    return work;
  };
}
