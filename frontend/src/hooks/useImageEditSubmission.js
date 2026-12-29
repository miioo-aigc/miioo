import { useRef, useState } from 'react';
import { buildImageEditRequest } from '../utils/MediaEditRequest';
import { showGlobalToast } from '../stores/toastStore';
import { apiPrepareEditSource, apiSubmitImageEdit } from '../api/ImageEdit';
import { prepareImageEditDestination, uploadImageEditFile } from '../api/ImageEditSave';
import { imageEditSessionCheck } from '../api/ImageEditSession';
import { imageEditSubmissionOwner, reserveImageEditSubmission, recordImageEditReceipt, finishImageEditSubmission } from '../stores/ImageEditSubmissionJournal';

export default function useImageEditSubmission({ card, onSave, onComplete, keepOpen = false }) {
  const [stage, setStage] = useState('');
  const [busy, setBusy] = useState(false);
  const [comparison, setComparison] = useState({ active: false, result: null, error: '', retrySave: false });
  const running = useRef(false);
  const pending = useRef(null);
  const originalCard = useRef(card);
  const sessionCheck = useRef(null);
  if (sessionCheck.current == null) sessionCheck.current = imageEditSessionCheck();
  async function submit(options) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setStage('正在准备保存');
    // 对比弹窗在提交开始时展开，准备原图和等待接口期间也显示进度。
    setComparison((value) => ({ ...value, active: keepOpen || value.active, error: '' }));
    let finishHostSubmission;
    try {
      sessionCheck.current();
      // Conversation host owns submission and result persistence; never enter the legacy destination path.
      if (options?.mode === 'erase' && onSave?.eraseCandidate) {
        const result = await onSave.eraseCandidate(keepOpen ? originalCard.current : card, options.mask);
        sessionCheck.current();
        setComparison({ active: true, result, error: '', retrySave: false });
        if (!keepOpen) onComplete?.();
        return result;
      }
      const subjectInpaint = options?.mode === 'inpaint' && onSave?.inpaintCandidate;
      if (subjectInpaint || onSave?.submitEdit) {
        const sourceCard = keepOpen ? originalCard.current : card;
        const result = subjectInpaint
          ? await subjectInpaint(sourceCard, options)
          : await onSave.submitEdit({ card: sourceCard, options });
        sessionCheck.current();
        if (!result) throw new Error('编辑结果尚未确认，请查询原任务');
        setComparison({ active: true, result, error: '', retrySave: false });
        if (!keepOpen) onComplete?.();
        return result;
      }
      if (options?.mode === 'inpaint') throw new Error('当前入口未连接局部重绘，请重新打开图片详情');
      if (!onSave?.scope || !onSave.pending) throw new Error('当前列表未连接云端编辑保存');
      finishHostSubmission = onSave.beginSubmission?.();
      if (!pending.current) {
        const request = buildImageEditRequest(
          keepOpen ? originalCard.current : card,
          { ...options, canvas_id: onSave.canvasId }
        );
        const owner = imageEditSubmissionOwner();
        const source = await apiPrepareEditSource(keepOpen ? originalCard.current : card);
        sessionCheck.current();
        const destination = await prepareImageEditDestination(onSave.destinationScope || onSave.scope, source.id);
        sessionCheck.current();
        pending.current = { request, source, destination, owner, outputSize: options?.outputSize };
      }
      const work = pending.current;
      if (!work.accepted && !work.image) {
        sessionCheck.current();
        work.journal = await reserveImageEditSubmission({ owner: work.owner, scope: onSave.scope,
          sourceId: work.source.id, mode: work.request.edit_mode, requestId: work.request.idempotency_key });
        try { sessionCheck.current(); } catch (error) {
          await finishImageEditSubmission(work.journal);
          pending.current = null;
          throw error;
        }
        work.uncertain = true;
        if (work.request.file) {
          setStage('正在上传图片');
          work.image = await uploadImageEditFile(work.request.file, {
            sourceAssetId: work.source.id,
            editMode: work.request.edit_mode,
            canvasId: work.request.canvas_id,
          });
        } else {
          work.accepted = await apiSubmitImageEdit(work.source, { ...work.request, business_context: work.destination });
          sessionCheck.current();
        }
        if (work.image && work.outputSize) {
          const hasSize = [work.image.width, work.image.height].every((value) => Number.isFinite(Number(value)) && Number(value) > 0);
          if (!hasSize || (work.image.width === work.outputSize.width && work.image.height === work.outputSize.height)) {
            work.image = { ...work.image, ...work.outputSize, localOutputSize: true };
          }
        }
        work.uncertain = false;
      }
      await recordImageEditReceipt(work.journal, { accepted: work.accepted, image: work.image });
      sessionCheck.current();
      setComparison((value) => ({ ...value, active: true }));
      setStage('正在保存并更新');
      const result = await onSave.pending({ accepted: work.accepted, image: work.image, mode: work.request.edit_mode,
        destination: work.destination, sourceId: work.source.id });
      sessionCheck.current();
      if (!result) throw new Error('原任务已保留，尚未完成保存，请继续处理原任务');
      await finishImageEditSubmission(work.journal);
      pending.current = null;
      setComparison({ active: true, result, error: '', retrySave: false });
      showGlobalToast('编辑图片已保存', 'success');
      if (!keepOpen) onComplete?.();
    } catch (caught) {
      let error = caught;
      if (error.name === 'AbortError') return;
      if (error.terminal && pending.current?.journal && !pending.current.uncertain) {
        try { await finishImageEditSubmission(pending.current.journal); } catch {
          error = new Error('原任务已结束，但提交保护记录未能清除，请核查后再处理');
        }
      }
      if (error.terminal || (pending.current && !pending.current.uncertain && !pending.current.accepted && !pending.current.image)) pending.current = null;
      setComparison((value) => ({ ...value, result: error.preview || value.result, error: error.message || '图片编辑失败，请重试', retrySave: Boolean(pending.current?.accepted || pending.current?.image) }));
      showGlobalToast(error.message || '图片编辑失败，请重试', 'error');
    } finally {
      finishHostSubmission?.();
      running.current = false;
      setBusy(false);
      setStage('');
    }
  }
  return { busy, stage, submit, comparison };
}
