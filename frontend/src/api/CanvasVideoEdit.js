import { apiGetCanvasRun, apiSubmitCanvasExecution, apiResolveCanvasAssetViews, apiCanvasNodeResults } from './canvas.js';
import { ensureMediaInputs } from './CanvasMediaExecution.js';
import { getAuthSessionGeneration } from './request.js';
import { editParameters } from './CreationMediaEdit.js';

export async function executeCanvasVideoEdit(bridge, source, options, requestId, checkSource, onAccepted) {
  const { canvasId } = bridge;
  const session = getAuthSessionGeneration();
  const check = () => {
    if (!bridge.ready || !bridge.current() || session !== getAuthSessionGeneration()) throw new Error('画布会话已变化，请重新打开');
    checkSource();
  };
  const frame = options.mode === 'frame_extract';
  const background = ['subtitle_remove', 'upscale'].includes(options.mode);
  if (!background && !frame && options.mode !== 'trim') throw new Error('画布暂不支持该视频编辑操作');
  const fields = await editParameters('video.' + options.mode, options);
  const targetNodeId = crypto.randomUUID();
  const operation = frame ? 'video.extract_frame' : 'video.' + options.mode;
  let run = await bridge.enqueueSubmission(async () => {
    check();
    if (!await bridge.persist()) throw new Error('画布尚未保存，请稍后重试');
    check();
    const state = await ensureMediaInputs(bridge, canvasId, {
      sources: [{ id: source.id, type: 'video', asset: source.data.asset }],
    }, undefined, check);
    check();
    if (source.data.nodeResults?.currentResultId && source.data.outputVersion > 0 &&
        state.currentResultId !== source.data.nodeResults.currentResultId) throw new Error('源视频版本已变化，请刷新画布');
    return apiSubmitCanvasExecution(canvasId, {
      requestId, nodeId: source.id, baseRevision: bridge.revision(), expectedOutputVersion: state.outputVersion,
      operation, parameters: { targetNodeId, ...(frame ? { timestampSeconds: fields.timestamp } : fields) },
    });
  });
  check();
  if (background && (!run.executionId || (run.targetNodeId && run.targetNodeId !== targetNodeId))) throw new Error('任务信息不匹配，请刷新画布查看');
  if (run.executionId || run.status === 'succeeded') onAccepted?.(run, frame ? 'image' : 'video');
  if (background) {
    return { job: { ...run, targetNodeId } };
  }
  for (let i = 0; ['queued','running','pending','processing'].includes(run.status); i++) {
    if (i >= 1200) throw new Error('编辑仍在进行，请稍后刷新查看结果');
    await new Promise(resolve => setTimeout(resolve, 1500));
    check();
    run = await apiGetCanvasRun(canvasId, run.executionId, { nodeId: source.id });
    check();
  }
  if (frame && run.status === 'failed') {
    const message = /[\u4e00-\u9fff]/.test(run.errorMessage || '')
      ? run.errorMessage
      : '选帧保存失败，请稍后重试';
    throw Object.assign(new Error(message), {
      executionId: run.executionId ?? run.id,
      errorCode: run.errorCode,
    });
  }
  if (run.status !== 'succeeded') throw new Error(run.errorMessage || run.errorCode || '视频编辑未完成');
  const output = run.outputs?.[0];
  if (run.operation !== operation || run.targetNodeId !== targetNodeId || !output?.assetId) throw new Error('编辑结果与目标节点不匹配');
  const state = await apiCanvasNodeResults(canvasId, targetNodeId);
  check();
  const selected = state.batches.flatMap(batch => batch.outputs).find(item => item.resultId === state.currentResultId);
  if (!selected || selected.assetId !== output.assetId) throw new Error('编辑结果已变化，请刷新画布');
  const { items } = await apiResolveCanvasAssetViews(canvasId, [output.assetId]);
  check();
  const media = items.find(item => item.asset_id === output.assetId && item.availability === 'ready');
  if (!media?.original_url) throw new Error('编辑已完成，原始文件暂不可用，请刷新画布');
  return { state, targetNodeId, result: { ...media, id: output.assetId, video_url: frame ? undefined : media.original_url } };
}
