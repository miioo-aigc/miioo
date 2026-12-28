const pending = new Set(['queued', 'running', 'processing', 'pending']);

export function videoEditError(error) {
  const code = String(error.errorCode || error.code || '').toUpperCase();
  if (/SCENE.*(DISABLED|NOT_ENABLED|UNAVAILABLE)/.test(code)) return '当前视频处理功能尚未启用';
  if (/RESOLUTION.*(ALREADY|REACHED|TOO_HIGH|NOT_HIGHER)|ALREADY.*(RESOLUTION|UPSCALED)|UPSCALE.*NOT_NEEDED/.test(code)) return '原视频已达到目标清晰度，请选择更高的清晰度';
  return error.errorMessage || error.message || '视频处理失败';
}

export function createVideoTasks({ canvasId, signal, current, get, recover, sync, update, toast, wait }) {
  const jobs = new Map();
  const active = () => current() && !signal.aborted;
  function publish(job, phase) {
    if (!active()) return;
    const retry = phase === 'failed' && job.canRecover === true ? () => {
      if (active() && jobs.get(job.executionId)?.retry === retry) return follow(job, true);
    } : null;
    jobs.set(job.executionId, { ...job, phase, retry });
    update([...jobs.values()].filter(item => item.phase === 'busy' || item.retry));
  }
  async function follow(job, recovering = false) {
    publish(job, 'busy');
    const { executionId, nodeId, targetNodeId, operation } = job;
    let failures = 0;
    while (active()) {
      try {
        if (recovering || pending.has(job.status)) {
          if (!recovering) await wait(signal, 2000);
          if (!active()) return;
          const request = recovering ? recover : get;
          recovering = false;
          const next = await request(canvasId, executionId, { nodeId, signal });
          if (!active()) return;
          if (next.canvasId !== canvasId || next.executionId !== executionId || next.nodeId !== nodeId || next.operation !== operation ||
            (targetNodeId && next.targetNodeId && next.targetNodeId !== targetNodeId)) throw new Error('视频任务不匹配');
          job = { ...next, targetNodeId: next.targetNodeId || targetNodeId };
          failures = 0;
          continue;
        }
        if (job.status !== 'succeeded') {
          publish(job, 'failed');
          toast('error', videoEditError(job));
          return;
        }
        if (!await sync(job.targetNodeId)) throw new Error('视频尚未同步');
        if (!active()) return;
        publish(job, 'done');
        toast('success', '视频处理完成');
        return;
      } catch (error) {
        if (!active()) return;
        if (job.status === 'failed') {
          publish(job, 'failed');
          toast('error', videoEditError(error));
          return;
        }
        if (++failures >= 5) {
          publish(job, 'unknown');
          toast('warning', '视频任务同步中断，请刷新画布查看，不要重复提交');
          return;
        }
        await wait(signal, failures * 1000);
      }
    }
  }
  return (job, restored = false) => {
    if (!active() || job.canvasId !== canvasId || !job.executionId || jobs.has(job.executionId)) return;
    if (!restored || pending.has(job.status)) return follow(job);
    if (job.status === 'failed' && job.canRecover === true) publish(job, 'failed');
  };
}
