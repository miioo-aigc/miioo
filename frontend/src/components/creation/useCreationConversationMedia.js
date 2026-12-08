import { createEditJournal, withEditRecovery } from './CreationEditJournal';
import { hasSubmittedReferences, resolveSubmittedReferences } from './CreationReferenceAvailability';
import { publishAssetChange } from '../../utils/assetManagementEvents';
import { createVideoEditAction } from './CreationVideoEditAction';
import { createAudioEditAction } from './CreationAudioEditAction';
import { applyConversationEditReceipt } from './CreationConversationEditReceipt';
import { useEffect, useState } from 'react';
import { useCreationResultPrefill } from './useCreationResultPrefill';
import { createConversationActionGuard } from './CreationConversationActionGuard';
import { createConversationOutputActions } from './CreationConversationOutputActions';
import { downloadBlob } from '../../utils/downloadBlob';
import { conversationDownloadFilename } from './CreationConversationDownload';
import { showGlobalToast } from '../../stores/toastStore';

/** Shared preview/live media lifecycle. Destination is captured by the card, not selection. */
export function useCreationConversationMedia({ store, transport, saveRef, changeType, onChanged }) {
  const [editJournal] = useState(() => createEditJournal(store.getState().ownerId));
  const [editTransport] = useState(() => withEditRecovery(transport, editJournal));
  const [editVideo] = useState(() => createVideoEditAction(store, editTransport, onChanged, { journal: editJournal }));
  const [editAudio] = useState(() => createAudioEditAction(store, editTransport, onChanged, { journal: editJournal }));
  const [guard] = useState(createConversationActionGuard);
  useEffect(() => () => guard.invalidate(), [guard]);
  const prefill = useCreationResultPrefill({ showToast: (kind, message) => showGlobalToast(message, kind), actionGuard: guard });
  const [detail, setDetail] = useState(null);
  const [outputs] = useState(() => createConversationOutputActions(store, transport, {
    onDownload: (blob, card) => {
      if (!(blob instanceof Blob) || !blob.size) throw new Error('下载文件为空，请重试');
      downloadBlob(blob, conversationDownloadFilename(blob, card));
    },
  }));
  const leaveInput = () => { guard.invalidate(); prefill.clearPrefill(); saveRef.current?.(); setDetail(null); };
  const run = (name) => async (card, destination) => {
    try {
      const success = await outputs[name](card, destination);
      if (success && name === 'saveToAsset') showGlobalToast('已保存到资产', 'success');
      if (success && name !== 'download') onChanged?.(destination.sessionId);
      if (success && name === 'delete') {
        publishAssetChange('history', { action: 'delete' });
        publishAssetChange('recycle');
        setDetail((old) => old?.destination.outputId === destination.outputId ? null : old);
      }
      if (success && name === 'saveToAsset') publishAssetChange('library');
      return success;
    } catch (error) { showGlobalToast(error.message, 'error'); return false; }
  };
  const currentInput = (destination) => store.getState().activeSessionId === destination.sessionId && !store.getState().deletedSessions[destination.sessionId];
  const open = async (card, destination) => {
    if (!currentInput(destination)) return;
    setDetail({ card, destination });
    if (!card._needsDetail) return;
    const current = guard.ticket();
    try {
      if (!transport?.getOutputDetail) throw new Error('结果详情补全接口尚未接入');
      const data = await transport.getOutputDetail(destination);
      if (!current()) return;
      setDetail((old) => old?.destination.outputId === destination.outputId && old.destination.turnId === destination.turnId
        ? { ...old, card: { ...card, ...data } } : old);
    } catch (error) { if (current()) showGlobalToast(error.message, 'error'); }
  };
  const editImage = async (card, destination, options) => {
    if (!transport?.editImage) throw new Error('会话图片编辑接口尚未接入');
    const { ownerId, epoch } = store.getState();
    if (store.getState().deletedSessions[destination.sessionId]) throw new Error('此会话已删除');
    const response = await transport.editImage({ source: card, destination, options });
    const image = applyConversationEditReceipt(store, response, destination, { ownerId, epoch });
    if (!image) return null;
    onChanged?.(destination.sessionId);
    return image;
  };
  return { leaveInput, detail, closeDetail: () => { guard.invalidate(); setDetail(null); }, prefill,
    actions: { saveToAsset: run('saveToAsset'), delete: run('delete'), favorite: run('favorite'), download: run('download'), editImage, editAudio, editVideo,
      videoDetail: open, audioDetail: open,
      reedit: (card, destination) => {
        if (!currentInput(destination)) return;
        leaveInput(); changeType(card.type === 'video' ? 'video' : 'image');
        const current = guard.ticket();
        return (async () => {
          try {
            const turn = store.getState().turns[destination.sessionId]?.[destination.turnId];
            const data = { ...turn, ...turn?.generation, ...turn?.input };
            let next = card;
            if (hasSubmittedReferences(data) || hasSubmittedReferences(card) || card._needsDetail) {
              const references = await resolveSubmittedReferences(transport, destination);
              if (!current() || !currentInput(destination)) return;
              next = { ...card, ...references, _needsDetail: false };
            }
            if (card.type === 'video') return await prefill.reeditVideo(next);
            prefill.reeditImage(next);
          } catch (error) { if (current()) showGlobalToast(error.message, 'error'); }
        })();
      },
      reference: (card, destination) => { if (currentInput(destination)) { leaveInput(); changeType('image'); prefill.applyReference(card); } },
      firstFrame: (card, destination) => { if (currentInput(destination)) { leaveInput(); changeType('video'); return prefill.applyFirstFrame(card); } },
    },
  };
}
