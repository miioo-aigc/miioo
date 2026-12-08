import { authFetch, getToken, refreshAccessToken, getAuthSessionGeneration } from './request';
import { throwResponseError } from './error';
import { createAssetWriteJournal } from '../utils/assetWriteJournal.js';

const API_BASE = String(import.meta.env.VITE_API_BASE_URL || '');
const apiUrl = (path) => `${API_BASE}/api${path}`;
const operationKey = () => crypto.randomUUID();

function writeScope() {
  try {
    const encoded = getToken()?.split('.')[1];
    const payload = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
    const owner = payload.sub || payload.user_id;
    if (owner) return String(owner);
  } catch { /* Opaque credentials cannot identify a durable account scope. */ }
  return `session-${getAuthSessionGeneration()}`;
}

function xhrUpload(url, { method, headers, file, signal, onProgress, authenticate }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    xhr.open(method, url);
    xhr.withCredentials = true;
    Object.entries(headers || {}).forEach(([name, value]) => xhr.setRequestHeader(name, value));
    const token = authenticate ? getToken() : null;
    if (token && !Object.keys(headers || {}).some((name) => name.toLowerCase() === 'authorization')) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.({ loaded: event.loaded, total: event.total, percent: Math.round((event.loaded / event.total) * 100) });
    };
    xhr.onerror = () => reject(Object.assign(new Error('文件上传网络异常'), { isNetworkError: true }));
    xhr.onabort = () => reject(new DOMException('上传已取消', 'AbortError'));
    xhr.onload = () => {
      const body = xhr.responseText ? (() => { try { return JSON.parse(xhr.responseText); } catch { return xhr.responseText; } })() : null;
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(Object.assign(new Error(body?.detail || body?.message || `文件上传失败（${xhr.status}）`), { status: xhr.status }));
    };
    signal?.addEventListener('abort', abort, { once: true });
    xhr.onloadend = () => signal?.removeEventListener('abort', abort);
    xhr.send(file);
  });
}

function queryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([name, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(name, String(value));
  });
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

async function realRequest(path, { method = 'GET', body, signal, headers } = {}) {
  const response = await authFetch(apiUrl(path), {
    method,
    signal,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) await throwResponseError(response, '资产服务请求失败');
  if (response.status === 204) return null;
  return response.json();
}

async function realUploadContent({ uploadId, uploadUrl, method = 'PUT', headers = {}, file, signal, onProgress }) {
  const generation = getAuthSessionGeneration();
  const target = uploadUrl || apiUrl(`/personal-library/uploads/${encodeURIComponent(uploadId)}/content`);
  const authenticate = !uploadUrl;
  try {
    return await xhrUpload(target, { method, headers, file, signal, onProgress, authenticate });
  } catch (error) {
    if (!authenticate || error.status !== 401 || signal?.aborted || !(await refreshAccessToken())) throw error;
    if (generation !== getAuthSessionGeneration() || signal?.aborted) throw new DOMException('上传所属页面或账号已失效', 'AbortError');
    return xhrUpload(target, { method, headers, file, signal, onProgress, authenticate });
  }
}

/**
 * 创建独立 API 实例。默认使用真实接口，保留请求器注入以便独立测试。
 */
export function createAssetManagementApi({
  request: requestImpl = realRequest,
  uploadContent: uploadContentImpl = realUploadContent,
  getWriteScope = writeScope,
  writeStorage = () => { try { return sessionStorage; } catch { return undefined; } },
} = {}) {
  const journals = new Map();
  const protectedPaths = new Set(['/personal-library/saves', '/personal-library/copies', '/personal-library/moves', '/personal-library/folders', '/canvas-project-imports']);
  const write = (path, body, options = {}) => {
    if (!options.idempotencyKey && protectedPaths.has(path) && (!options.method || options.method === 'POST')) {
      // Session generation prevents a late operation from being resumed under a new login.
      const owner = getWriteScope();
      const scope = `${owner}:${getAuthSessionGeneration()}`;
      if (!journals.has(scope)) journals.set(scope, createAssetWriteJournal({ storage: String(owner).startsWith('session-') ? undefined : writeStorage(), key: `miioo:asset-writes:v1:${owner}` }));
      const generation = getAuthSessionGeneration();
      const readOperation = (id, readOptions) => {
        if (getAuthSessionGeneration() !== generation) throw new DOMException('账号已切换，停止查询原操作', 'AbortError');
        return requestImpl(`/operations/${encodeURIComponent(id)}`, readOptions);
      };
      return journals.get(scope)(path, body, (frozenBody, key) => write(path, frozenBody, { ...options, idempotencyKey: key }), readOperation, { signal: options.signal });
    }
    const idempotencyKey = options.idempotencyKey || operationKey();
    return requestImpl(path, {
      ...options,
      method: options.method || 'POST',
      body,
      headers: { ...options.headers, 'Idempotency-Key': idempotencyKey },
    });
  };

  return {
    history: {
      list: ({ type = 'all', cursor, limit = 50, signal } = {}) => requestImpl(`/asset-history${queryString({ type: type === 'all' ? undefined : type, cursor, limit })}`, { signal }),
      remove: (historyIds, options) => write('/asset-history/deletions', { items: historyIds.map((id) => ({ resource_type: 'generation_history', resource_id: id })) }, options),
    },
    library: {
      nodes: ({ folderId, cursor, limit = 50, signal } = {}) => requestImpl(`/personal-library/nodes${queryString({ folder_id: folderId, cursor, limit })}`, { signal }),
      folder: (id, { signal } = {}) => requestImpl(`/personal-library/folders/${encodeURIComponent(id)}`, { signal }),
      search: ({ q, cursor, limit = 50, signal } = {}) => requestImpl(`/personal-library/search${queryString({ q, cursor, limit })}`, { signal }),
      save: (items, targetFolderId = null, options) => write('/personal-library/saves', { items, target_folder_id: targetFolderId }, options),
      createFolder: ({ name, parentId = null }, options) => write('/personal-library/folders', { name, parent_id: parentId }, options),
      renameFolder: ({ id, name, version }, options = {}) => write(`/personal-library/folders/${encodeURIComponent(id)}`, { name, version }, { ...options, method: 'PATCH', headers: version ? { 'If-Match': String(version), ...options.headers } : options.headers }),
      renameItem: ({ id, name, version }, options = {}) => write(`/personal-library/items/${encodeURIComponent(id)}`, { name, version }, { ...options, method: 'PATCH', headers: version ? { 'If-Match': String(version), ...options.headers } : options.headers }),
      move: (items, targetFolderId, options) => write('/personal-library/moves', { items, target_folder_id: targetFolderId }, options),
      copy: (items, targetFolderId, options) => write('/personal-library/copies', { items, target_folder_id: targetFolderId }, options),
      remove: (items, options) => write('/personal-library/deletions', { items }, options),
      initializeUploads: (files, options) => write('/personal-library/uploads', { items: files }, options),
      cancelUpload: (uploadId, options = {}) => requestImpl(`/personal-library/uploads/${encodeURIComponent(uploadId)}`, { ...options, method: 'DELETE' }),
      uploadContent: uploadContentImpl,
    },
    recycle: {
      list: ({ type, cursor, limit = 50, signal } = {}) => requestImpl(`/recycle-bin${queryString({ type, cursor, limit })}`, { signal }),
      restore: (ids, options) => write('/recycle-bin/restores', { items: ids.map((id) => ({ recycle_id: id })) }, options),
      purge: (ids, options) => write('/recycle-bin/purges', { items: ids.map((id) => ({ recycle_id: id })) }, options),
      empty: (options) => write('/recycle-bin/empty', {}, options),
    },
    canvas: {
      importProject: ({ projectName, items }, options) => write('/canvas-project-imports', { project_name: projectName, items }, options),
    },
    media: {
      resolve: (items, options) => write('/media/resolve', { items }, options),
    },
    downloads: {
      resolve: (item, options) => write('/downloads/resolve', { item }, options),
      create: (items, options) => write('/download-jobs', { items }, options),
      get: (id, { signal } = {}) => requestImpl(`/download-jobs/${encodeURIComponent(id)}`, { signal }),
      retry: (id, options) => write(`/download-jobs/${encodeURIComponent(id)}/retry`, {}, options),
      link: (id, options) => write(`/download-jobs/${encodeURIComponent(id)}/download-link`, {}, options),
    },
    operations: {
      get: (id, { signal } = {}) => requestImpl(`/operations/${encodeURIComponent(id)}`, { signal }),
    },
    projects: {
      assetOverview: (projectId, { category, cursor, limit = 50, signal } = {}) => requestImpl(`/projects/${encodeURIComponent(projectId)}/asset-overview${queryString({ category, cursor, limit })}`, { signal }),
    },
    certification: {
      reauthenticate: (assetId, options) => write(`/certification-assets/${encodeURIComponent(assetId)}/reauthentications`, {}, options),
      getAttempt: (attemptId, { signal } = {}) => requestImpl(`/reauthentications/${encodeURIComponent(attemptId)}`, { signal }),
    },
  };
}

export const assetManagementApi = createAssetManagementApi();
