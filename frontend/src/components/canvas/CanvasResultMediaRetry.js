import { mergeCanvasResolvedAssetViews } from './CanvasOperationGuards.js';

function sameView(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const keys = (value) => Object.keys(value).filter((key) => value[key] !== undefined).sort();
  const leftKeys = keys(left);
  const rightKeys = keys(right);
  if (leftKeys.length !== rightKeys.length || leftKeys.some((key, index) => key !== rightKeys[index])) return false;
  return leftKeys.every((key) => left[key] === right[key]);
}

function findTarget(nodes, nodeId, resultId) {
  const node = nodes.find((item) => item.id === nodeId);
  if (!node || !['image', 'video', 'audio'].includes(node.type)) return null;
  const results = node.data?.nodeResults?.batches?.flatMap((batch) => batch.results || []) || [];
  const result = results.find((item) => item.id === resultId);
  if (!result?.assetId || result.type !== node.type) return null;
  return { node, result, assetId: result.assetId };
}

/** 历史结果失效时只重新解析运行态素材视图，不改变结果顺序、当前结果或生成状态。 */
export function createCanvasResultMediaRetry({
  canvasId, getOwner, getAuthSessionGeneration, getNodes, setNodes, resolveNodes, recordRevision,
}) {
  const inflight = new Map();
  const resolving = new Map();

  function resolveNode(node) {
    if (resolving.has(node.id)) return resolving.get(node.id);
    const task = Promise.resolve().then(() => resolveNodes([node])).then((resolved) => {
      const enriched = resolved.find((item) => item.id === node.id);
      if (!enriched) throw new Error('素材解析结果缺少当前节点');
      return enriched;
    });
    resolving.set(node.id, task);
    const clear = () => {
      if (resolving.get(node.id) === task) resolving.delete(node.id);
    };
    task.then(clear, clear);
    return task;
  }

  async function retry(nodeId, resultId) {
    const owner = getOwner();
    const auth = getAuthSessionGeneration();
    const active = () => Boolean(owner) && owner.canvasId === canvasId
      && owner === getOwner() && auth === getAuthSessionGeneration();
    const ensureActive = () => {
      if (!active()) throw new Error('画布会话已变化，请重新打开历史版本');
    };
    ensureActive();

    const target = findTarget(getNodes(), nodeId, resultId);
    if (!target) throw new Error('当前结果已不存在，无法恢复素材');
    const key = JSON.stringify([canvasId, nodeId, target.assetId]);
    if (inflight.has(key)) return inflight.get(key);

    const task = (async () => {
      // 同一节点的多个失效结果共享一次解析请求，回写时仍按各自资产分别确认。
      const enriched = await resolveNode(target.node);
      ensureActive();
      const view = enriched?.data.resultAssetViews?.[target.assetId];
      if (!view) throw new Error('素材解析结果缺少当前结果');

      const latest = findTarget(getNodes(), nodeId, resultId);
      if (!latest || latest.assetId !== target.assetId) throw new Error('当前结果已变化，已停止恢复素材');
      const accepted = setNodes((current) => current.map((node) => (
        node.id === nodeId ? mergeCanvasResolvedAssetViews(node, enriched) : node
      )), { record: false, origin: 'system' });
      if (accepted === false) {
        const applied = findTarget(getNodes(), nodeId, resultId)?.node.data.resultAssetViews?.[target.assetId];
        if (!sameView(applied, view)) throw new Error('当前节点已锁定，请稍后重试恢复素材');
      }
      recordRevision?.(nodeId, target.assetId);
      return {
        available: ['ready', 'trashed'].includes(view.availability) && Boolean(view.url),
        availability: view.availability,
      };
    })();
    inflight.set(key, task);
    try {
      return await task;
    } finally {
      if (inflight.get(key) === task) inflight.delete(key);
    }
  }

  return retry;
}
