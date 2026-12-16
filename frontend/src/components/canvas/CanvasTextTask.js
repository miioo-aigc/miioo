/** 一个持久文本任务的串行驱动；依赖注入便于网络竞态测试。 */
import { recoverTextSubmission, validateTextResponse } from './CanvasDurableText.js';

export function createCanvasTextTask({ canvasId, nodeId, id, api, getSubmission, prepare, active, finish, report,
  isCurrent, hidden = () => document.hidden, schedule = setTimeout, unschedule = clearTimeout }) {
  let timer, work = Promise.resolve(), stopped = false, cancelling = false, failures = 0;
  const controller = new AbortController();
  const signal = controller.signal;
  const current = () => !stopped && isCurrent() && !signal.aborted;
  const get = () => api.get(canvasId, nodeId, id, signal);
  let submitted = false, accepted, cancellation;
  const post = async body => {
    if (cancelling || !current()) throw new DOMException('已停止提交','AbortError');
    submitted = true;
    const response = await api.post(canvasId,nodeId,body,signal);
    validateTextResponse(response,getSubmission(),nodeId,canvasId);
    accepted = response;
    return response;
  };
  const query = async () => {
    if (!current() || cancelling) return;
    if (hidden()) { timer = schedule(tick, 2000); return; }
    try {
      let sub = getSubmission();
      if (!sub) return;
      let response = await recoverTextSubmission({ get, post, body: sub.request, preparing: sub.status === 'preparing' });
      if (!current() || cancelling) return;
      if (!response) {
        await prepare(signal);
        if (!current() || cancelling) return;
        sub = getSubmission();
        response = await recoverTextSubmission({ get, post, body: sub.request, preparing: true });
      }
      if (!current() || cancelling) return;
      validateTextResponse(response, sub, nodeId, canvasId);
      if (['queued', 'running'].includes(response.status)) await active(response);
      else { await finish(response, signal); stopped = true; return; }
      failures = 0;
    } catch (error) {
      if (!current() || cancelling) return;
      failures++;
      // 已受理的任务在暂时不可查询时保留身份，避免停在生成中且不再轮询。
      const confirmed = Boolean(getSubmission()?.taskId || accepted?.task_id);
      const temporary = [408, 429, 503].includes(error.status) || (confirmed && error.status === 404);
      const definitive = !temporary && Boolean(error.status && error.status < 500);
      try { await report(error, definitive, failures); } catch { /* 保留恢复身份，不产生未处理的异步拒绝。 */ }
      if (definitive) return;
    }
    if (current() && !cancelling) timer = schedule(tick, Math.min(60000, 2000 * 2 ** failures));
  };
  function tick() { work = query(); return work; }
  return {
    start: tick,
    dispose() { stopped = true; unschedule(timer); controller.abort(); },
    cancel() {
      if (cancellation) return cancellation;
      if (!current()) return Promise.resolve();
      cancelling = true;
      unschedule(timer);
      cancellation = (async () => {
        try {
          await work;
          if (!current()) return;
          const sub = getSubmission();
          if (!sub) return;
          let response;
          if (accepted && !['queued','running'].includes(accepted.status)) {
            response = accepted;
          } else if (!submitted && !sub.request && !sub.taskId && sub.status === 'preparing') {
            response = { status:'cancelled', canvas_id:canvasId, node_id:nodeId, client_submission_id:id };
          } else {
            response = await api.cancel(canvasId, nodeId, id, signal, accepted?.task_id || sub.taskId);
          }
          if (!current()) return;
          validateTextResponse(response, sub, nodeId, canvasId);
          if (!['cancelled','completed','failed','outcome_unknown'].includes(response.status)) throw new Error('取消尚未确认，请重试');
          await finish(response,signal);
          stopped = true;
        } catch (error) {
          cancelling = false;
          if (current()) timer = schedule(tick,2000);
          throw error;
        } finally { cancellation = undefined; }
      })();
      return cancellation;
    },
  };
}
