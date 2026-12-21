/** 只按任务状态结束查询；阶段、文案、进度与已有数据不作为完成依据。 */
export function classifySubjectExtractionTask(task, { allowPartial = false } = {}) {
  const status = String(task?.status || '').toLowerCase();
  if (['completed', 'succeeded', 'success'].includes(status)) return { kind: 'success' };
  if (status === 'partial' && allowPartial) {
    const results = task?.result?.episode_results;
    // 若分集仍明确运行，不能把相互矛盾的响应当成最终部分完成。
    if (Array.isArray(results) && results.some(item => !['completed', 'succeeded', 'success', 'failed', 'error', 'cancelled', 'canceled'].includes(String(item?.status || '').toLowerCase()))) {
      return { kind: 'paused', message: '主体任务与分集状态不一致，已暂停查询；请确认原任务状态，不会自动重新抽取' };
    }
    const numbers = task?.result?.failed_episode_numbers;
    const episodes = [...new Set(Array.isArray(numbers) ? numbers.filter(n => Number.isInteger(n) && n > 0) : [])].sort((a, b) => a - b);
    const failed = episodes.length ? `第 ${episodes.join('、')} 集抽取失败` : '部分分集失败';
    return { kind: 'partial', message: `主体抽取部分完成，${failed}。请查看已有主体，失败分集需手动重试` };
  }
  if (['failed', 'error', 'cancelled', 'canceled', 'conflicted'].includes(status)) {
    if ([task.errorCode, task.error_message, task.error?.code].includes('SUBJECT_OUTPUT_TOO_LARGE')) {
      const id = task.task_id || task.taskId || task.id;
      return { kind: 'failure', message: `主体抽取失败：合并后的场景描述超过服务端长度限制。${id ? `任务编号：${id}` : ''}` };
    }
    return { kind: 'failure', message: task?.error?.message || task?.error?.detail || task?.status_message
      || (status === 'conflicted' ? '主体抽取发生版本冲突，请刷新后确认' : '主体提取任务失败') };
  }
  if (['pending', 'queued', 'running', 'processing', 'retrying', 'waiting', 'accepted', 'submitted'].includes(status)) return { kind: 'running' };
  return { kind: 'paused', message: '主体任务状态尚未确认，已暂停查询；重试只查询原任务，不会自动重新抽取' };
}
