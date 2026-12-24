/** Compatibility for result data only; does not copy nodes or invent task history. */
import { commitCanvasResultBatch, createCanvasNodeResults, normalizeCanvasResultBatch, validateCanvasNodeResults } from './CanvasNodeResults.js';

/** Explicit IDs make migration repeatable. URL-only legacy media fails visibly. */
export function migrateLegacyCanvasResults(node, { batchId, resultId } = {}) {
  if (!['text', 'image', 'video', 'audio'].includes(node?.type)) throw new Error('旧节点类型不支持结果迁移');
  if (node?.data?.nodeResults !== undefined) {
    const state = cloneCanvasNodeResults(node.data.nodeResults);
    if (state.batches.some((batch) => batch.results.some((result) => result.type !== node.type))) throw new Error('节点类型与结果类型不一致');
    return state;
  }
  const data = node.data || {};
  const state = createCanvasNodeResults();
  // 虚拟素材身份不属于普通资产结果协议；后续生成/编辑只迁移新结果。
  if (data.asset?.liveMaterialAssetId) return state;
  if (node.type === 'text' && data.content !== undefined && typeof data.content !== 'string') throw new Error('旧文本正文必须是字符串');
  if (node.type === 'text' ? !data.content?.trim() : !data.asset && !data.assetId) return state;
  const result = node.type === 'text'
    ? { id: resultId, index: 0, type: 'text', content: data.content }
    : { id: resultId, index: 0, type: node.type, assetId: data.asset?.asset_id || data.assetId };
  return commitCanvasResultBatch(state, { id: batchId, source: 'legacy', requestedCount: 1, results: [result] });
}

/** Node-local IDs survive copying; whitelist strips live tasks, URLs and UI state.
 * Historical taskIds and immutable execution snapshots remain as provenance.
 * Copying a whole graph / remapping external references belongs to the caller.
 */
export function cloneCanvasNodeResults(state) {
  validateCanvasNodeResults(state);
  state = repairHistoryImport(state);
  return { version: 1, batches: state.batches.map(normalizeCanvasResultBatch),
    currentResultId: state.currentResultId,
    selections: state.selections.map(({ resultId, reason }) => ({ resultId, reason })) };
}

// 旧版从生成历史添加时，先迁移了刚赋值的素材，再提交了同一素材。
function repairHistoryImport(state) {
  const [legacy, imported, ...later] = state.batches;
  if (legacy?.source !== 'legacy' || !legacy.id.startsWith('legacy-')
    || imported?.source !== 'generation' || !/^history-[\da-f-]{36}$/i.test(imported.id)
    || [legacy, imported].some(batch => batch.requestedCount !== 1 || batch.results.length !== 1
      || batch.snapshot != null || batch.taskIds?.length)) return state;
  const [old] = legacy.results;
  const [result] = imported.results;
  if (!old.assetId || old.assetId !== result.assetId || old.type !== result.type
    || old.id !== `legacy-result-${legacy.id.slice(7)}` || result.id !== `${imported.id}-result`) return state;
  const remap = id => id === old.id ? result.id : id;
  return { ...state, batches: [{ ...imported, source: 'upload' }, ...later],
    currentResultId: remap(state.currentResultId),
    selections: state.selections.filter(s => s.resultId !== old.id || s.reason !== 'legacy')
      .map(s => ({ ...s, resultId: remap(s.resultId) })) };
}
