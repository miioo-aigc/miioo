import { rememberSubjectSnapshot } from '../utils/SubjectHistorySnapshot.js';
import { readSubjectGenerationPreferences, saveSubjectGenerationPreferences } from '../utils/SubjectGenerationPreferences.js';
import { requestJson, getAuthSessionUserId, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { createProjectResource, runProjectWrite } from './projectWriteJournal.js';
import { apiResolveMediaAssets, apiUploadMediaAsset } from './MediaAssets.js';

const revisions = new Map();
const key = id => getAuthSessionGeneration() + ':' + id;
const subjectPath = id => '/api/v1/drama-subjects/' + encodeURIComponent(id);
function remember(value) {
  if (!value?.id || !Number.isSafeInteger(value.revision) || value.revision < 1) throw new Error('主体响应缺少身份或修订，请刷新后重试');
  revisions.set(key(value.id), value.revision);
  return value;
}
export function projectSubject(value) {
  const options = readSubjectGenerationPreferences(getAuthSessionUserId(), value.projectId, value.id);
  return { ...value, type: value.kind, project_id: value.projectId, prompt: value.displayPrompt, ...options, gen_config: { ...options, generation_mode: value.generationMode },
    generation_mode: value.generationMode, voice_id: value.voiceRef, material_id: value.materialId };
}
export function subjectFields(data, create = false) {
  const fields = {};
  for (const field of ['name', 'description', 'attributes', 'displayPrompt', 'generationMode', 'voiceRef', 'materialId']) {
    if (Object.hasOwn(data, field)) fields[field] = data[field];
  }
  for (const [old, field] of [['prompt', 'displayPrompt'], ['generation_mode', 'generationMode'], ['voice_id', 'voiceRef'], ['material_id', 'materialId']]) {
    if (Object.hasOwn(data, old)) fields[field] = data[old];
  }
  if (data.gen_config?.generation_mode) fields.generationMode = data.gen_config.generation_mode;
  if (create) fields.kind = data.kind || data.type;
  return fields;
}
export async function readSubjectRecord(projectId, id) {
  const generation = getAuthSessionGeneration();
  const value = await requestJson(subjectPath(id));
  assertAuthSessionGeneration(generation);
  if (value?.projectId !== projectId) throw new Error('主体不属于当前项目');
  return projectSubject(remember(value));
}
export async function createSubjectRecord(projectId, data) {
  const value = await createProjectResource('subject-create:' + projectId,
    '/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/subjects', subjectFields(data, true), data.requestId);
  return projectSubject(remember(value));
}
export async function updateSubjectRecord(projectId, id, data) {
  // 模型、比例、分辨率保存在本机；生成模式由后端保存。
  const unsupported = Object.keys(data).filter(field => !['name', 'description', 'attributes', 'displayPrompt', 'generationMode', 'voiceRef', 'materialId', 'prompt', 'generation_mode', 'voice_id', 'material_id', 'baseRevision', 'gen_config'].includes(field));
  if (unsupported.length) throw new Error('主体配置保存契约尚未补齐，请保留当前编辑内容');
  if (data.gen_config && Object.keys(data.gen_config).some(field => !['model', 'ratio', 'resolution', 'generation_mode'].includes(field))) throw new Error('主体生成配置包含不支持的字段');
  const ownerId = getAuthSessionUserId();
  const generation = getAuthSessionGeneration();
  const fields = subjectFields(data);
  if (!Object.keys(fields).length && data.gen_config) {
    saveSubjectGenerationPreferences(ownerId, projectId, id, data.gen_config);
    return { id, projectId, localOptionsOnly: true };
  }
  if (!Object.keys(fields).length) throw new Error('没有可保存的主体字段');
  const baseRevision = data.baseRevision ?? revisions.get(key(id)) ?? (await readSubjectRecord(projectId, id)).revision;
  const value = await requestJson(subjectPath(id), { method: 'PATCH', body: { baseRevision, ...fields } });
  assertAuthSessionGeneration(generation);
  if (data.gen_config) saveSubjectGenerationPreferences(ownerId, projectId, id, data.gen_config);
  return projectSubject(remember(value));
}
export async function deleteSubjectRecord(projectId, id) {
  const baseRevision = revisions.get(key(id)) ?? (await readSubjectRecord(projectId, id)).revision;
  const result = await requestJson(subjectPath(id), { method: 'DELETE', body: { baseRevision } });
  if (result?.id !== id || result.deleted !== true) throw new Error('主体删除结果尚未确认');
  revisions.delete(key(id));
  return result;
}

async function resolveSubjectMedia(projectId, ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  const result = new Map();
  for (let offset = 0; offset < unique.length; offset += 100) {
    const response = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: unique.slice(offset, offset + 100) });
    if (!Array.isArray(response?.assets)) throw new Error('主体媒体响应异常');
    for (const asset of response.assets) result.set(asset.assetId, asset);
  }
  return result;
}
function candidateView(candidate, primaryId, media) {
  if (!candidate?.id || !candidate.assetId) throw new Error('候选图片缺少稳定身份');
  rememberSubjectSnapshot(candidate, getAuthSessionGeneration(), getAuthSessionUserId());
  const asset = media.get(candidate.assetId);
  return { ...candidate, asset_id: candidate.assetId,
    image_url: asset?.available === true ? asset.originalUrl : null, thumbnail_url: asset?.thumbnailUrl,
    is_primary: candidate.id === primaryId, prompt: candidate.displayPrompt, task_id: candidate.taskId,
    source: candidate.source === 'project_upload' ? 'local-upload' : candidate.source === 'library_selected' ? 'asset-library' : candidate.source,
    ...(candidate.source === 'library_selected' ? { source_asset_id: candidate.assetId } : {}) };
}
export async function readSubjectCandidateRecords(id, { signal } = {}) {
  const response = await requestJson(subjectPath(id) + '/candidates', { signal });
  if (!Array.isArray(response?.items) || !Number.isSafeInteger(response.revision) || response.revision < 1) throw new Error('主体候选列表响应异常');
  return response;
}
export async function readSubjectCandidates(projectId, id) {
  const generation = getAuthSessionGeneration();
  const response = await readSubjectCandidateRecords(id);
  assertAuthSessionGeneration(generation);
  const media = await resolveSubjectMedia(projectId, response.items.map(item => item.assetId));
  assertAuthSessionGeneration(generation);
  return { revision: response.revision, primaryCandidateId: response.primaryCandidateId,
    items: response.items.map(item => candidateView(item, response.primaryCandidateId, media)) };
}
export async function readSubjectEditor(projectId, id) {
  const subject = await readSubjectRecord(projectId, id);
  const candidates = await readSubjectCandidates(projectId, id);
  if (subject.revision !== candidates.revision) throw new Error('主体内容已变化，请重新打开后编辑');
  const references = subject.references || [];
  const media = await resolveSubjectMedia(projectId, references.map(item => item.assetId));
  return { ...subject, subject, candidate_images: candidates.items,
    primary_image: candidates.items.find(item => item.id === subject.primaryCandidateId) || null,
    reference_images: references.map(item => ({ ...item, id: item.assetId, asset_id: item.assetId,
      url: media.get(item.assetId)?.available === true ? media.get(item.assetId).originalUrl : null, is_primary: item.primary })) };
}
export async function writeSubjectMedia(projectId, id, suffix, method, fields = {}) {
  const baseRevision = fields.baseRevision ?? revisions.get(key(id)) ?? (await readSubjectRecord(projectId, id)).revision;
  const result = await requestJson(subjectPath(id) + suffix, { method, body: { ...fields, baseRevision } });
  if (!Number.isSafeInteger(result?.revision) || result.revision < 1) throw new Error('主体图片修改结果尚未确认');
  revisions.set(key(id), result.revision);
  return result;
}

/** 后端主体列表目前无分页参数，不伪造分页或静默截断。 */
export async function readSubjectList(projectId, { type, episode_id, deferCovers = false } = {}) {
  const query = new URLSearchParams();
  if (type) query.set('kind', type);
  if (episode_id) query.set('episodeId', episode_id);
  const data = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/subjects' + (query.size ? '?' + query : ''));
  if (!Array.isArray(data?.items)) throw new Error('主体列表响应异常');
  const items = data.items.map(value => {
    if (value.projectId !== projectId) throw new Error('主体不属于当前项目');
    return projectSubject(value);
  });
  for (const item of items) item.primary_image_url = null;
  if (!deferCovers) await loadSubjectCovers(projectId, items, covers => {
    for (const [item, cover] of covers) Object.assign(item, cover);
  });
  return items;
}

export async function loadSubjectCovers(projectId, items, publish, current = () => true) {
  const generation = getAuthSessionGeneration();
  const pending = items.filter(item => item.primaryCandidateId);
  let cursor = 0;
  let ready = [];
  async function flush() {
    if (!ready.length || !current()) return;
    const batch = ready;
    ready = [];
    assertAuthSessionGeneration(generation);
    const media = await resolveSubjectMedia(projectId, batch.map(([, id]) => id));
    assertAuthSessionGeneration(generation);
    if (!current()) return;
    const covers = new Map();
    for (const [item, id] of batch) {
      const asset = media.get(id);
      if (!asset?.available) continue;
      covers.set(item, { primary_asset_id: id, primary_image_url: asset.originalUrl,
        primary_thumbnail_url: asset.thumbnailUrl || null });
    }
    if (covers.size) publish(covers);
  }
  await Promise.all(Array.from({ length: Math.min(4, pending.length) }, async () => {
    while (cursor < pending.length && current()) {
      assertAuthSessionGeneration(generation);
      const item = pending[cursor++];
      try {
        const data = await readSubjectCandidateRecords(item.id);
        if (data.revision !== item.revision || data.primaryCandidateId !== item.primaryCandidateId) continue;
        const primary = data.items.find(candidate => candidate.id === item.primaryCandidateId);
        if (primary?.assetId) ready.push([item, primary.assetId]);
      } catch (error) {
        console.warn('读取主体封面失败', item.id, error);
      }
      if (ready.length >= 8 || cursor >= pending.length) await flush();
    }
  }));
  await flush();
}

export async function addSubjectCandidate(projectId, id, assetId, source) {
  const candidate = await runProjectWrite('subject-candidate:' + id, { assetId, source }, async (record, save) => {
    if (!record.baseRevision) { record.baseRevision = (await readSubjectRecord(projectId, id)).revision; save(); }
    const result = await requestJson(subjectPath(id) + '/candidates', { method: 'POST', body: {
      requestId: record.requestId, baseRevision: record.baseRevision, assetId, source,
    } });
    if (!result?.id || result.assetId !== assetId || !Number.isSafeInteger(result.revision)) throw new Error('候选登记结果尚未确认，请使用原输入重试');
    return result;
  });
  revisions.set(key(id), candidate.revision);
  return candidateView(candidate, null, await resolveSubjectMedia(projectId, [assetId]));
}
export async function uploadSubjectMedia(projectId, id, file, reference = false) {
  return runProjectWrite('subject-upload:' + id, { name: file.name, size: file.size, modified: file.lastModified, reference }, async (record, save) => {
    if (!record.assetId) { record.assetId = (await apiUploadMediaAsset(file)).assetId; save(); }
    if (!reference) return addSubjectCandidate(projectId, id, record.assetId, 'project_upload');
    const current = await readSubjectRecord(projectId, id);
    const assetIds = [...new Set([...(current.references || []).map(item => item.assetId), record.assetId])];
    await writeSubjectMedia(projectId, id, '/references', 'PUT', { baseRevision: current.revision, assetIds,
      primaryAssetId: current.references?.find(item => item.primary)?.assetId || record.assetId });
    return readSubjectEditor(projectId, id);
  });
}

export async function setSubjectPrimaryByUrl(projectId, id, url) {
  const candidates = await readSubjectCandidates(projectId, id);
  const matched = candidates.items.filter(item => item.image_url === url);
  if (matched.length !== 1) throw new Error('自动定稿缺少唯一候选身份，请手动选择定稿图');
  return writeSubjectMedia(projectId, id, '/primary', 'PUT', { baseRevision: candidates.revision, candidateId: matched[0].id });
}

/** 任务定稿按候选编号核验，不使用临时签名URL作为身份。 */
export async function setSubjectPrimaryByCandidate(projectId, id, candidateId) {
  if (!candidateId) throw new Error('自动定稿缺少候选身份，请重新读取原任务');
  const candidates = await readSubjectCandidates(projectId, id);
  if (!candidates.items.some(item => item.id === candidateId)) throw new Error('原任务候选已不存在，请手动选择定稿图');
  if (candidates.primaryCandidateId === candidateId) return { revision: candidates.revision, primaryCandidateId: candidateId };
  return writeSubjectMedia(projectId, id, '/primary', 'PUT', { baseRevision: candidates.revision, candidateId });
}
