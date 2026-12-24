import { requestJson } from './request.js';
import { apiUploadMediaAsset, apiResolveMediaAssets } from './MediaAssets.js';
import { runProjectWrite } from './projectWriteJournal.js';
import { SCRIPT_FILE_BYTES, SCRIPT_FILE_ERROR } from '../utils/scriptLimits.js';
const root = id => '/api/v1/drama-projects/' + encodeURIComponent(id);
export async function importScriptSource(projectId, file, storyboard = false) {
  if (!file) throw new Error('请选择要导入的文件');
  if (storyboard && file.size > 16 * 1024 * 1024) throw new Error('分镜表格不能超过 16 MiB');
  if (!storyboard && file.size > SCRIPT_FILE_BYTES) throw new Error(SCRIPT_FILE_ERROR);
  const extension = file.name.split('.').at(-1).toLowerCase();
  if (!(storyboard ? ['xlsx'] : ['txt', 'md', 'markdown', 'docx', 'pdf']).includes(extension)) throw new Error('请选择支持的文件，旧版 doc 请先转换为 docx');
  const mime = { txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  return runProjectWrite('script-import:' + projectId, { name: file.name, size: file.size, modified: file.lastModified, storyboard }, async (record, save) => {
    if (!record.assetId) {
      const upload = file.type ? file : new File([file], file.name, { type: mime[extension], lastModified: file.lastModified });
      record.assetId = (await apiUploadMediaAsset(upload)).assetId; save();
    }
    if (record.baseRevision === undefined) { record.baseRevision = (await requestJson(root(projectId) + '/script')).revision; save(); }
    try {
      return await requestJson(root(projectId) + (storyboard ? '/storyboard-imports' : '/script/sources'), { method: 'POST',
        body: { requestId: record.requestId, baseRevision: record.baseRevision, assetId: record.assetId } });
    } catch (error) {
      if (storyboard || (error.status >= 400 && error.status < 500 && error.status !== 408)) throw error;
      // 响应丢失时，只恢复本次文件已写入的新版本，不能拿旧正文确认。
      const workspace = await requestJson(root(projectId) + '/script').catch(() => null);
      const source = workspace?.sources?.[0] || workspace?.source;
      if (source?.assetId === record.assetId && workspace.revision === record.baseRevision + 1
          && workspace.text?.trim() && !workspace.structure && !workspace.activeTasks?.length) return workspace;
      throw error;
    }
  });
}
export async function downloadScriptSource(projectId, { onProgress } = {}) {
  const workspace = await requestJson(root(projectId) + '/script');
  const source = (workspace.sources || []).find(item => item.kind === 'xlsx_import');
  if (!source?.assetId) throw new Error('没有可下载的分镜源文件');
  const resolved = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: [source.assetId] });
  const asset = resolved.assets?.find(item => item.assetId === source.assetId && item.available);
  if (!asset?.downloadUrl) throw new Error('源文件暂不可下载');
  const response = await fetch(asset.downloadUrl, { credentials: 'omit' });
  if (!response.ok) throw new Error('源文件下载失败，请重试');
  const blob = await response.blob(); onProgress?.(100); return blob;
}
