// 恢复只读查询，不重新提交或自动调用会产生副作用的恢复接口。
export async function followCanvasExecutions({ canvasId, states, signal, current, list, get, apply, wait, report, onPending, onVideoFailure, onClip, onVideoEdit }) {
  const versions = new Map(states.map(state => [state.nodeId, state.outputVersion]));
  const pending = new Map();
  const seen = new Set();
  const active = () => !signal.aborted && current();
  let cursor;
  do {
    if (!active()) return;
    const page = await list(canvasId, { limit: 100, cursor, signal });
    if (!active()) return;
    for (const job of page.items) {
      const id = job.targetNodeId || job.nodeId;
      if (job.operation === 'clip.render') { onClip?.(job); continue; }
      if (onVideoEdit && ['video.subtitle_remove','video.upscale'].includes(job.operation)) {
        if (job.canvasId === canvasId && job.executionId) onVideoEdit(job);
        continue;
      }
      if (job.canvasId !== canvasId || !versions.has(id) || !job.executionId) continue;
      if (['queued','running','processing','pending'].includes(job.status)) pending.set(job.executionId, job);
    }
    onPending?.([...pending.values()]);
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor)) throw new Error('画布任务分页未推进');
    seen.add(cursor);
  } while (cursor);
  // 复读节点版本，覆盖加载文档与枚举任务之间恰好结束的生成。
  if (active()) {
    try { await apply(versions, null); } catch (error) { if (active()) report(error); }
  }
  const failures = new Map();
  while (active() && pending.size) {
    await wait(signal, Math.min(15000,2000 * 2 ** Math.max(0, ...failures.values())));
    if (!active()) return;
    for (const [id, task] of pending) {
      if (!active()) return;
      try {
        const result = await get(canvasId,id,{signal,nodeId:task.nodeId});
        if (!active()) return;
        if (result.executionId !== id || result.nodeId !== task.nodeId || result.canvasId !== canvasId) throw new Error('画布任务身份不匹配');
        if (['queued','running','pending','processing'].includes(result.status)) { failures.delete(id); continue; }
        if (['succeeded', 'partial'].includes(result.status)) await apply(versions,task.targetNodeId || task.nodeId);
        if (!active()) return;
        pending.delete(id);
        if (result.status === 'failed' && (result.operation || task.operation) === 'video.generate') {
          onVideoFailure?.(result);
        }
        onPending?.([...pending.values()]);
        failures.delete(id);
      } catch (error) {
        if (!active()) return;
        const count = (failures.get(id) || 0) + 1;
        if (count >= 4) {
          pending.delete(id);
          failures.delete(id);
          onPending?.([...pending.values()]);
          report(error);
        } else failures.set(id, count);
      }
    }
  }
}

// 仅管理刷新后找回的任务，不接管当前页面刚发出的请求。
export function syncRecoveredMedia(nodes, jobs) {
  const pending = new Map();
  for (const job of jobs) {
    const target = job.targetNodeId || job.nodeId;
    if (!pending.has(target)) pending.set(target, []);
    pending.get(target).push(job.executionId);
  }
  let result = nodes;
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index];
    if (!['image', 'video', 'audio'].includes(node.type)) continue;
    const data = node.data;
    const owned = isRecoveredMedia(node);
    if (!owned && (data.generating || data.submissionLocked || data.generationPending || data.editing)) continue;
    const ids = pending.get(node.id);
    if (!ids && !owned) continue;
    if (owned && ids && ids.length === data.generationTaskIds?.length && ids.every((id,i) => data.generationTaskIds[i] === id)) continue;
    if (result === nodes) result = nodes.slice();
    result[index] = { ...node, data: { ...data, generating: Boolean(ids), generationTaskIds: ids,
      generationRequestId: ids ? 'recovered:' + ids[0] : undefined } };
  }
  return result;
}

export function isRecoveredMedia(node) {
  return node.data?.generationRequestId?.startsWith?.('recovered:') === true;
}
