import { readScriptHistory } from './ScriptDialogue.js';
import { validateScriptText } from '../utils/scriptLimits.js';
import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite } from './projectWriteJournal.js';
import { invalidate } from '../utils/cache.js';
import { K } from '../utils/cacheKeys.js';
const path = id => '/api/v1/drama-projects/' + encodeURIComponent(id) + '/script';
export function projectScriptWorkspace(projectId, value) {
  if (!value || !Number.isSafeInteger(value.revision) || value.revision < 1 || typeof value.text !== 'string'
    || !['draft', 'dialogue', 'structured', 'published'].includes(value.stage)) throw new Error('剧本工作区响应异常');
  const source = value.sources?.[0] || value.source;
  return { ...value, content: value.text,
    script: { ...value, project_id: projectId, content: value.text, draft_revision: value.revision,
      workflow_stage: value.stage, source_type: source?.kind === 'xlsx_import' ? 'storyboard_upload' : source?.kind === 'upload' ? 'script_upload' : '' },
    active_task: value.activeTasks?.[0] ? projectScriptTask(value.activeTasks[0]) : null,
    storyboard_file: source?.kind === 'xlsx_import' ? { file_name: source.filename, file_id: source.assetId } : null,
  };
}
export async function readScriptWorkspace(projectId, { signal, includeHistory = true } = {}) {
  const generation = getAuthSessionGeneration();
  const result = await requestJson(path(projectId), { signal });
  assertAuthSessionGeneration(generation);
  const projected = projectScriptWorkspace(projectId, result);
  if (includeHistory && result.conversationId) projected.messages = await readScriptHistory(result.conversationId, { signal });
  return projected;
}
/** 工作区修订独立于 Project/Episode 修订，结果未知只允许原参数重放。 */
export async function writeScriptText(projectId, { text, baseRevision, requestId } = {}) {
  if (typeof text !== 'string') throw new Error('剧本正文必须是文本');
  validateScriptText(text.replace(/\r\n?/g, '\n'));
  const generation = getAuthSessionGeneration();
  return runProjectWrite('script-text:' + projectId, { text, baseRevision, requestId }, async (record, save) => {
    if (record.baseRevision === undefined) {
      record.baseRevision = baseRevision ?? (await readScriptWorkspace(projectId)).revision;
      save();
    }
    if (!Number.isSafeInteger(record.baseRevision) || record.baseRevision < 1) throw new Error('请重新读取剧本后保存');
    const value = await requestJson(path(projectId) + '/text', { method: 'PUT', body: {
      requestId: requestId || record.requestId, baseRevision: record.baseRevision, text,
    } });
    assertAuthSessionGeneration(generation);
    const projected = projectScriptWorkspace(projectId, value);
    invalidate(K.script(projectId)); invalidate(K.projectOverview(projectId));
    return projected;
  });
}

export async function readScriptStructure(projectId) {
  try {
    return await requestJson(path(projectId) + '/structure');
  } catch (error) {
    if (error.status === 409 && error.code === 'STRUCTURE_REQUIRED') return { _notFound: true, payload: {} };
    throw error;
  }
}

export async function readScriptRevisions(projectId, { signal } = {}) {
  const value = await requestJson(path(projectId) + '/revisions', { signal });
  if (!Array.isArray(value?.items)) throw new Error('剧本修订列表响应异常');
  return value.items;
}
export async function readScriptRevision(projectId, revisionId, { signal } = {}) {
  const value = await requestJson(path(projectId) + '/revisions/' + encodeURIComponent(revisionId), { signal });
  if (value?.id !== revisionId || typeof value.text !== 'string') throw new Error('剧本修订响应异常');
  return value;
}

/** 工作区修订与结构修订独立，未知结果只重放原输入。 */
export async function writeScriptOperation(projectId, suffix, fields = {}, { method = 'POST', baseRevision, requestId, task = false, includeHistory = true } = {}) {
  return runProjectWrite('script-operation:' + projectId + ':' + suffix, { fields }, async (record, save) => {
    if (record.baseRevision === undefined) {
      record.clientRequestId = requestId || record.requestId;
      record.baseRevision = baseRevision ?? (await readScriptWorkspace(projectId)).revision;
      save();
    }
    const value = await requestJson(path(projectId) + suffix, { method,
      body: { ...fields, requestId: record.clientRequestId || record.requestId, baseRevision: record.baseRevision } });
    if (task && (!value?.id || !value.state)) throw new Error('剧本任务受理结果尚未确认，请使用原输入重试');
    invalidate(K.script(projectId)); invalidate(K.projectOverview(projectId));
    if (task) return projectScriptTask(value);
    const projected = projectScriptWorkspace(projectId, value);
    if (includeHistory && value.conversationId) projected.messages = await readScriptHistory(value.conversationId);
    return projected;
  });
}
export async function adoptLatestScriptTurn(projectId, workspace, currentTurn) {
  const { conversationId, latestCompletedTurnRequestId, revision } = workspace;
  const turnRequestId = currentTurn || latestCompletedTurnRequestId;
  if (!conversationId || !turnRequestId || (currentTurn && latestCompletedTurnRequestId && currentTurn !== latestCompletedTurnRequestId)) {
    throw new Error('无法确认最新一轮剧本，请刷新对话后重试');
  }
  const result = await writeScriptOperation(projectId, '/adoptions', {
    conversationId, turnRequestId, mode: 'replace',
  }, { baseRevision: revision, includeHistory: false });
  if (result.applied === false || !result.text.trim()) throw new Error('最新回复没有完整剧本，请生成完整剧本后再确认');
  return result;
}
export function projectScriptTask(value) {
  if (!value?.id || !['pending', 'running', 'succeeded', 'failed', 'conflicted', 'unknown'].includes(value.state)) throw new Error('剧本任务响应异常');
  return { ...value, task_id: value.id, taskId: value.id, status: value.state,
    error_message: value.errorCode || null, result: value.output };
}
export async function readScriptTask(projectId, taskId, { signal } = {}) {
  return projectScriptTask(await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/tasks/' + encodeURIComponent(taskId), { signal }));
}

export function restoreScriptRevision(projectId, revisionId) {
  return writeScriptOperation(projectId, '/restore', { revisionId });
}
