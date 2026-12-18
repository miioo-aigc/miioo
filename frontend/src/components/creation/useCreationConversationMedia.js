import { startGlobalDownloadToast, hideGlobalDownloadToast } from '../../stores/toastStore';
import { useEffect, useState } from 'react';
import { publishAssetChange } from '../../utils/assetManagementEvents';
import { captureVideoLastFrame } from '../../utils/videoUtils';
import { buildCreationImageReferencePrefill, buildCreationImageReeditPrefill,
  buildCreationVideoReeditPrefill, createCreationFirstFramePrefill } from '../../utils/creationDetailAdapter';
import { createConversationActionGuard } from './CreationConversationActionGuard';
import { createConversationOutputActions } from './CreationConversationOutputActions';
import { downloadBlob } from '../../utils/downloadBlob';
import { conversationDownloadFilename } from './CreationConversationDownload';
import { showGlobalToast } from '../../stores/toastStore';

export function buildConversationReeditPrefill(card, media) {
  const source = { ...card, ...media };
  // 展示使用数值，编辑器选项值包含单位。
  if (card.type === 'image' && Number.isInteger(source.count)) source.count = `${source.count}张`;
  if (card.type === 'video' && Number.isFinite(source.duration)) source.duration = `${source.duration}s`;
  const data = card.type === 'video' ? buildCreationVideoReeditPrefill(source, media) : buildCreationImageReeditPrefill(source);
  return { ...data, model: card.modelRef };
}

/** 输入回填随会话切换失效。已受理的输出始终回到来源轮次所属会话。 */
export function useCreationConversationMedia({ store, transport, controller, saveRef, changeType, onChanged }) {
  const [guard] = useState(createConversationActionGuard);
  useEffect(() => () => guard.invalidate(), [guard]);
  const [prefillData, setPrefill] = useState(null);
  const [prefillVersion, setVersion] = useState(0);
  const [outputs] = useState(() => createConversationOutputActions(store, transport, {
    onDownload: (blob, card) => downloadBlob(blob, conversationDownloadFilename(blob, card)),
  }));
  const leaveInput = () => { guard.invalidate(); setPrefill(null); saveRef.current?.(); };
  const run = name => async (card, destination) => {
    try {
      const success = await outputs[name](card, destination);
      if (!success) return false;
      if (name === 'saveToAsset') {
        publishAssetChange('library');
        showGlobalToast('已保存到资产', 'success');
      }
      if (name === 'delete') {
        publishAssetChange('history', { action: 'delete', outputId: destination.outputId, historyIds: [card.historyId] });
        publishAssetChange('recycle');
      }
      if (name === 'stopDubbing' || name === 'recover') onChanged(destination.sessionId);
      return true;
    } catch (error) { showGlobalToast(error.message, 'error'); return false; }
  };

  const fill = async (destination, type, read) => {
    if (store.getState().activeSessionId !== destination.sessionId) return;
    leaveInput();
    const current = guard.ticket();
    try {
      const data = await read();
      if (!current() || store.getState().activeSessionId !== destination.sessionId) return;
      if (!data) throw new Error('未找到可用原图，请重新选择参考素材');
      changeType(type);
      setPrefill(data);
      setVersion(value => value + 1);
    } catch (error) { if (current()) showGlobalToast(error.message, 'error'); }
  };
  const reedit = (card, destination) => fill(destination, card.type, async () => {
    const { references } = card;
    const media = references.length ? await transport.resolveTurnReferences({ ...destination, references }) : card;
    return buildConversationReeditPrefill(card, media);
  });
  return {
    leaveInput, prefill: { prefillVersion, prefillData, clearPrefill: () => setPrefill(null) },
    actions: {
      resolveTurnReferences: transport.resolveTurnReferences,
      saveToAsset: run('saveToAsset'), delete: run('delete'), download: async (...args) => {
        const id = startGlobalDownloadToast('正在下载···');
        try { return await run('download')(...args); }
        finally { hideGlobalDownloadToast(id); }
      },
      recover: run('recover'), stopDubbing: run('stopDubbing'), reedit,
      editImage: (card, destination, options) => controller.submitImageEdit(card, destination, options),
      reference: (card, destination, file) => fill(destination, 'image', () => file
        ? { appendFiles: [file] } : buildCreationImageReferencePrefill(card)),
      firstFrame: (card, destination) => fill(destination, 'video', async () => {
        const { url, blob } = await captureVideoLastFrame(card.originalUrl || card.videoUrl);
        return createCreationFirstFramePrefill(blob, url);
      }),
    },
  };
}
