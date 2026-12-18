// 每个名额包含两层背景，队列仅用于装饰，不参与任务调度。
export function createAnimationBudget(limit = 3) {
  const queue = new Set();
  let disabled = false;
  function notify() {
    let index = 0;
    for (const listener of queue) listener(!disabled && index++ < limit);
  }
  return {
    subscribe(listener) {
      queue.add(listener);
      notify();
      return () => { if (queue.delete(listener)) notify(); };
    },
    disable() {
      disabled = true;
      notify();
    },
  };
}

export const generationBudget = createAnimationBudget();
