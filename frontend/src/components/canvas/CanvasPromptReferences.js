/** 将已添加及手动连线的素材适配为创作编辑器候选，身份始终使用源节点 ID。 */
export function getCanvasPromptReferences(nodes, targetId) {
  const target = nodes.find((node) => node.id === targetId);
  const inputs = (target?.data.referenceInputs || []).filter((input) => input.sourceId !== targetId);
  const appendSource = (sourceId) => {
    if (sourceId === targetId || inputs.some((input) => input.sourceId === sourceId)) return;
    const slot = inputs.filter((input) => nodes.find((node) => node.id === input.sourceId)?.type !== 'text').length;
    inputs.push({ sourceId, slot });
  };
  for (const sourceId of target?.data.imageSourceIds || []) {
    appendSource(sourceId);
  }
  for (const sourceId of target?.data.videoSourceIds || []) {
    appendSource(sourceId);
  }
  for (const sourceId of target?.data.textSourceIds || []) {
    appendSource(sourceId);
  }
  return inputs.flatMap(({ sourceId, slot }) => {
    const source = nodes.find((node) => node.id === sourceId);
    if (['text', 'image', 'video'].includes(target?.type) && sourceId !== targetId && source?.type === 'text' && source.data.content?.trim()) {
      return [{ id: sourceId, type: 'text', label: source.data.label, content: source.data.content }];
    }
    if (!['image', 'video', 'audio'].includes(source?.type)) return [];
    const data = source.data;
    const asset = data.asset || { asset_type: source.type };
    const waiting = data.generating || data.generationPending || data.submissionLocked;
    const uploading = asset.uploadStatus === 'uploading' || data.pendingCanvasUpload?.asset?.uploadStatus === 'uploading';
    const reason = waiting ? '参考素材正在生成，请等待生成完成'
      : uploading ? '参考素材正在上传' : data.generationError
      || (['missing', 'forbidden'].includes(asset.availability) ? '参考素材不可用，请替换或移除'
        : !asset.url && !asset.liveMaterialAssetId ? '上游暂无有效结果，请生成或移除参考' : '');
    return [{ id: sourceId, slot, label: data.label, asset, isCurrentNode: false,
      ...(reason ? { reason, pending: Boolean(waiting || uploading) } : {}) }];
  });
}

export function getCanvasPromptFiles(references, nodeType, mode) {
  return references.filter(({ asset, slot, reason }) => asset && (asset.url || reason || asset.liveMaterialAssetId)
    && (nodeType !== 'image' || asset.asset_type === 'image')
    && (!['frame', 'start_end', 'first_frame'].includes(mode) || (slot < (mode === 'first_frame' ? 1 : 2) && asset.asset_type === 'image')))
    .map(({ id, label, asset }) => ({
      ...asset, _uid: id, name: label || asset.name || '参考素材',
      previewUrl: asset.asset_type === 'image' ? asset.url : asset.posterUrl,
    }));
}
