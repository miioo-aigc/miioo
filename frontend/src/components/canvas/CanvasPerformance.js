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

// 交互结束后保留稳定期，避免把空闲间隔计入慢帧。
export function createCanvasSampling(request, cancel, publish) {
  let frame = null, active = 0, until = 0, paused = false;
  let sample = createFrameMonitor();
  function tick(time) {
    frame = null;
    if (!active && time >= until) {
      publish(false);
      sample = createFrameMonitor();
      return;
    }
    publish(sample(time));
    frame = request(tick);
  }
  function wake() {
    if (paused) return;
    until = performance.now() + 4500;
    if (frame === null) frame = request(tick);
  }
  return {
    wake,
    retain() {
      active++;
      wake();
      return () => { active--; wake(); };
    },
    pause(value) {
      paused = value;
      if (paused) {
        if (frame !== null) cancel(frame);
        frame = null;
        sample = createFrameMonitor();
      } else wake();
    },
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
