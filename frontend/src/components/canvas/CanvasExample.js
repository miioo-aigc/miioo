const text = (...values) => values.find(value => typeof value === 'string' && value.trim()) || '';

export function exampleAsset(file) {
  if (!file?.url) return null;
  return { asset_id: file.id, asset_type: file.type, url: file.url, preview_url: file.url,
    original_url: file.url, thumbnail_url: file.thumbnailUrl, poster_url: file.posterUrl };
}

export function restoreExampleNode(node, state, media) {
  const data = node.data;
  const history = state?.batches?.length ? state : data.nodeResults;
  const id = state?.currentResultId ?? history?.currentResultId;
  const matches = item => id != null && (item.resultId ?? item.id) === id;
  const results = batch => batch.outputs || batch.results || [];
  const batch = history?.batches?.find(item => results(item).some(matches));
  const output = state?.outputs?.find(matches) ?? (batch && results(batch).find(matches))
    ?? (id == null && state?.outputs?.length === 1 ? state.outputs[0] : null);
  const snapshot = output?.inputSnapshot ?? output?.snapshot ?? batch?.snapshot ?? batch?.inputSnapshot
    ?? batch?.input_snapshot ?? state?.inputSnapshot ?? state?.snapshot ?? data.inputSnapshot ?? {};
  const prompt = text(data.prompt, data.promptSnapshot?.requestText, snapshot.displayPrompt, snapshot.prompt,
    output?.prompt, state?.prompt, data.promptSnapshot?.text,
    node.type === 'audio' && output?.transcript);
  const model = text(snapshot.modelName, snapshot.model?.name, snapshot.model, output?.model, state?.model, data.model);
  const inputs = snapshot.inputs ?? snapshot.references ?? [];
  const previewReferences = Array.isArray(inputs) ? inputs.map(input => ({
    nodeId: input.nodeId, content: text(input.content), asset: exampleAsset(media.get(input.assetId ?? input.asset_id)),
  })).filter(item => item.content || item.asset) : [];
  return { ...node, draggable: false, connectable: false, data: { ...data, prompt, model,
    asset: exampleAsset(media.get(output?.assetId ?? data.assetId)),
    previewParams: { ...data.params, ...state?.params, ...output?.params, ...snapshot.params }, previewReferences,
    ...(output?.text != null && { content: output.text }) } };
}
