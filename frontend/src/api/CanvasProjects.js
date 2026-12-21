import { publishAssetChange } from '../utils/assetManagementEvents.js';
import { authFetch, getAuthSessionGeneration } from './request';

const base = (import.meta.env.VITE_API_BASE_URL || '') + '/api/v1/canvas-projects';
async function request(path, options = {}) {
  const session = getAuthSessionGeneration();
  const response = await authFetch(base + path, { cache: 'no-store', ...options });
  const data = await response.json();
  if (session !== getAuthSessionGeneration()) throw new Error('登录状态已变化，请刷新后重试');
  if (!response.ok) throw Object.assign(new Error('画布项目请求失败'), {
    code: data?.error?.code, status: response.status,
  });
  return data;
}

export async function apiCreateCanvasProject({ requestId = crypto.randomUUID() } = {}) {
  const name = '未命名项目';
  const data = await request('', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId, name }),
  });
  if (!data?.projectId || !data.firstCanvasId) throw new Error('项目创建响应缺少正式项目或首张画布编号，请刷新项目列表核对，勿重复创建');
  return { id: data.projectId, name, first_canvas_id: data.firstCanvasId, project_type: 'canvas' };
}

export async function apiListCanvasProjects({ status = 'active', isCurrent = () => true, signal } = {}) {
  const session = getAuthSessionGeneration();
  const projects = new Map();
  const seen = new Set();
  let cursor;
  do {
    if (!isCurrent() || session !== getAuthSessionGeneration()) return [];
    const params = new URLSearchParams({ limit: '100', status });
    if (cursor) params.set('cursor', cursor);
    const page = await request('?' + params, { signal });
    if (!isCurrent() || session !== getAuthSessionGeneration()) return [];
    if (!Array.isArray(page?.items)) throw new Error('项目列表响应格式不符合约定');
    for (const item of page.items) {
      if (!item?.id) throw new Error('画布项目缺少编号');
      if (Boolean(item.archivedAt) === (status === 'archived')) projects.set(item.id, { ...item, cover: item.coverUrl ?? item.cover ?? item.cover_url, project_type: 'canvas',
        created_at: item.createdAt, updated_at: item.updatedAt });
    }
    cursor = page.nextCursor;
    if (cursor != null && (!cursor || typeof cursor !== 'string' || seen.has(cursor))) throw new Error('项目列表分页未推进，请重试');
    seen.add(cursor);
  } while (cursor);
  return [...projects.values()];
}

export async function apiGetCanvasProjectEntry(projectId, { isCurrent = () => true, signal } = {}) {
  if (!isCurrent()) return null;
  const data = await request('/' + encodeURIComponent(projectId), { signal });
  if (!isCurrent()) return null;
  if (data?.id !== projectId || data.archivedAt || !data.defaultCanvasId) throw new Error('项目中没有可打开的画布，请核对后端首张画布创建结果');
  return data.defaultCanvasId;
}

export async function apiReadCanvasProject(id, {signal} = {}) {
  if (!id) throw new Error('缺少画布项目编号');
  const item = await request('/' + encodeURIComponent(id), {signal});
  if (item?.id !== id) throw new Error('画布项目不匹配');
  return { ...item, cover: item.coverUrl ?? item.cover ?? item.cover_url, project_type: 'canvas', created_at: item.createdAt, updated_at: item.updatedAt };
}

export async function apiWriteCanvasCover(id, change, signal) {
  const item = await request('/' + encodeURIComponent(id), {
    method: 'PATCH', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: crypto.randomUUID(), ...change }),
  });
  if (item?.id !== id || item.coverAssetId !== change.coverAssetId || item.coverSourceId !== change.coverSourceId) {
    throw new Error('画布封面保存结果未确认');
  }
}

export async function apiRenameCanvasProject(id, {name, requestId = crypto.randomUUID()}) {
  if (!id || !name?.trim()) throw new Error('缺少画布项目编号或名称');
  const item = await request('/' + encodeURIComponent(id), {method:'PATCH',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId,name:name.trim()})});
  if (item?.id !== id || item.name !== name.trim()) throw new Error('画布项目名称尚未确认');
  return { ...item, project_type:'canvas', created_at:item.createdAt, updated_at:item.updatedAt };
}

export async function apiDeleteCanvasProject(id, { requestId = crypto.randomUUID() } = {}) {
  if (!id) throw new Error('缺少画布项目编号');
  const item = await request('/' + encodeURIComponent(id), {
    method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId }),
  });
  if (item?.id !== id || !item.archivedAt) throw new Error('画布项目归档结果未确认，请刷新列表核对');
  return item;
}

export async function apiPurgeCanvasProject(id, { requestId = crypto.randomUUID() } = {}) {
  if (!id) throw new Error('缺少画布项目编号');
  const item = await request('/' + encodeURIComponent(id) + '/purge', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId }),
  });
  if (item?.id !== id || item.purged !== true) throw new Error('永久删除结果未确认，请刷新列表核对');
  if (typeof window !== 'undefined') publishAssetChange('storage');
  return item;
}
