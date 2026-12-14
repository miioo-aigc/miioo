const BASE = import.meta.env.VITE_API_BASE_URL;

import { authFetch, authFetchForm } from './request.js';
import { throwResponseError } from './error.js';
import { cached, invalidate, setCache } from '../utils/cache.js';
import { K, TTL, MEDIUM } from '../utils/cacheKeys.js';
import { readResponseBlobWithProgress } from '../utils/responseBlobProgress';

export async function apiUploadProjectCover(file) {
  const form = new FormData();
  form.append('file', file);
  const res = await authFetchForm(`${BASE}/api/images/upload`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  return data.url || data.file_url || data.uploaded_url || null;
}

export async function apiGetProjects({ search, limit, offset } = {}) {
  return cached(
    K.projects({ search, limit, offset }),
    async () => {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (limit !== undefined) params.append('limit', String(limit));
      if (offset !== undefined) params.append('offset', String(offset));
      const query = params.toString();
      const url = query ? `${BASE}/api/projects?${query}` : `${BASE}/api/projects`;
      const res = await authFetch(url, {
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) await throwResponseError(res, '获取项目列表失败');
      return res.json();
    },
    { medium: MEDIUM.LIST, ttl: TTL.LIST },
  );
}

/** Homepage activity includes successful generation in both canvas and storyboard projects. */
export async function apiGetProjectActivityTasks({ limit = 200, offset = 0 } = {}) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  const res = await authFetch(BASE + '/api/tasks?' + params.toString(), { cache: 'no-store' });
  if (!res.ok) await throwResponseError(res, '获取项目最近编辑记录失败');
  const data = await res.json();
  if (!Array.isArray(data?.list)) throw new Error('项目任务列表响应格式异常');
  return data;
}

// 与首页一致：排除画布，保留未填写类型的历史工作流项目。
// 接口仅支持类型精确匹配，不能用 project_type=video 替代此兼容查询。
export async function apiGetWorkflowProjects({ isCurrent = () => true } = {}) {
  const projects = new Map();
  const limit = 200;
  for (let offset = 0; isCurrent(); offset += limit) {
    const page = await apiGetProjects({ limit, offset });
    if (!isCurrent()) return [];
    if (!Array.isArray(page)) throw new Error('项目列表返回格式异常');
    for (const project of page) {
      if (project.project_type !== 'canvas') projects.set(String(project.id), project);
    }
    // 必须依据原始页长度判断结束，全是画布的一页也要继续查询。
    if (page.length < limit) break;
  }
  return [...projects.values()].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

export async function apiGetProject(projectId) {
  return cached(
    K.project(projectId),
    async () => {
      const res = await authFetch(`${BASE}/api/projects/${projectId}`, {
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) await throwResponseError(res, '获取项目详情失败');
      return res.json();
    },
    { medium: MEDIUM.CONTENT, ttl: TTL.CONTENT },
  );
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

export async function apiCreateProject({ name, description, aspect_ratio, visual_style, visual_style_prompt, creation_mode, project_type, cover_url, create_first_canvas, first_canvas_title }) {
  const res = await authFetch(`${BASE}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, aspect_ratio, visual_style, visual_style_prompt, creation_mode, project_type, cover_url, create_first_canvas, first_canvas_title }),
  });
  if (!res.ok) {
    await throwResponseError(res, `创建项目失败（${res.status}）`);
  }
  invalidate(K.projectsPrefix()); // 项目列表已变
  return res.json();
}

export async function apiUpdateProject(projectId, data) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) await throwResponseError(res, '更新项目失败');
  const updated = await res.json();
  // 回填项目详情缓存，失效列表（列表项含项目摘要）
  setCache(K.project(projectId), updated, { medium: MEDIUM.CONTENT });
  invalidate(K.projectsPrefix());
  return updated;
}

export async function apiCopyProject(projectId) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}/duplicate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) await throwResponseError(res, '复制项目失败');
  const created = await res.json();
  invalidate(K.projectsPrefix()); // 项目列表已变
  return created;
}

export async function apiDeleteProject(projectId) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) await throwResponseError(res, '删除项目失败');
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

export async function apiGetProjectOverview(projectId) {
  return cached(
    K.projectOverview(projectId),
    async () => {
      const res = await authFetch(`${BASE}/api/projects/${projectId}/overview`, {
        headers: { 'Content-Type': 'application/json' },
      });
      return res.json();
    },
    { medium: MEDIUM.CONTENT, ttl: TTL.CONTENT },
  );
}
