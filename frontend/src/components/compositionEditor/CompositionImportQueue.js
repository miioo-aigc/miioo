/** 可持续追加的素材导入队列；所有批次共用处理名额，逐项完成、逐项反馈。 */
export function createCompositionImportQueue({ processItem, onChange, onComplete, onError, isCurrent = () => true, concurrency = 3 }) {
  const jobs = new Map();
  const controller = new AbortController();
  let stopped = false;
  let running = 0;
  let sequence = 0;
  const alive = () => !stopped && isCurrent();
  const publish = () => {
    if (alive()) onChange([...jobs.values()].map(({ id, item, state }) => ({
      id, name: item.name, type: item.type,
      label: state === 'queued' ? '等待处理…' : item.source === 'local' ? '上传处理中…' : '添加处理中…',
    })));
  };
  async function run(job) {
    try {
      const result = await processItem(job.item, controller.signal);
      if (alive()) await onComplete(result);
    } catch (error) {
      if (alive() && error.name !== 'AbortError') onError(job.item, error);
    } finally {
      jobs.delete(job.id);
      running--;
      publish();
      pump();
    }
  }
  function pump() {
    if (!alive()) return;
    for (const job of jobs.values()) {
      if (running >= concurrency) break;
      if (job.state !== 'queued') continue;
      job.state = 'running';
      running++;
      // 同批与追加批次共享调度；延后执行，先显示全部占位。
      void Promise.resolve().then(() => {
        if (alive()) return run(job);
      });
    }
    publish();
  }
  return {
    enqueue(items) {
      if (!alive()) return;
      for (const item of items) {
        const id = 'import-' + ++sequence;
        jobs.set(id, { id, item, state: 'queued' });
      }
      pump();
    },
    stop() {
      stopped = true;
      controller.abort();
      jobs.clear();
    },
  };
}
