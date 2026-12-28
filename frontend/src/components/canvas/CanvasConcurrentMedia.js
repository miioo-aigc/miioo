import { selectCanvasNodeResult } from './CanvasNodeResults.js';

export function mediaSubmissionBlocked(data) {
  return data.submissionLocked || data.canvasEditOperation || (data.generating &&
    (!data.generationTaskIds?.length || data.generationRequestId?.startsWith('recovered:')));
}

// 复用单批次写入规则，只让前台请求结束自己的加载状态。
export function settleMedia(nodes, plan, apply, value) {
  const group = plan.group;
  if (!group || group.order.length === 1) return apply(nodes, plan, value);
  return nodes.map(node => {
    if (node.id !== plan.nodeId || node.type !== plan.media) return node;
    const data = node.data;
    const foreground = data.generationRequestId === plan.requestId;
    if (!foreground && !plan.outputIds) return node;
    const previous = data.nodeResults?.currentResultId;
    const sameGroup = previous && (group.outputs.has(previous) || previous === group.selected);
    const [updated] = apply([{ ...node, data: { ...data, generationRequestId: plan.requestId } }],
      { ...plan, sameGroup }, value);
    if (updated.data.nodeResults === data.nodeResults) return foreground ? updated : node;
    if (!plan.outputIds) return updated;
    const result = updated.data;
    result.outputVersion = Math.max(data.outputVersion || 0, plan.outputVersion);
    const index = group.order.indexOf(plan.requestId);
    const keep = !foreground && data.nodeResults?.currentResultId && (index < group.best ||
      (group.best != null && data.nodeResults.currentResultId !== group.selected));
    if (!keep) {
      group.best = index;
      group.selected = result.nodeResults.currentResultId;
    } else {
      result.nodeResults = selectCanvasNodeResult(result.nodeResults, data.nodeResults.currentResultId);
      result.asset = data.asset;
    }
    if (foreground) return updated;
    return { ...node, data: { ...data, asset: result.asset, nodeResults: result.nodeResults,
      outputVersion: result.outputVersion, resultAssetViews: result.resultAssetViews } };
  });
}
