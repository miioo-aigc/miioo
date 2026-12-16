import { apiCanvasNodeResults } from '../../api/canvas.js';

export async function saveCanvasSelection(canvasId, node, resultId, current, request = apiCanvasNodeResults) {
  const history = node.data.nodeResults;
  const local = history?.batches.flatMap(batch => batch.results).find(item => item.id === resultId);
  if (!local || !current()) throw new Error('节点内容已变化，请重新选择');
  const server = await request(canvasId, node.id);
  if (!current()) return null;
  const outputs = server.batches.flatMap(batch => batch.outputs);
  const direct = outputs.find(item => item.resultId === resultId);
  const matches = direct ? [direct] : outputs.filter(item => local.assetId && item.assetId === local.assetId);
  if (matches.length !== 1) throw new Error('无法唯一匹配服务端结果，已保留当前选择');
  if (direct && ((local.assetId && direct.assetId !== local.assetId) || (local.type === 'text' && direct.text !== local.content))) {
    throw new Error('节点结果与所选内容不匹配');
  }
  const target = matches[0].resultId;
  if (server.currentResultId === target) return server;
  if (!Number.isInteger(server.outputVersion) || (Number.isInteger(node.data.outputVersion) && node.data.outputVersion !== server.outputVersion)) {
    throw new Error('节点结果已更新，请刷新后重试');
  }
  const saved = await request(canvasId,node.id,{resultId:target,expectedOutputVersion:server.outputVersion});
  if (!current()) return null;
  if (saved.currentResultId !== target || !Number.isInteger(saved.outputVersion)) throw new Error('切换结果尚未确认');
  return saved;
}
