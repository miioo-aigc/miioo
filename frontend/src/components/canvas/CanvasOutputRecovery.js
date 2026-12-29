import { apiCanvasNodeResults } from '../../api/canvas.js';
import { restoreDubbing } from '../../utils/dubbingAnnotations.js';
import { normalizeCanvasResultBatch, validateCanvasNodeResults, projectCanvasCurrentResult } from './CanvasNodeResults.js';

function audioLine(output, state, summary) {
  const line = typeof output.transcript === 'string' && output.transcript.trim();
  if (line) return restoreDubbing([output.assetId], line);
  if (output.resultId !== state.currentResultId) return;
  for (const source of [state, summary]) {
    if (source?.outputVersion !== state.outputVersion || source.currentResultId !== output.resultId) continue;
    const current = source.currentResult;
    if (current?.assetId !== output.assetId || (current.resultId && current.resultId !== output.resultId)) continue;
    if (typeof current.transcript === 'string' && current.transcript.trim()) {
      return restoreDubbing([output.assetId], current.transcript.trim());
    }
  }
}

export function projectRemoteOutputs(node, state, summary) {
  if (state.nodeId !== node.id || !Number.isInteger(state.outputVersion)) throw new Error('节点历史版本不匹配');
  const copiedLines = new Map();
  if (node.type === 'audio' && node.data.pendingMediaCopy) {
    for (const batch of node.data.nodeResults?.batches ?? []) {
      for (const result of batch.results) {
        const line = result.transcript || (batch.source === 'generation' && batch.snapshot?.prompt);
        if (typeof line === 'string' && line.trim()) copiedLines.set(result.assetId, line.trim());
      }
    }
  }
  const batches = state.batches.map(batch => {
    const results = batch.outputs.map(o => {
      if (node.type === 'text' && typeof o.text === 'string') return {id:o.resultId,index:o.index,type:'text',content:o.text};
      if (node.type !== 'text' && o.assetId) {
        const transcript = (node.type === 'audio' && audioLine(o, state, summary))
          || copiedLines.get(o.assetId)
          || (node.type === 'audio' && node.data.pendingMediaCopy ? node.data.resultAssetViews?.[o.assetId]?.transcript : undefined);
        return {id:o.resultId,index:o.index,type:node.type,assetId:o.assetId,...(transcript && { transcript })};
      }
      throw new Error('节点结果类型与当前节点不匹配');
    });
    const time = Date.parse(batch.createdAt);
    return normalizeCanvasResultBatch({id:batch.batchId, source:'generation', results,
      requestedCount:Math.max(results.length,...results.map(r=>r.index+1)), submittedAt:time, completedAt:time,
      snapshot:{inputs: batch.usedInputs ?? (results.some(result => result.id === state.currentResultId) ? state.usedInputs : undefined) ?? []},taskIds:[]});
  });
  if (!batches.length) return node;
  const currentResultId = state.currentResultId;
  const nodeResults = validateCanvasNodeResults({version:1,batches,currentResultId,
    selections:currentResultId ? [{resultId:currentResultId,reason:'select'}] : []});
  const projection = projectCanvasCurrentResult(nodeResults);
  if (node.type === 'audio' && projection.asset && projection.asset.asset_id === node.data.asset?.asset_id && node.data.asset.source) {
    projection.asset.source = node.data.asset.source;
  }
  return {...node,data:{...node.data,nodeResults,outputVersion:state.outputVersion,
    ...(node.type==='text'?{content:projection.content}:{asset:projection.asset})}};
}

export async function restoreCanvasOutputs(canvasId,nodes,states,signal,current,read=apiCanvasNodeResults) {
  const byNode = new Map((states || []).map(s=>[s.nodeId,s]));
  const restored = nodes.slice();
  let cursor = 0;
  async function worker() {
    while (cursor < nodes.length && current()) {
      signal?.throwIfAborted();
      const i=cursor++;
      const node=nodes[i];
      const state=byNode.get(node.id);
      if (!state?.currentResultId || state.currentResult?.materialId) continue;
      const history = await read(canvasId,node.id,{signal});
      if (!current()) return;
      if (history.outputVersion < state.outputVersion) throw new Error('画布节点结果版本落后，请重新加载');
      restored[i]=projectRemoteOutputs(node,{...history, usedInputs:history.usedInputs ?? state.usedInputs},state);
    }
  }
  await Promise.all(Array.from({length: Math.min(4,nodes.length)},worker));
  return restored;
}
