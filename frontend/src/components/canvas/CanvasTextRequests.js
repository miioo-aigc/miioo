/** 独立结果任务登记；素材使用发送快照，删除素材不取消其他结果任务。 */
export function createCanvasTextRequests() {
  const pending = new Map();
  return {
    get size() { return pending.size; },
    start(plan) {
      if (pending.size >= 5) throw new Error('最大请求数为5，请稍后再试。');
      const siblings = [...pending.values()].filter(entry => entry.plan.resultId === plan.resultId);
      if (siblings.some(entry => !plan.media || !entry.plan.media || !entry.plan.taskIds?.length)) throw new Error('该节点正在创作，请稍后再试。');
      if (plan.media) {
        plan.group = siblings[0]?.plan.group ?? { order: [], outputs: new Set() };
        plan.group.order.push(plan.requestId);
        plan.concurrent = siblings.length > 0;
      }
      const controller = new AbortController();
      pending.set(plan.requestId, { plan, controller });
      return controller;
    },
    finish: (requestId) => pending.delete(requestId),
    reconcile(nodes) {
      for (const [id, { plan, controller }] of pending) {
        const resultIds = plan.resultIds || [plan.resultId];
        const hasResult = nodes.some((node) => resultIds.includes(node.id) && (node.data.generationRequestId === id
          || (plan.media && plan.taskIds?.length && node.type === plan.media)));
        if (!hasResult) {
          controller.abort();
          pending.delete(id);
        }
      }
    },
    abortAll() {
      pending.forEach(({ controller }) => controller.abort());
      pending.clear();
    },
  };
}
