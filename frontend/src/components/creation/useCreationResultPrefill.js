/** Result-to-input actions; owns detail recovery and prefill state, not submission or drafts. */
import { useRef, useState } from 'react';
import { apiGetCreationVideo, apiGetVideoLastFrame } from '../../api/creation';
import {
  buildCreationImageReferencePrefill,
  buildCreationImageReeditPrefill,
  createCreationFirstFramePrefill,
  buildCreationVideoReeditPrefill,
  normalizeCreationVideoDetailMedia,
} from '../../utils/creationDetailAdapter';

export function useCreationResultPrefill({ showToast, onSwitchToFrameMode, actionGuard }) {
  const [prefillVersion, setPrefillVersion] = useState(0);
  const [prefillData, setPrefillData] = useState(null);
  const reeditPendingRef = useRef(false);
  const [reeditPending, setReeditPending] = useState(false);


  const reeditVideo = async (card) => {
    const current = actionGuard?.ticket() || (() => true);
    if (reeditPendingRef.current) return;
    reeditPendingRef.current = true;
    setReeditPending(true);
    try {
      let refImages = card.refImages || [];
      let refVideos = card.refVideos || [];
      let refAudios = card.refAudios || [];
      if (card._needsDetail && card.backendId) {
        try {
          const detail = await apiGetCreationVideo(card.backendId);
          const detailMedia = normalizeCreationVideoDetailMedia(detail, { preferOriginalImageUrl: true });
          refImages = detailMedia.refImages;
          refVideos = detailMedia.refVideos;
          refAudios = detailMedia.refAudios;
        } catch (e) {
          console.warn('[CreationPage] re-edit: failed to fetch video detail', e);
          showToast?.('error', '参考素材恢复失败，请重新点击“重新编辑”');
          return;
        }
      }
      if (!current()) return;
      setPrefillData({ ...buildCreationVideoReeditPrefill(card, { refImages, refVideos, refAudios }), model: card.modelId || card.model });
      setPrefillVersion((v) => v + 1);
    } finally {
      reeditPendingRef.current = false;
      setReeditPending(false);
    }
  };

  const applyFirstFrame = async (card) => {
    const current = actionGuard?.ticket() || (() => true);
    try {
      const result = await apiGetVideoLastFrame(card.videoUrl);
      const lastFrameUrl = result.lastFrameUrl;
      const frameBlob = result.blob;

      if (!lastFrameUrl || !frameBlob) {
        showToast('error', '获取尾帧失败，请重试');
        return;
      }

      if (!current()) return;
      onSwitchToFrameMode?.();
      setPrefillData(createCreationFirstFramePrefill(frameBlob, lastFrameUrl));
      setPrefillVersion((v) => v + 1);
      showToast('success', '尾帧已添加为首帧参考');
    } catch (error) {
      console.error('Failed to get video last frame:', error);
      showToast('error', '获取尾帧失败，请重试');
    }
  };

  const reeditImage = (card) => {
    setPrefillData({ ...buildCreationImageReeditPrefill(card), model: card.modelId || card.model });
    setPrefillVersion((v) => v + 1);
  };

  const applyReference = (card) => {
    const referencePrefill = buildCreationImageReferencePrefill(card);
    if (!referencePrefill) {
      showToast('error', '未找到可用原图，请上传原图作为参考素材');
      return;
    }
    setPrefillData(referencePrefill);
    setPrefillVersion((v) => v + 1);
  };

  const clearPrefill = () => setPrefillData(null);
  return { clearPrefill, prefillVersion, prefillData, reeditPending, reeditVideo, applyFirstFrame, reeditImage, applyReference };
}
