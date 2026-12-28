// 只控制展示层。连续慢帧才降级，恢复需要更长的稳定期。
export function createFrameMonitor() {
  let previous, slow = 0, healthy = 0, reduced = false;
  return (time) => {
    const delta = time - previous;
    previous = time;
    if (!Number.isFinite(delta) || delta <= 0) {
      slow = healthy = 0;
    } else if (reduced) {
      healthy = delta <= 36 ? healthy + delta : 0;
      if (healthy >= 4000) { reduced = false; healthy = 0; }
    } else {
      slow = Math.max(0, slow + (delta >= 45 ? Math.min(delta, 100) : -delta));
      if (slow >= 800) { reduced = true; slow = 0; }
    }
    return reduced;
  };
}

export function indexCanvasJobs(jobs, videoTasks, canvasId) {
  const exportsByTarget = new Map();
  const tasksByNode = new Map();
  for (const job of jobs) {
    if (job.phase !== 'failed' && !exportsByTarget.has(job.targetNodeId)) exportsByTarget.set(job.targetNodeId, job);
  }
  for (const task of videoTasks) {
    if (task.canvasId !== canvasId) continue;
    if (!tasksByNode.has(task.nodeId)) tasksByNode.set(task.nodeId, []);
    tasksByNode.get(task.nodeId).push(task);
  }
  return { exportsByTarget, tasksByNode };
}
