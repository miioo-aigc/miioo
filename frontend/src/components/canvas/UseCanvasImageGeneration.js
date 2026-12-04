/** 图片节点原位创作；永久资产按稳定索引提交同一结果批次。
 * 2026-11-06：受理后登记真实任务编号，部分成功保留候选并提示数量。
 * 2026-11-11：多图成功时回调宿主（第五参数），用于右上角历史入口的一次性提示；提示属于运行态，不写入画布文档。
 */
import { useCallback, useEffect, useState } from 'react';
import { apiGenerateCreation } from '../../api/creation';
import { ensureCanvasImageAsset } from '../../api/canvasAssets';
import { getAuthSessionGeneration } from '../../api/request';
import { showGlobalToast } from '../../stores/toastStore';
import { applyCanvasImageResult, beginCanvasImageGeneration, getCanvasImageGenerationSummary, getCanvasImageResultAssets, planCanvasImageGeneration, recoverCanvasImageGenerationFailure } from './CanvasImageGeneration';
import { prepareCanvasMediaAsset } from './CanvasMediaSize';
import { createCanvasTextRequests } from './CanvasTextRequests';
import { createCanvasProgressHandler } from './CanvasGenerationProgress';
import { dispatchCanvasAssetsChanged } from '../../utils/canvasAssetsEvents';
import { getCanvasGenerationErrorMessage } from './CanvasLiveMaterialAvailability';

export function useCanvasImageGeneration(nodes, setNodes, cancelPendingClicks, projectId, creationSessionId, canvasId, onMultiResultCommitted) {
  const [requests] = useState(createCanvasTextRequests);
  useEffect(() => () => requests.abortAll(), [requests]);
  useEffect(() => { requests.reconcile(nodes); }, [nodes, requests]);
  return useCallback(async ({ nodeId, prompt, model, params = {}, onAccepted, onRejected }) => {
    if (!creationSessionId) {
      showGlobalToast('创作会话尚未加载，请稍后重试', 'error');
      return;
    }
    const systemSetNodes = (update, options = {}) => setNodes(update, { ...options, origin: 'system' });
    let plan;
    let controller;
    try {
      plan = planCanvasImageGeneration(nodes, nodeId, prompt, model, params);
      controller = requests.start(plan);
    } catch (error) {
      onRejected?.(error.message);
      showGlobalToast(error.message, 'error');
      return;
    }
    cancelPendingClicks();
    try {
      systemSetNodes((current) => beginCanvasImageGeneration(current, plan));
    } catch (error) {
      requests.finish(plan.requestId);
      onRejected?.(error.message);
      showGlobalToast(error.message, 'error');
      return;
    }
    try {
      const session = getAuthSessionGeneration();
      const sources = await Promise.all(plan.sources.map(async (source) => {
        if (source.type !== 'image') return source;
        const asset = await ensureCanvasImageAsset(source.asset, { projectId });
        return { ...source, asset };
      }));
      controller.signal.throwIfAborted();
      if (session !== getAuthSessionGeneration()) return;
      plan.sources = sources;
      systemSetNodes((current) => current.map((node) => {
        const index = plan.sources.findIndex((source) => source.id === node.id && source.type === 'image' && source.asset?.url === node.data?.asset?.url);
        return index < 0 ? node : { ...node, data: { ...node.data, asset: { ...node.data.asset, ...sources[index].asset, file: undefined } } };
      }), { record: false });
      const imageReferences = sources.filter((source) => source.type === 'image').map((source) => source.asset);
      const referenceMaterials = sources.filter((source) => source.type === 'text' ? !plan.usesTextAsPrompt && source.content?.trim() : source.asset);
      const result = await apiGenerateCreation({ ...plan.params, canvasPartialResults: true, genType: 'image', prompt: plan.prompt, model: plan.model, files: imageReferences, referenceMaterials, project_id: projectId, session_id: creationSessionId }, {
        signal: controller.signal, onProgress: createCanvasProgressHandler(systemSetNodes, plan.requestId, controller.signal),
        onTaskCreated: ({ taskIds } = {}) => {
          if (!Array.isArray(taskIds) || taskIds.length === 0
            || taskIds.some((taskId) => typeof taskId !== 'string' || !taskId.trim())) return;
          plan.taskIds = [...new Set(taskIds)];
          if (controller.signal.aborted || session !== getAuthSessionGeneration()) return;
          systemSetNodes((current) => current.map((node) => node.id === plan.nodeId && node.data.generationRequestId === plan.requestId
            ? { ...node, data: { ...node.data, generationTaskIds: plan.taskIds, submissionLocked: false } } : node), { record: false });
          onAccepted?.();
        },
      });
      const results = getCanvasImageResultAssets(result);
      const { successCount } = getCanvasImageGenerationSummary(plan, results);
      if (!successCount) throw new Error('图片任务已结束，但没有返回可用的永久资产，请重试');
      const assets = await Promise.all(results.map((asset) => asset ? prepareCanvasMediaAsset(asset) : null));
      if (!controller.signal.aborted && session === getAuthSessionGeneration()) {
        const committedAssetIds = new Set(getCanvasImageGenerationSummary(plan, assets).results
          .map((result) => result.assetId)
          .filter(Boolean));
        let wroteResult = false;
        const accepted = systemSetNodes((current) => {
          const next = applyCanvasImageResult(current, plan, assets);
          const target = next.find((node) => node.id === plan.nodeId);
          const batch = target?.data?.nodeResults?.batches
            ?.find((item) => item.id === plan.batchId);
          wroteResult = committedAssetIds.size > 0
            && [...committedAssetIds].every((assetId) => batch?.results
              ?.some((result) => result.assetId === assetId));
          return next;
        }, { record: false });
        if (accepted !== false && wroteResult) dispatchCanvasAssetsChanged(canvasId);
        onAccepted?.();
        if (successCount < plan.requestedCount) showGlobalToast(`本次成功生成 ${successCount} / ${plan.requestedCount} 张图片`, 'warning');
        // 只把「本次一次生成多张」的通知交给宿主；宿主只保留到用户查看或刷新为止。
        if (successCount > 1) onMultiResultCommitted?.(plan.nodeId, successCount);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = getCanvasGenerationErrorMessage(error);
        onRejected?.(message);
        showGlobalToast(`图片创作失败：${message}`, 'error');
        systemSetNodes((current) => recoverCanvasImageGenerationFailure(current, plan), { record: false });
      }
    } finally {
      requests.finish(plan.requestId);
    }
  }, [cancelPendingClicks, canvasId, creationSessionId, nodes, onMultiResultCommitted, projectId, requests, setNodes]);
}
