import { needsCanvasVideoCertification } from './CanvasVideoCertification.js';
/** 视频在原节点提交和覆盖；真实任务编号在 API 受理后、轮询前通知。 */
import { useCallback, useEffect, useState } from 'react';
import { generateCanvasMedia } from '../../api/CanvasMediaExecution';
import { settleMedia } from './CanvasConcurrentMedia.js';
import { showGlobalToast } from '../../stores/toastStore';
import { createCanvasTextRequests } from './CanvasTextRequests';
import { createCanvasProgressHandler } from './CanvasGenerationProgress';
import { acceptCanvasVideoSubmission, getCanvasGeneratedVideoAsset, applyCanvasVideoResult, beginCanvasVideoGeneration, planCanvasVideoGeneration, recoverCanvasVideoGenerationFailure } from './CanvasVideoGeneration';
import { dispatchCanvasAssetsChanged } from '../../utils/canvasAssetsEvents';
import { validateSeedance20AudioReferences } from '../../utils/SeedanceAudioValidation';
import { getCanvasGenerationErrorMessage } from './CanvasLiveMaterialAvailability';

export function useCanvasVideoGeneration(nodes, setNodes, cancelPendingClicks, executionBridge, canvasId, onCertificationRequired) {
  const [requests] = useState(createCanvasTextRequests);
  useEffect(() => () => requests.abortAll(), [requests]);
  useEffect(() => { requests.reconcile(nodes); }, [nodes, requests]);
  return useCallback(async ({ nodeId, prompt, model, params = {}, capabilities, generationMode, onAccepted, onRejected }) => {
    if (!executionBridge?.current?.ready) {
      onRejected?.('画布尚未加载，请稍后重试');
      showGlobalToast('画布尚未加载，请稍后重试', 'error');
      return;
    }
    const systemSetNodes = (updater, options = {}) => setNodes(updater, { ...options, origin: 'system' });
    let plan;
    let controller;
    try {
      plan = planCanvasVideoGeneration(nodes, nodeId, prompt, model, { ...params, capabilities, generationMode });
      // Seedance 2.0 家族的音频参考在点击生成时统一校验并提示；2.5 不限制。
      const audioValidation = await validateSeedance20AudioReferences(
        plan.sources.filter((source) => source.type === 'audio').map((source) => source.asset),
        { modelId: model, modelName: params.modelName },
      );
      if (!audioValidation.ok) throw new Error(audioValidation.message);
      plan.media = 'video';
      controller = requests.start(plan);
    } catch (error) {
      onRejected?.(error.message);
      showGlobalToast(error.message, 'error');
      return;
    }
    cancelPendingClicks();
    try {
      systemSetNodes((current) => beginCanvasVideoGeneration(current, plan));
      const result = await generateCanvasMedia(executionBridge.current, canvasId, plan, 'video', {
        signal: controller.signal, onProgress: createCanvasProgressHandler(systemSetNodes, plan.requestId, controller.signal),
        onTaskCreated: (task) => {
          if (controller.signal.aborted) return;
          const taskIds = Array.isArray(task?.taskIds) && task.taskIds.length
            ? task.taskIds : [task?.taskId].filter(Boolean);
          plan.taskIds = [...new Set(taskIds)];
          systemSetNodes((current) => acceptCanvasVideoSubmission(current, plan, task), { record: false });
          if (taskIds.length) {
            onAccepted?.();
            showGlobalToast('创作请求已提交', 'success');
          }
        },
      });
      if (controller.signal.aborted) return;
      const asset = getCanvasGeneratedVideoAsset(result);
      if (!controller.signal.aborted) {
        let wroteResult = false;
        const accepted = systemSetNodes((current) => {
          const next = settleMedia(current, plan, applyCanvasVideoResult, asset);
          const target = next.find((node) => node.id === plan.resultId);
          wroteResult = target?.data.nodeResults?.batches
              ?.some((batch) => batch.results.some((result) => result.assetId === asset.asset_id));
          return next;
        }, { record: false });
        if (accepted !== false && wroteResult) dispatchCanvasAssetsChanged(canvasId);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        if (onCertificationRequired && needsCanvasVideoCertification(error)) {
          if (!plan.taskIds?.length) onRejected?.(error.message);
          systemSetNodes((current) => recoverCanvasVideoGenerationFailure(current, plan), { record: false });
          controller.abort();
          onCertificationRequired(canvasId);
          return;
        }
        const summary = getCanvasGenerationErrorMessage(error);
        const message = error.message?.includes('\n') && !error.message.startsWith(summary)
          ? `${summary}\n${error.message}` : error.message?.includes('\n') ? error.message : summary;
        if (!plan.taskIds?.length) onRejected?.(message);
        showGlobalToast(`视频创作失败\n${message}`, 'error', { duration: message.includes('\n') ? 12000 : 8000 });
        const reason = /取消|cancel/i.test(message) ? '视频生成已取消' : '视频生成失败，请重新生成或重新选择结果';
        systemSetNodes((current) => recoverCanvasVideoGenerationFailure(current, plan, reason), { record: false });
      }
      controller.abort();
    } finally {
      requests.finish(plan.requestId);
    }
  }, [cancelPendingClicks, canvasId, executionBridge, nodes, requests, setNodes, onCertificationRequired]);
}
