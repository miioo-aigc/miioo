// 请求幂等与版本串行由 CanvasSaveSession 负责。
// 只缓存变更检测所需的内容，不给实际提交复用旧文档。
export function createCanvasChangeKey(serialize) {
  let previous;
  return (nodes, edges, viewport) => {
    if (!previous || previous.nodes !== nodes || previous.edges.length !== edges.length ||
      !edges.every(({ source, target, type }, index) => {
        const edge = previous.edges[index];
        return edge.source === source && edge.target === target && edge.type === type;
      })) {
      const content = JSON.stringify(serialize(nodes, edges, null));
      // 与保存回执的整份文档字符串保持逐字一致。
      if (!content.endsWith(',"viewport":null}')) return JSON.stringify(serialize(nodes, edges, viewport));
      previous = { nodes, edges: edges.map(({ source, target, type }) => ({ source, target, type })),
        prefix: content.slice(0, -5) };
    }
    return previous.prefix + JSON.stringify(viewport ?? { x: 0, y: 0, zoom: 1 }) + '}';
  };
}

export function createCanvasAutosave({ schedule = setTimeout, cancel = clearTimeout, onError, onState = () => {} }) {
  let current;
  let saved;
  let persist;
  let writable = false;
  let timer;
  let running = null;
  let disposed = false;
  let state = 'idle';
  let statusTimer;
  let requests = 0;
  let blockedKey;
  let conflict = false;
  const publish = (next) => {
    if (disposed) return;
    cancel(statusTimer);
    statusTimer = undefined;
    state = next;
    onState(next);
  };
  queueMicrotask(() => { if (!disposed) onState(state); });
  const dirty = () => current !== undefined && (current !== saved || running !== null);
  const clear = () => { cancel(timer); timer = undefined; };
  const flush = async () => {
    clear();
    if (disposed) return false;
    if (running) return running;
    if (current === saved) return true;
    if (!writable) return false;
    running = Promise.resolve().then(() => disposed ? false : persist());
    try { return await running; }
    catch (error) { blockedKey = current; conflict = error.status === 409; clear(); throw error; }
    finally { running = null; }
  };
  const update = (key, canSave, save) => {
    if (disposed) return;
    persist = save;
    writable = canSave;
    if (current === undefined) saved = key;
    const changed = current !== key;
    current = key;
    if (changed || !canSave) clear();
    if (changed) blockedKey = undefined;
    if (changed) publish(requests ? 'saving' : current === saved ? 'idle' : 'pending');
    if (current !== saved && !conflict && current !== blockedKey && canSave && timer === undefined) {
      timer = schedule(() => {
        timer = undefined;
        if (running) {
          running.finally(() => {
            if (!disposed) update(current, writable, persist);
          }).catch(() => {});
          return;
        }
        flush().catch((error) => { if (!disposed) onError(error); });
      }, 1000);
    }
  };
  return {
    dirty, flush, update,
    start() { if (!disposed) { requests++; publish('saving'); } },
    fail() { if (!disposed) { requests = Math.max(0, requests - 1); publish('error'); } },
    acknowledge(key) {
      if (disposed) return;
      conflict = false;
      blockedKey = undefined;
      saved = key;
      const completed = requests > 0;
      requests = Math.max(0, requests - 1);
      if (requests) publish('saving');
      else if (current !== undefined && current !== saved) {
        publish('pending');
        // 撤销回到上次保存状态时定时器已取消，迟到的删除回执会让画布再次变脏。
        update(current, writable, persist);
      }
      else if (completed) {
        publish('success');
        statusTimer = schedule(() => { if (state === 'success') publish('idle'); }, 1000);
      }
    },
    dispose() { disposed = true; clear(); cancel(statusTimer); },
  };
}
// 仅后端已受理的任务能在重新进入画布时恢复。
export function awaitingCanvasSubmission(node) {
  const data = node.data || {};
  const text = data.textSubmission;
  if (node.type === 'text' && ['preparing', 'queued', 'running'].includes(text?.status)) {
    return !text.taskId || text.status === 'preparing';
  }
  if (!data.generating && !data.generationPending && !data.submissionLocked) return false;
  return Boolean(data.submissionLocked || !data.generationTaskIds?.some(Boolean));
}

