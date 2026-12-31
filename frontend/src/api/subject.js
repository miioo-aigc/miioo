import { submitSubjectBatch, observeSubjectBatch } from './SubjectBatchGeneration.js';
import { apiResolveMediaAssets } from './MediaAssets.js';
import { generateSubject } from './SubjectGeneration.js';
import { readSubjectList, readSubjectEditor, readSubjectCandidates, createSubjectRecord, updateSubjectRecord, deleteSubjectRecord, writeSubjectMedia, addSubjectCandidate, uploadSubjectMedia, setSubjectPrimaryByUrl, setSubjectPrimaryByCandidate } from './DramaSubjects.js';
import { runProjectWrite } from './projectWriteJournal.js';
import { requestJson } from './request.js';
import { importScriptSource, downloadScriptSource } from './ScriptImports.js';
import { streamScriptDialogue, stopScriptDialogue } from './ScriptDialogue.js';
import { apiListModels } from './config.js';
import { readScriptWorkspace, writeScriptText, readScriptStructure, writeScriptOperation, readScriptTask, projectScriptTask } from './ScriptWorkspace.js';
const BASE = import.meta.env.VITE_API_BASE_URL;


// 确认接口当前由后端 script_structure_service 支持的结构协议版本。
export const SCRIPT_SCHEMA_VERSION = 'script_structure.v1';

import { authFetch, authFetchForm } from './request.js';

import { invalidate } from '../utils/cache.js';
import { K, MEDIUM } from '../utils/cacheKeys.js';
import { readResponseBlobWithProgress } from '../utils/responseBlobProgress';

// 主体写操作后统一失效该项目的主体缓存 + 概览（概览含主体进度）
// 主体的候选图/参考图（生成、上传、绑定、设定稿、删除）都会同步影响
// 资产库-项目资产（按 subject_id 聚合的 category 资产），因此一并失效项目资产缓存，
// 避免资产库开启状态下看到旧数据。
function invalidateSubjects(projectId) {
  invalidate(K.subjectsPrefix(projectId));
  invalidate(K.subjectDetailPrefix(projectId));
  invalidate(K.projectOverview(projectId));
  invalidate(K.projectAssets(projectId), MEDIUM.CONTENT);
  invalidate(K.storyboardPagePrefix(projectId));
}

export async function apiGetSubjects(projectId, options = {}) { return readSubjectList(projectId, options); }
export async function apiGetSubjectsPage(projectId, options = {}) {
  const list = await readSubjectList(projectId, options);
  return { list, nextOffset: null, hasMore: false, total: list.length };
}
export async function apiGetSubjectDetail(projectId, subjectId) { return readSubjectEditor(projectId, subjectId); }

export async function apiCreateSubject(projectId, data) {
  const result = await createSubjectRecord(projectId, data); invalidateSubjects(projectId); return result;
}
export async function apiUpdateSubject(projectId, subjectId, data) {
  if (data.candidate_id && Object.keys(data).every(key => ['candidate_id', 'image_url'].includes(key))) {
    const result = await setSubjectPrimaryByCandidate(projectId, subjectId, data.candidate_id); invalidateSubjects(projectId); return result;
  }
  if (Object.keys(data).length === 1 && data.image_url) {
    const result = await setSubjectPrimaryByUrl(projectId, subjectId, data.image_url); invalidateSubjects(projectId); return result;
  }
  const result = await updateSubjectRecord(projectId, subjectId, data); invalidateSubjects(projectId); return result;
}
export async function apiDeleteSubject(projectId, subjectId) {
  const result = await deleteSubjectRecord(projectId, subjectId); invalidateSubjects(projectId); return result;
}

export async function apiDuplicateSubject(projectId, subjectId, { target_episode_id, as_global } = {}) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}/subjects/${subjectId}/duplicate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target_episode_id, as_global }),
  });
  invalidateSubjects(projectId);
  return res.json();
}


// ── 主体图片 ──────────────────────────────────────────────────────────────────

export async function apiGetSubjectImages(projectId, subjectId) {
  return (await readSubjectCandidates(projectId, subjectId)).items;
}

export async function apiUploadSubjectCandidateImage(projectId, subjectId, file) {
  const result = await uploadSubjectMedia(projectId, subjectId, file); invalidateSubjects(projectId); return result;
}
export async function apiAddSubjectImageFromAsset(projectId, subjectId, assetId) {
  const result = await addSubjectCandidate(projectId, subjectId, assetId, 'library_selected'); invalidateSubjects(projectId); return result;
}

export async function apiGenerateSubjectImage(projectId, subjectId, params) {
  const result = await generateSubject(projectId, subjectId, params); invalidateSubjects(projectId); return result;
}

export async function apiDeleteSubjectImage(projectId, subjectId, imageId) {
  const result = await writeSubjectMedia(projectId, subjectId, '/candidates/' + encodeURIComponent(imageId), 'DELETE'); invalidateSubjects(projectId); return result;
}
export async function apiSetPrimarySubjectImage(projectId, subjectId, imageId) {
  const result = await writeSubjectMedia(projectId, subjectId, '/primary', 'PUT', { candidateId: imageId }); invalidateSubjects(projectId); return result;
}
export async function apiUnsetPrimarySubjectImage(projectId, subjectId) {
  const result = await writeSubjectMedia(projectId, subjectId, '/primary', 'DELETE'); invalidateSubjects(projectId); return result;
}
export async function apiUploadSubjectReferenceImage(projectId, subjectId, file) {
  const result = await uploadSubjectMedia(projectId, subjectId, file, true); invalidateSubjects(projectId); return result;
}
export async function apiBindSubjectReferenceImages(projectId, subjectId, { asset_ids = [], primary_asset_id = null }) {
  const result = await writeSubjectMedia(projectId, subjectId, '/references', 'PUT', { assetIds: asset_ids, primaryAssetId: primary_asset_id }); invalidateSubjects(projectId); return result;
}

export async function apiDownloadSubjectImage(projectId, subjectId, imageId, { onProgress } = {}) {
  const candidate = (await readSubjectCandidates(projectId, subjectId)).items.find(item => item.id === imageId);
  if (!candidate?.assetId) throw new Error('候选图片不存在');
  const resolved = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: [candidate.assetId] });
  const asset = resolved.assets?.find(item => item.assetId === candidate.assetId && item.available);
  if (!asset?.downloadUrl) throw new Error('候选图片下载地址尚未就绪');
  const response = await fetch(asset.downloadUrl, { credentials: 'omit' });
  if (!response.ok) throw new Error('图片下载失败，请重试');
  return readResponseBlobWithProgress(response, onProgress);
}

// ── 批量生成 ──────────────────────────────────────────────────────────────────

export async function apiBatchGenerate(projectId, params) { return submitSubjectBatch(projectId, params); }
export async function apiBatchGenerateStream(projectId, params, callbacks) {
  const result = await observeSubjectBatch(projectId, params, callbacks); invalidateSubjects(projectId); return result;
}

export async function apiUpdateSubjectCompat(subjectId, data) {
  console.warn('[api] apiUpdateSubject 缺少 projectId，调用方应改用 apiUpdateSubject(projectId, subjectId, data)');
  return { id: subjectId, ...data };
}

// ── 剧集 ──────────────────────────────────────────────────────────────────────

export function normalizeEpisodeListResponse(payload) {
  if (Array.isArray(payload)) return payload;

  // 兼容网关统一响应包装和旧版接口返回结构；剧集列表的唯一来源仍是 episodes 接口。
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
  const list = Array.isArray(data)
    ? data
    : data?.items || data?.list || data?.episodes || data?.result;

  if (!Array.isArray(list)) return [];

  return [...list].sort((a, b) => {
    const numberOf = (item) => Number(item?.episode_number ?? item?.episodeNumber ?? item?.number ?? 0);
    return numberOf(a) - numberOf(b);
  });
}

export async function apiGetEpisodes(projectId) {
  const result = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/episodes');
  if (!Array.isArray(result?.items)) throw new Error('分集列表响应异常');
  return result.items.map(item => ({ ...item, project_id: item.projectId, episode_number: item.episodeNumber, content: item.text }));
}

export async function apiCreateEpisode(projectId, { title, episode_number, content, summary }) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}/episodes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, episode_number, content, summary }),
  });
  invalidate(K.episodes(projectId));
  invalidate(K.projectOverview(projectId));
  return res.json();
}

export async function apiUpdateEpisode(projectId, episodeId, data) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}/episodes/${episodeId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  invalidate(K.episodes(projectId));
  invalidate(K.projectOverview(projectId));
  return res.json();
}

export async function apiDeleteEpisode(projectId, episodeId) {
  await authFetch(`${BASE}/api/projects/${projectId}/episodes/${episodeId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
  });
  invalidate(K.episodes(projectId));
  invalidate(K.projectOverview(projectId));
  // 剧集删除会级联影响该剧集下的分镜
  invalidate(K.storyboardsPrefix(projectId));
  invalidate(K.storyboardPagePrefix(projectId));
}

export async function apiGenerateEpisodeScript(projectId, episodeId, { prompt, model }) {
  const res = await authFetch(
    `${BASE}/api/projects/${projectId}/episodes/${episodeId}/generate`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, model }),
    }
  );
  invalidate(K.episodes(projectId));
  invalidate(K.projectOverview(projectId));
  return res.json();
}

export async function apiUploadEpisodeScript(projectId, episodeId, file) {
  const form = new FormData();
  form.append('file', file);
  const res = await authFetchForm(
    `${BASE}/api/projects/${projectId}/episodes/${episodeId}/upload`,
    { method: 'POST', body: form }
  );
  invalidate(K.episodes(projectId));
  invalidate(K.projectOverview(projectId));
  return res.json();
}

// ── 剧本工作区 ────────────────────────────────────────────────────────────────

export async function apiGetScriptWorkspace(projectId, { signal, includeHistory = true } = {}) {
  return readScriptWorkspace(projectId, { signal, includeHistory });
}

export async function apiReopenScriptDialogue(projectId, { expected_draft_revision, client_request_id } = {}) {
  const result = await writeScriptOperation(projectId, '/reopen', {}, { baseRevision: expected_draft_revision, requestId: client_request_id });
  if (result?.script?.project_id !== projectId || result?.stage !== 'dialogue') throw new Error('服务端尚未确认恢复对话，请重新读取后再试');
  return result;
}
export async function apiConfirmScriptWorkspace(projectId, { expected_draft_revision, model, modelRef, client_request_id } = {}) {
  try {
    return await writeScriptOperation(projectId, '/confirm', { modelRef: await resolveScriptModel(modelRef || model) }, { baseRevision: expected_draft_revision, requestId: client_request_id, task: true });
  } catch (error) {
    if (error.code === 'MODEL_CONTEXT_WINDOW_REQUIRED') error.message = '所选模型缺少上下文窗口配置，暂时无法解构剧本。请由后端补齐该模型的上下文窗口配置，或选择已配置的模型后重试';
    if (error.code === 'MODEL_CONTEXT_BUDGET_INSUFFICIENT') error.message = '所选模型的上下文容量不足以完成本次剧本解构，请选择上下文容量更大的模型后重试';
    throw error;
  }
}
async function resolveScriptModel(model) {
  const models = await apiListModels({ category: 'chat', availableOnly: true, fresh: true });
  const selected = model ? models.find(item => item.modelRef === model || item.model_id === model || item.id === model)
    : models.find(item => item.is_default);
  if (!selected?.modelRef) throw new Error('请先在 API 配置中设置可用的默认文本模型');
  return selected.modelRef;
}

export async function apiGetScriptStructure(projectId) {
  return readScriptStructure(projectId);
}

export async function apiResplitScriptStructure(projectId, { episode_count, instruction = '', model } = {}) {
  return writeScriptOperation(projectId, '/structure/resplit', { modelRef: await resolveScriptModel(model),
    episodeCount: episode_count == null ? null : Number(episode_count), instruction }, { task: true });
}
export async function apiRegenerateScriptEpisode(projectId, itemId, { instruction = '', model } = {}) {
  return writeScriptOperation(projectId, '/structure/items/' + encodeURIComponent(itemId) + '/regenerate',
    { modelRef: await resolveScriptModel(model), instruction }, { task: true });
}
export async function apiPatchScriptStructure(projectId, { expected_revision, operations = [], client_request_id, after_item_id } = {}) {
  return runProjectWrite('script-structure-patch:' + projectId, { operations, after_item_id }, async (record, save) => {
  if (!record.body) {
  const current = await readScriptWorkspace(projectId);
  if (expected_revision != null && current.structure?.revision !== expected_revision) throw Object.assign(new Error('结构已变化，请刷新后重试'), { status: 409, code: 'REVISION_CONFLICT' });
  const items = current.structure?.data?.items || [];
  const mapped = operations.map(operation => {
    if (operation.op) return operation;
    if (operation.type === 'replace_field' && operation.target === 'episode_plots') return { op: 'update', itemId: operation.item_id,
      changes: { [operation.field === 'content' ? 'text' : operation.field]: operation.value } };
    if (operation.type === 'delete_item' && operation.target === 'episode_plots') return { op: 'remove', itemId: operation.item_id };
    if (operation.type === 'reorder_items' && operation.target === 'episode_plots') return { op: 'reorder', itemIds: operation.ordered_item_ids };
    if (operation.type === 'add_item' && operation.target === 'episode_plots') return { op: 'add', index: after_item_id ? items.findIndex(item => item.itemId === after_item_id) + 1 : items.length,
      item: { itemId: crypto.randomUUID(), title: operation.value?.title || '未命名', text: operation.value?.content || '', summary: operation.value?.summary || '' } };
    throw new Error('尚未映射的剧本结构操作，未提交修改');
  });
  record.body = { operations: mapped, baseRevision: current.revision, requestId: client_request_id || record.requestId };
  save();
  }
  const result = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/script/structure', { method: 'PATCH', body: record.body });
  if (!Number.isSafeInteger(result?.revision) || !result.structure) throw new Error('结构保存结果尚未确认，请使用原输入重试');
  invalidate(K.script(projectId)); invalidate(K.projectOverview(projectId));
  return result;
  });
}
export async function apiGetScriptTask(projectId, taskId, options) { return readScriptTask(projectId, taskId, options); }

/** 发布结构化剧本，同步返回工作区；保留已有下游。 */
export async function apiPublishScriptStructure(projectId, { expected_revision, impact_policy = 'reject', client_request_id } = {}) {
  const current = await readScriptWorkspace(projectId);
  if (expected_revision != null && current.structure?.revision !== expected_revision) throw Object.assign(new Error('结构已变化，请刷新后重试'), { status: 409, code: 'REVISION_CONFLICT' });
  if (current.stage === 'published' && impact_policy !== 'archive_removed') return current;
  if (!['reject', 'preserve_downstream', 'archive_removed'].includes(impact_policy)) throw new Error('未确认的下游影响策略');
  return writeScriptOperation(projectId, '/structure/publish', { impactPolicy: impact_policy === 'reject' ? 'preserve_downstream' : impact_policy },
    { baseRevision: current.revision, requestId: client_request_id });
}

/** 按正式分集异步提取角色、场景和道具主体。 */
export async function apiExtractSubjectsByEpisodes(projectId, { episode_ids = [], model, client_request_id } = {}) {
  const workspace = await readScriptWorkspace(projectId);
  const episodes = episode_ids.length ? episode_ids : (await apiGetEpisodes(projectId)).map(item => item.id);
  const modelRef = await resolveScriptModel(model);
  return runProjectWrite('script-extract-subjects:' + projectId, { episodes, modelRef }, async (record, save) => {
    if (record.sourceRevision === undefined) { record.sourceRevision = workspace.revision; save(); }
    const value = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/script/extract-subjects', { method: 'POST',
      body: { requestId: client_request_id || record.requestId, sourceRevision: record.sourceRevision, episodeIds: episodes, modelRef } });
    return projectScriptTask(value);
  });
}

function firstValue(source, keys) {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return '';
}

function firstTextValue(source, keys) {
  const value = firstValue(source, keys);
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return firstValue(value, ['value', 'content', 'text', 'label', 'name', 'title']);
  }
  return value;
}

function firstTextValueFromSources(sources, keys) {
  for (const source of sources) {
    const value = firstTextValue(source, keys);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return '';
}

function normalizeStructureItem(item) {
  if (typeof item === 'string') return { id: null, name: item, description: '' };
  if (!item || typeof item !== 'object') return null;
  return {
    id: firstValue(item, ['item_id', 'itemId', 'id']) || null,
    name: firstValue(item, ['name', 'title', 'label', 'key']),
    description: firstValue(item, ['description', 'content', 'summary', 'value']),
  };
}

function normalizeEpisode(item, index) {
  if (typeof item === 'string') {
    return { id: null, name: `第${index + 1}集`, title: `第${index + 1}集`, episode_number: index + 1, status: 'pending', description: '', content: item, synopsis: '', storyPoints: [], subjects: {}, hook: '' };
  }
  if (!item || typeof item !== 'object') return null;
  return {
    id: firstValue(item, ['item_id', 'itemId', 'id']) || null,
    name: firstValue(item, ['name', 'title', 'episode_name', 'episode_title']) || `第${index + 1}集`,
    title: firstValue(item, ['title', 'name', 'episode_name', 'episode_title']) || `第${index + 1}集`,
    episode_number: firstValue(item, ['episode_number', 'episodeNumber', 'number', 'index']) ?? index + 1,
    status: firstValue(item, ['status', 'episode_status', 'episodeStatus']) || 'pending',
    description: firstValue(item, ['description', 'summary', 'synopsis', 'plot', 'content']),
    content: firstValue(item, ['content', 'text', 'script', 'full_script', 'description', 'plot']),
    synopsis: firstValue(item, ['synopsis', 'summary', 'description']),
    storyPoints: firstValue(item, ['story_points', 'storyPoints', 'keyPlotPoints', 'plot_points']) || [],
    subjects: firstValue(item, ['subjects', 'cast']) || { characters: item.characters || [], scenes: item.scenes || [], props: item.props || [] },
    hook: firstValue(item, ['hook', 'ending_hook', 'cliffhanger']),
  };
}

function normalizeStructureFields(source, keys) {
  const value = firstValue(source, keys);
  return typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function normalizeStructureList(source, keys) {
  const value = firstValue(source, keys);
  return Array.isArray(value) ? value.map(normalizeStructureItem).filter(Boolean) : [];
}

export function normalizeScriptStructure(structure) {
  const payload = structure?.payload || structure?.data || structure || {};
  const overall = normalizeStructureFields(payload, ['overall_settings', 'overallSettings', 'overall', 'overall_setting', 'overallSetting']);
  const overallSources = [
    overall,
    normalizeStructureFields(payload, ['settings', 'project_settings', 'projectSettings']),
    payload,
  ];
  const design = normalizeStructureFields(payload, ['script_design', 'scriptDesign', 'design']);
  const subjects = Array.isArray(payload.subjects) ? { characters: payload.subjects.filter(item => item.kind === 'character'), scenes: payload.subjects.filter(item => item.kind === 'scene'), props: payload.subjects.filter(item => item.kind === 'prop') } : normalizeStructureFields(payload, ['subjects', 'subject']);
  const rawEpisodes = firstValue(payload, ['episodes', 'items', 'episode_plots', 'episodePlots']);
  const episodes = Array.isArray(rawEpisodes) ? rawEpisodes.map(normalizeEpisode).filter(Boolean) : [];

  return {
    revision: structure?.revision ?? payload?.revision ?? 0,
    schemaVersion: structure?.schema_version || payload?.schema_version || payload?.schema || '',
    overallSettings: {
      visualStyle: firstTextValueFromSources(overallSources, ['visual_style', 'visualStyle', 'style']),
      visualStyleLabel: firstTextValueFromSources(overallSources, ['visual_style_label', 'visualStyleLabel', 'style_label', 'styleLabel']),
      aspectRatio: firstTextValueFromSources(overallSources, ['aspect_ratio', 'aspectRatio', 'ratio']),
      creationType: firstTextValueFromSources(overallSources, ['creation_type', 'creationType', 'type']),
    },
    scriptDesign: {
      synopsis: firstValue(design, ['synopsis', 'storySynopsis', 'story_summary', 'storySummary', 'summary']),
      background: firstValue(design, ['background', 'story_background', 'storyBackground']),
      world: firstTextValue(design, [
        'world',
        'world_setting',
        'worldSetting',
        'worldview',
        'world_view',
        'worldView',
        'worldview_setting',
        'worldviewSetting',
        'world_building',
        'worldBuilding',
      ]),
      conflict: firstValue(design, ['conflict', 'core_conflict', 'coreConflict']),
    },
    subjects: {
      characters: normalizeStructureList(subjects, ['characters', 'character', 'roles']),
      scenes: normalizeStructureList(subjects, ['scenes', 'scene', 'locations']),
      props: normalizeStructureList(subjects, ['props', 'prop', 'objects']),
    },
    episodes,
  };
}

export function normalizeScriptMessage(message, index = 0) {
  if (!message) return null;
  return {
    id: message.id || `script-message-${index}`,
    role: message.role === 'assistant' ? 'assistant' : message.role === 'system' ? 'system' : 'user',
    content: typeof message.content === 'string' ? message.content : '',
    status: message.status || 'completed',
    messageType: message.message_type || 'chat',
    turnId: message.turn_id || null,
    replyToMessageId: message.reply_to_message_id || null,
    sequenceNo: message.sequence_no ?? index,
    modelId: message.model_id || null,
    createdAt: message.created_at || null,
    updatedAt: message.updated_at || null,
    errorCode: message.error_code || null,
    errorMessage: message.error_message || null,
  };
}

export function normalizeScriptMessages(messages) {
  return Array.isArray(messages)
    ? messages.map(normalizeScriptMessage).filter(Boolean)
    : [];
}

export async function apiSaveScriptWorkspace(projectId, data) {
  return writeScriptText(projectId, { text: data.text ?? data.content,
    baseRevision: data.baseRevision ?? data.expected_draft_revision, requestId: data.requestId ?? data.client_request_id });
}

export async function apiChatScriptWorkspace(projectId, input) { return streamScriptDialogue(projectId, input); }

export async function apiInterruptScriptChatTurn(projectId) { return stopScriptDialogue(projectId); }
export async function apiChatScriptWorkspaceStream(projectId, input, callbacks) { return streamScriptDialogue(projectId, input, callbacks); }

export async function apiUploadScriptWorkspace(projectId, file) {
  const result = await importScriptSource(projectId, file);
  invalidate(K.script(projectId)); return { ...result, script: { content: result.text, draft_revision: result.revision } };
}
export async function apiImportStoryboardXlsx(projectId, file) {
  const result = await importScriptSource(projectId, file, true);
  invalidate(K.script(projectId)); invalidate(K.episodes(projectId)); invalidate(K.projectOverview(projectId));
  return { ...result, isStoryboardImport: true, status: 'completed', workflowStage: result.stage,
    storyboard_file: { file_name: result.source?.filename, file_id: result.source?.assetId } };
}
export async function apiDownloadStoryboardFile(projectId, options) { return downloadScriptSource(projectId, options); }

function firstDefined(source, keys) {
  if (!source || typeof source !== 'object') return undefined;
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null && source[key] !== '') return source[key];
  }
  return undefined;
}

export function normalizeStoryboardFileInfo(source) {
  const payload = source?.data || source?.result || source || {};
  const script = payload?.script && typeof payload.script === 'object' ? payload.script : {};
  const structure = payload?.structure && typeof payload.structure === 'object' ? payload.structure : {};
  const structurePayload = structure?.payload && typeof structure.payload === 'object' ? structure.payload : {};
  const candidates = [payload, script, structure, structurePayload, payload?.task, payload?.active_task, payload?.active_operation]
    .filter((value) => value && typeof value === 'object');
  const nested = candidates.reduce((found, candidate) => found || firstDefined(candidate, ['storyboard_file', 'storyboardFile', 'storyboard_attachment', 'storyboardAttachment', 'attachment', 'file']), undefined);
  const file = nested && typeof nested === 'object' ? nested : {};
  return {
    fileName: firstDefined(file, ['file_name', 'fileName', 'filename', 'name'])
      || candidates.reduce((found, candidate) => found || firstDefined(candidate, ['file_name', 'fileName', 'filename']), '')
      || '',
    downloadUrl: firstDefined(file, ['download_url', 'downloadUrl', 'file_url', 'fileUrl', 'url'])
      || candidates.reduce((found, candidate) => found || firstDefined(candidate, ['download_url', 'downloadUrl', 'file_url', 'fileUrl']), '')
      || '',
    fileId: firstDefined(file, ['file_id', 'fileId', 'resource_id', 'resourceId', 'id'])
      || candidates.reduce((found, candidate) => found || firstDefined(candidate, ['file_id', 'fileId', 'resource_id', 'resourceId']), '')
      || '',
  };
}

/**
 * 判断工作区或任务是否来自分镜脚本导入。
 * 导入任务完成后，工作区不一定继续返回 source_type，因此同时兼容任务 operation。
 */
export function isStoryboardScriptSource(source) {
  if (!source || typeof source !== 'object') return false;
  const storyboardOperations = new Set(['storyboard_upload', 'storyboard_import', 'import_storyboard_xlsx']);
  const storyboardSourceTypes = new Set(['storyboard_upload', 'storyboard_import', 'storyboard_xlsx', 'storyboard_script']);
  const visited = new Set();
  const inspect = (value) => {
    if (!value || typeof value !== 'object' || visited.has(value)) return false;
    visited.add(value);
    if (Array.isArray(value)) return value.some(inspect);
    const operation = String(value.operation || value.operation_type || value.operationType || '').toLowerCase();
    if (storyboardOperations.has(operation)) return true;
    const sourceType = String(value.source_type || value.sourceType || '').toLowerCase();
    if (storyboardSourceTypes.has(sourceType)) return true;
    if (value.storyboard_file || value.storyboardFile || value.storyboard_attachment || value.storyboardAttachment) return true;
    return Object.values(value).some(inspect);
  };
  return inspect(source);
}

export function normalizeStoryboardImportResult(payload) {
  const taskId = payload?.task_id
    || payload?.taskId
    || payload?.task?.task_id
    || payload?.task?.taskId
    || null;
  const operationId = payload?.operation_id
    || payload?.operationId
    || payload?.operation?.operation_id
    || payload?.operation?.operationId
    || null;
  return {
    ...payload,
    taskId,
    operationId,
    status: payload?.status || payload?.task?.status || 'pending',
    workflowStage: payload?.workflow_stage || payload?.workflowStage || payload?.task?.workflow_stage || payload?.task?.workflowStage || '',
    sourceDraftRevision: payload?.source_draft_revision ?? payload?.sourceDraftRevision ?? null,
    isStoryboardImport: true,
    ...normalizeStoryboardFileInfo(payload),
  };
}

export async function apiFinalizeScriptWorkspace(projectId) {
  const current = await readScriptWorkspace(projectId);
  if (!current.structure) throw new Error('请先完成剧本解构后发布正式分集');
  await apiPublishScriptStructure(projectId, { expected_revision: current.structure.revision });
  return { episodes: await apiGetEpisodes(projectId), _async: false };
}
