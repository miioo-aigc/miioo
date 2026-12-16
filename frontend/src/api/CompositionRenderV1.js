import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request';
import { runProjectWrite, readProjectWrite } from './projectWriteJournal';
import { apiResolveMediaAssets } from './MediaAssets';
const root = id => '/api/v1/drama-compositions/' + encodeURIComponent(id) + '/renders';
const scope = id => 'composition-render:' + id;
const states = new Set(['pending','running','succeeded','failed','conflicted','unknown']);
export function validateCompositionRender(value, projectId, compositionId, renderId) {
  if (!value?.id || value.projectId !== projectId || value.compositionId !== compositionId
    || (renderId && value.id !== renderId) || !states.has(value.state)) throw new Error('成片渲染身份或状态异常，请核对原任务');
  return value;
}
export function hasPendingCompositionRender(compositionId) { return Boolean(readProjectWrite(scope(compositionId))); }
export async function submitCompositionRender(projectId, compositionId, baseRevision, onAccepted) {
  const prior = readProjectWrite(scope(compositionId));
  const input = prior ? JSON.parse(prior.fingerprint) : { projectId, compositionId, baseRevision };
  return runProjectWrite(scope(compositionId), input, async (record, save) => {
    const generation=getAuthSessionGeneration();
    if (!record.body) {
      if (!Number.isSafeInteger(baseRevision) || baseRevision < 1) throw new Error('缺少已保存工程修订，请先保存草稿');
      record.body = { requestId: record.requestId, baseRevision }; save();
    }
    const accepted = validateCompositionRender(await requestJson(root(compositionId), { method:'POST', body:record.body }), projectId, compositionId);
    assertAuthSessionGeneration(generation);
    if(accepted.requestId !== record.body.requestId || accepted.baseRevision !== record.body.baseRevision) throw new Error('渲染回执与原请求不一致，请保留原操作核对');
    record.operation = accepted.id; record.accepted = accepted; save();
    // 持久保存受理身份后才能移除写日志；刷新恢复只查原任务。
    await onAccepted?.(accepted);
    return accepted;
  });
}
export async function readCompositionRender(projectId, compositionId, renderId, { signal } = {}) {
  const generation = getAuthSessionGeneration();
  const value = await requestJson(root(compositionId) + '/' + encodeURIComponent(renderId), { signal });
  assertAuthSessionGeneration(generation);
  return validateCompositionRender(value, projectId, compositionId, renderId);
}
export async function resolveCompositionRenderDownload(record) {
  const view = await readCompositionRender(record.projectId, record.compositionId, record.taskId);
  if (view.state !== 'succeeded' || !view.assetId) throw new Error('原渲染尚未产生可下载成片，请继续查询原任务');
  const generation = getAuthSessionGeneration();
  const result = await apiResolveMediaAssets({ dramaProjectId:record.projectId, assetIds:[view.assetId] });
  assertAuthSessionGeneration(generation);
  const asset = result.assets?.find(item => item.assetId === view.assetId && item.available);
  if (!asset?.downloadUrl) throw new Error('成片下载地址暂不可用，请重试下载');
  return { download_url:asset.downloadUrl };
}
