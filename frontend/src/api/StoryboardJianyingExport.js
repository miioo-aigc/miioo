import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite } from './projectWriteJournal.js';
import { apiResolveMediaAssets } from './MediaAssets.js';

/** 分镜导出冻结当前分集定稿；工程导出冻结指定草稿，不按已加载行截取。 */
export async function exportStoryboardJianying(projectId, episodeId, { compositionId, baseRevision, onReady } = {}) {
  if (!projectId || !episodeId) throw new Error('缺少导出所属项目或分集');
  if (compositionId && (!Number.isSafeInteger(baseRevision) || baseRevision < 1)) throw new Error('缺少已保存工程修订，请先保存工程');
  const generation = getAuthSessionGeneration();
  const root = '/api/v1/drama-episodes/' + encodeURIComponent(episodeId) + '/jianying-exports';
  return runProjectWrite('shot-jianying:' + projectId + ':' + episodeId + (compositionId ? ':' + compositionId : ''), { projectId, episodeId, ...(compositionId ? {compositionId,baseRevision} : {}) }, async (record, save) => {
    const recovering = Boolean(record.accepted);
    if (!record.accepted) {
      record.accepted = await requestJson(root, { method: 'POST', body: { requestId: record.requestId, format: 'jypack',
        ...(compositionId ? {compositionId,baseRevision} : {}) } });
      record.operation = record.accepted.id; save();
    }
    let view = record.accepted;
    const exportId = record.accepted.id;
    if (recovering) view = await requestJson(root + '/' + encodeURIComponent(view.id));
    const started = Date.now();
    while (true) {
      assertAuthSessionGeneration(generation);
      if (!exportId || view.id !== exportId || view.projectId !== projectId || view.episodeId !== episodeId
        || view.requestId !== record.requestId
        || (compositionId && (view.compositionId !== compositionId || view.source !== 'composition'))
        || !['pending','running','succeeded','failed','conflicted','unknown'].includes(view.state)) throw new Error('剪映导出归属或状态异常，保留原请求');
      if (view.state === 'succeeded') break;
      if (['failed','conflicted'].includes(view.state)) throw Object.assign(new Error('剪映导出失败：' + (view.errorCode || view.state)), { status: 409, operationTerminal: true });
      if (view.state === 'unknown' || Date.now() - started > 1800000) throw new Error('导出结果尚未确认，原导出已保留，请重试查询');
      await new Promise(resolve => setTimeout(resolve, 2000));
      assertAuthSessionGeneration(generation);
      view = await requestJson(root + '/' + encodeURIComponent(view.id));
    }
    if (!view.assetId) throw new Error('导出缺少资产编号，保留原任务');
    const result = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: [view.assetId] });
    assertAuthSessionGeneration(generation);
    const asset = result.assets?.find(item => item.assetId === view.assetId && item.available);
    if (!asset?.downloadUrl) throw new Error('导出文件暂不可下载，请重试读取原导出');
    const ready = { url: asset.downloadUrl, filename: view.filename || '剪映工程包.zip' };
    // 工程下载失败时保留原导出记录；重试只读原任务并重签，不重建工程包。
    await onReady?.(ready);
    return ready;
  });
}
