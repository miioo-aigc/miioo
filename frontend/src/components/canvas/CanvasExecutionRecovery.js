// 恢复只读查询，不重新提交或自动调用会产生副作用的恢复接口。
export async function followCanvasExecutions({ canvasId, states, signal, current, list, get, apply, wait, report }) {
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
      if (job.canvasId !== canvasId || !versions.has(id) || !job.executionId) continue;
      if (['queued','running','processing','pending'].includes(job.status)) pending.set(job.executionId, job);
    }
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor)) throw new Error('画布任务分页未推进');
    seen.add(cursor);
  } while (cursor);
  // 复读节点版本，覆盖加载文档与枚举任务之间恰好结束的生成。
  if (active()) await apply(versions, null);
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
        if (result.status === 'succeeded') await apply(versions,task.targetNodeId || task.nodeId);
        pending.delete(id);
        failures.delete(id);
      } catch (error) {
        if (!active()) return;
        const count = (failures.get(id) || 0) + 1;
        if (count >= 4) {
          pending.delete(id);
          failures.delete(id);
          report(error);
        } else failures.set(id, count);
      }
    }
  }
}
