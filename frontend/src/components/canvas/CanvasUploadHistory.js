export function pendingMediaResults(node) {
  if (!['image', 'video', 'audio'].includes(node.type)) return [];
  const history = node.data.nodeResults;
  if (node.data.pendingMediaCopy && node.data.asset?.asset_id) {
    if (!history) return [{ assetId: node.data.asset.asset_id }];
    return history.batches.flatMap(batch => batch.results).filter(result => result.assetId)
      .sort((a, b) => Number(a.id === history.currentResultId) - Number(b.id === history.currentResultId));
  }
  if (!history?.batches.some(batch => batch.source === 'upload' && batch.results.some(r => r.id === history.currentResultId))) return [];
  return history.batches.filter(batch => ['legacy', 'upload'].includes(batch.source))
    .flatMap(batch => batch.results).filter(result => result.assetId)
    .sort((a, b) => Number(a.id === history.currentResultId) - Number(b.id === history.currentResultId));
}

// 同一节点的写入在画布保存队列中串行执行。重试时先读取已确认的结果。
export async function syncMediaResults(node, read, append, current, savedCanvas) {
  const pending = pendingMediaResults(node);
  if (!pending.length) return null;
  const check = () => {
    if (!current()) throw new Error('节点内容已变化，请重新保存');
  };
  check();
  let state;
  if (node.data.pendingMediaCopy && savedCanvas) {
    if (!savedCanvas.document.records.some(record => record.id === node.id)) {
      throw new Error('目标画布尚未保存媒体节点，请重试保存');
    }
    const remote = savedCanvas.nodeStates?.find(item => item.nodeId === node.id);
    // 新节点可能尚未建立结果记录。用版本 0 登记，已有版本仍先读取以避免重复导入。
    if (!remote || (remote.outputVersion === 0 && !remote.currentResultId)) {
      state = { outputVersion: 0, batches: [] };
    }
  }
  state ??= await read();
  check();
  const outputs = () => state.batches.flatMap(batch => batch.outputs);
  const selected = () => outputs().find(o => o.resultId === state.currentResultId);
  const known = new Set(node.data.nodeResults?.batches.flatMap(batch => batch.results.map(r => r.id)));
  const available = outputs().filter(o => !known.has(o.resultId));
  const missing = pending.filter(result => {
    const index = available.findIndex(o => o.assetId === result.assetId);
    if (index < 0) return true;
    available.splice(index, 1);
    return false;
  });
  let version = state.outputVersion;
  if (!Number.isInteger(version) || version < (node.data.outputVersion ?? 0)
    || (version > (node.data.outputVersion ?? 0) && state.currentResultId && !pending.some(r => r.assetId === selected()?.assetId))) {
    throw new Error('节点结果已更新，请刷新后重试');
  }
  const target = pending.at(-1).assetId;
  // 旧文档可能只有当前素材 B，补回 A 后需要重新选中 B。
  for (const result of missing) {
    version = await append(result.assetId, version);
    check();
  }
  if (missing.length) {
    state = await read();
    check();
  }
  if (state.outputVersion !== version || pending.some(r => !outputs().some(o => o.assetId === r.assetId))) {
    throw new Error('素材历史版本尚未保存，请重试');
  }
  if (selected()?.assetId !== target) {
    const matches = outputs().filter(o => o.assetId === target);
    if (matches.length !== 1) throw new Error('当前素材版本无法确认，请刷新后重试');
    state = await read({ resultId: matches[0].resultId, expectedOutputVersion: version });
    check();
    if (selected()?.assetId !== target) throw new Error('素材选择尚未确认');
  }
  return state;
}
