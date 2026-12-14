import { apiUploadMediaAsset, apiResolveMediaAssets } from './MediaAssets.js';
import { createProjectResource, runProjectWrite } from './projectWriteJournal.js';
import { apiGetVisualStyleOptions } from './user-styles.js';
const BASE = import.meta.env.VITE_API_BASE_URL;

import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration, authFetch } from './request.js';
import { throwResponseError } from './error.js';
import { invalidate, setCache } from '../utils/cache.js';
import { K, MEDIUM } from '../utils/cacheKeys.js';
import { readResponseBlobWithProgress } from '../utils/responseBlobProgress';

const coverAssets = new Map();
const projectRevisions = new Map();
const projectKey = id => getAuthSessionGeneration() + ':' + id;
const projectPath = id => '/api/v1/drama-projects/' + encodeURIComponent(id);

async function projectView(project) {
  const generation = getAuthSessionGeneration();
  if (!project?.id || !Number.isSafeInteger(project.revision)) throw new Error('项目响应异常');
  let cover = null;
  if (project.coverAssetId) {
    let resolved;
    try { resolved = await apiResolveMediaAssets({ assetIds: [project.coverAssetId], dramaProjectId: project.id }); }
    catch (error) { if (error.name === 'AbortError') throw error; }
    assertAuthSessionGeneration(generation);
    cover = resolved?.assets?.find(item => item.assetId === project.coverAssetId && item.available)?.originalUrl || null;
    if (cover) coverAssets.set(projectKey(cover), project.coverAssetId);
  }
  assertAuthSessionGeneration(generation);
  projectRevisions.set(projectKey(project.id), project.revision);
  let customStyle;
  if (project.visualStyle?.startsWith('custom:')) {
    try { customStyle = (await apiGetVisualStyleOptions()).find(style => style.value === project.visualStyle); }
    catch (error) { if (error.name === 'AbortError') throw error; }
    assertAuthSessionGeneration(generation);
  }
  return { ...project, project_type: 'video', aspect_ratio: project.aspectRatio,
    creation_mode: project.creationMode, visual_style: project.visualStyle,
    visual_style_label: customStyle?.label || '', visual_style_prompt: customStyle?.prompt || '',
    cover_url: cover, cover, created_at: project.createdAt, updated_at: project.updatedAt };
}

export async function apiUploadProjectCover(file) {
  const generation = getAuthSessionGeneration();
  const asset = await apiUploadMediaAsset(file);
  assertAuthSessionGeneration(generation);
  const url = asset.downloadUrl;
  if (!url) throw new Error('封面上传未返回可预览地址');
  coverAssets.set(projectKey(url), asset.assetId);
  return url;
}

export async function apiGetProjects({ search, limit, offset = 0, projectType } = {}) {
  if (projectType === 'canvas') {
    const query = new URLSearchParams({ limit: String(limit || 200), offset: String(offset) });
    const response = await authFetch(BASE + '/api/projects?' + query);
    if (!response.ok) await throwResponseError(response, '读取画布项目失败');
    return response.json();
  }
  const generation = getAuthSessionGeneration();
  const items = [], cursors = new Set();
  let cursor;
  do {
    const query = new URLSearchParams({ limit: '100', status: 'active' });
    if (search) query.set('q', search);
    if (cursor) query.set('cursor', cursor);
    const page = await requestJson('/api/v1/drama-projects?' + query);
    assertAuthSessionGeneration(generation);
    if (!Array.isArray(page?.items)) throw new Error('项目列表响应异常');
    items.push(...page.items);
    cursor = page.nextCursor;
    if (cursor && cursors.has(cursor)) throw new Error('项目分页未推进');
    cursors.add(cursor);
  } while (cursor);
  const sorted = items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return Promise.all(sorted.slice(offset, limit == null ? undefined : offset + limit).map(projectView));
}

export async function apiGetProjectActivityTasks({ limit = 200, offset = 0 } = {}) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  const response = await authFetch(BASE + '/api/tasks?' + params, { cache: 'no-store' });
  if (!response.ok) await throwResponseError(response, '获取项目最近编辑记录失败');
  const data = await response.json();
  if (!Array.isArray(data?.list)) throw new Error('项目任务列表响应格式异常');
  return data;
}

// 漫剧域与画布域分离；这里维持工作流选择器所需的数组返回和排序。
export async function apiGetWorkflowProjects({ isCurrent = () => true } = {}) {
  const projects = new Map();
  if (isCurrent()) {
    const page = await apiGetProjects();
    if (!isCurrent()) return [];
    if (!Array.isArray(page)) throw new Error('项目列表返回格式异常');
    for (const project of page) {
      if (project.project_type !== 'canvas') projects.set(String(project.id), project);
    }
  }
  return [...projects.values()].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

export async function apiGetProject(projectId) {
  return projectView(await requestJson(projectPath(projectId)));
}

async function revisionOf(id, supplied) {
  if (supplied !== undefined) return supplied;
  const known = projectRevisions.get(projectKey(id));
  return known ?? (await apiGetProject(id)).revision;
}

function projectFields(data) {
  const result = {};
  for (const key of ['name', 'description', 'language', 'notes', 'narratorVoiceRef', 'coverAssetId']) {
    if (data[key] !== undefined) result[key] = data[key];
  }
  for (const [oldKey, newKey] of [['aspect_ratio', 'aspectRatio'], ['creation_mode', 'creationMode'], ['visual_style', 'visualStyle']]) {
    if (data[newKey] !== undefined || data[oldKey] !== undefined) result[newKey] = data[newKey] ?? data[oldKey];
  }
  if (data.visual_style === 'custom' && data.visual_style_prompt) result.visualStyle = data.visual_style_prompt;
  if (data.cover_url !== undefined) {
    const id = data.cover_url ? coverAssets.get(projectKey(data.cover_url)) : null;
    if (data.cover_url && !id) throw new Error('封面缺少资产身份，请重新上传后保存');
    result.coverAssetId = id;
  }
  return result;
}

export async function apiGetProjectVoiceSettings(projectId) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}/voice-settings`, {
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) await throwResponseError(res, `获取项目音色设置失败（${res.status}）`);
  return res.json();
}

export async function apiUpdateProjectVoiceSettings(projectId, data) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}/voice-settings`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) await throwResponseError(res, `更新项目音色设置失败（${res.status}）`);
  const updated = await res.json();
  invalidate(K.project(projectId));
  return updated;
}

export async function apiCreateProject(data) {
  if (data.project_type === 'canvas') {
    const response = await authFetch(BASE + '/api/projects', { method: 'POST', body: JSON.stringify(data) });
    if (!response.ok) await throwResponseError(response, '创建画布项目失败');
    return response.json();
  }
  const created = await createProjectResource('create', '/api/v1/drama-projects', projectFields(data), data.requestId);
  invalidate(K.projectsPrefix());
  return projectView(created);
}

export async function apiUpdateProject(projectId, data) {
  const generation = getAuthSessionGeneration();
  const baseRevision = await revisionOf(projectId, data.baseRevision);
  assertAuthSessionGeneration(generation);
  let updated;
  try {
    updated = await requestJson(projectPath(projectId), { method: 'PATCH', body: { baseRevision, ...projectFields(data) } });
  } catch (error) {
    if (generation === getAuthSessionGeneration() && error.status === 409) projectRevisions.delete(projectKey(projectId));
    throw error;
  }
  assertAuthSessionGeneration(generation);
  if (updated?.id !== projectId || !Number.isSafeInteger(updated.revision) || updated.revision <= baseRevision) throw new Error('项目保存结果未确认，请刷新核对');
  const result = await projectView(updated);
  setCache(K.project(projectId), result, { medium: MEDIUM.CONTENT });
  invalidate(K.projectsPrefix());
  return result;
}

export async function apiCopyProject(projectId) {
  const generation = getAuthSessionGeneration();
  return runProjectWrite('copy:' + projectId, { projectId }, async (record, save) => {
    if (record.baseRevision === undefined) {
      const source = await apiGetProject(projectId);
      assertAuthSessionGeneration(generation);
      record.baseRevision = source.revision;
      record.name = Array.from(source.name).slice(0, 48).join('') + '副本';
      save();
    }
    if (!record.operation) {
      try {
        record.operation = await requestJson(projectPath(projectId) + '/copies', {
          method: 'POST', body: { requestId: record.requestId, baseRevision: record.baseRevision,
            ...(record.name !== undefined ? { name: record.name } : {}) },
        });
      } catch (error) {
        if (generation === getAuthSessionGeneration() && error.status === 409) projectRevisions.delete(projectKey(projectId));
        throw error;
      }
    }
    save();
    if (!record.operation?.id || !record.operation.projectId) throw new Error('复制受理结果异常');
    for (let attempt = 0; attempt < 30; attempt++) {
      assertAuthSessionGeneration(generation);
      const state = await requestJson('/api/v1/drama-operations/' + encodeURIComponent(record.operation.id));
      assertAuthSessionGeneration(generation);
      if (state.id !== record.operation.id || state.projectId !== record.operation.projectId) throw new Error('复制响应归属异常');
      if (state.state === 'succeeded') {
        const result = await apiGetProject(state.projectId);
        invalidate(K.projectsPrefix());
        return result;
      }
      if (state.state === 'failed') {
        delete record.operation;
        const error = new Error('项目复制失败：' + (state.errorCode || '未知原因'));
        error.status = 409;
        throw error;
      }
      if (state.state !== 'pending') throw new Error('复制状态异常');
      if (attempt < 29) await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error('复制仍在处理中，请稍后再次点击查询原操作');
  });
}

const pendingDeletes = new Map();
export async function apiDeleteProject(projectId) {
  const generation = getAuthSessionGeneration();
  const key = projectKey(projectId);
  if (pendingDeletes.has(key)) return pendingDeletes.get(key);
  const pending = deleteProject(projectId, generation);
  pendingDeletes.set(key, pending);
  try { return await pending; } finally { pendingDeletes.delete(key); }
}

async function deleteProject(projectId, generation) {
  const baseRevision = await revisionOf(projectId);
  assertAuthSessionGeneration(generation);
  let archived;
  try {
    archived = await requestJson(projectPath(projectId), { method: 'DELETE', body: { baseRevision } });
  } catch (error) {
    if (generation === getAuthSessionGeneration() && error.status === 409) projectRevisions.delete(projectKey(projectId));
    throw error;
  }
  assertAuthSessionGeneration(generation);
  if (archived?.id !== projectId || archived.status !== 'archived'
    || !Number.isSafeInteger(archived.revision) || archived.revision < baseRevision) {
    throw new Error('项目删除结果未确认，请刷新列表核对');
  }
  projectRevisions.set(projectKey(projectId), archived.revision);
  // 清掉该项目所有相关缓存
  invalidate(K.project(projectId));
  invalidate(K.projectOverview(projectId));
  invalidate(K.subjectsPrefix(projectId));
  invalidate(K.storyboardsPrefix(projectId));
  invalidate(K.storyboardPagePrefix(projectId));
  invalidate(K.episodes(projectId));
  invalidate(K.script(projectId));
  invalidate(K.projectsPrefix());
}

export async function apiDownloadProjectAssets(projectId, { onProgress } = {}) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}/assets/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`下载项目资产失败（HTTP ${res.status}）`);

  const blob = await readResponseBlobWithProgress(res, onProgress);
  if (blob.size === 0) throw new Error('下载接口返回了空文件');

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('json') || contentType.includes('text/plain')) {
    const text = await blob.text();
    try {
      const data = JSON.parse(text);
      const downloadUrl = data?.download_url || data?.downloadUrl || data?.url || data?.file_url || data?.fileUrl;
      if (!downloadUrl) throw new Error('下载接口未返回下载地址');
      return { type: 'url', value: downloadUrl };
    } catch (error) {
      if (error.message === '下载接口未返回下载地址') throw error;
      // 后端可能错误地将压缩包标记为 JSON，解析失败时仍按文件流下载。
    }
  }

  return { type: 'blob', value: blob };
}

export async function apiGetProjectOverview(projectId, { signal } = {}) {
  const generation = getAuthSessionGeneration();
  const overview = await requestJson(projectPath(projectId) + '/overview', { signal });
  assertAuthSessionGeneration(generation);
  if (overview?.project?.id !== projectId || !Array.isArray(overview.episodes)
    || !overview.media || !['subjects', 'shots', 'audio', 'films'].every(key => Array.isArray(overview.media[key]))) {
    throw new Error('项目总览响应异常');
  }
  return { ...overview, episode_progress: overview.episodes.map(episode => ({
    ...episode, episode_id: episode.id, episode_number: episode.episodeNumber,
  })) };
}
