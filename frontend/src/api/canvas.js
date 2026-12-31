import { publishAssetChange } from '../utils/assetManagementEvents.js';
import { authFetch, getAuthSessionGeneration } from './request.js';
import { getResponseErrorCode, throwResponseError } from './error.js';

const BASE = import.meta.env.VITE_API_BASE_URL || '';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reorderQueues = new Map();


/** 同一作用域串行提交；失败不自动重试，不提供跨标签页并发保护。 */
export async function apiReorderCanvasDocuments({ projectId = null, parentCanvasId = null, orderedCanvasIds, signal } = {}) {
  if ([projectId, parentCanvasId].some((id) => id !== null && (typeof id !== 'string' || !UUID.test(id)))) {
    throw new Error('排序作用域必须使用正式项目或父画布编号，不能使用模拟编号');
  }
  if (!Array.isArray(orderedCanvasIds) || !orderedCanvasIds.length
    || orderedCanvasIds.some((id) => typeof id !== 'string' || !UUID.test(id))
    || new Set(orderedCanvasIds.map((id) => id.toLowerCase())).size !== orderedCanvasIds.length) {
    throw new Error('排序需提供非空、不重复的正式画布编号数组');
  }
  if (!projectId || parentCanvasId) throw new Error('当前排序仅支持项目内画布');
  const generation = getAuthSessionGeneration();
  const scope = JSON.stringify([projectId?.toLowerCase() ?? null, parentCanvasId?.toLowerCase() ?? null]);
  const pending = (reorderQueues.get(scope) || Promise.resolve()).catch(() => {}).then(async () => {
    signal?.throwIfAborted();
    if (generation !== getAuthSessionGeneration()) throw new Error('登录账号已变化');
    const path = 'canvas-projects/' + encodeURIComponent(projectId);
    const project = await v1(path, { signal });
    if (project.id !== projectId || !Number.isInteger(project.canvasOrderVersion)) throw new Error('画布排序版本无效');
    const result = await v1(path + '/canvas-order', { method: 'PUT', signal, body: {
      requestId: writeId(), expectedOrderVersion: project.canvasOrderVersion, canvasIds: orderedCanvasIds,
    } });
    return { ...result, ordered_canvas_ids: result.canvasIds, project_id: result.projectId };
  });
  reorderQueues.set(scope, pending);
  try { return await pending; }
  finally { if (reorderQueues.get(scope) === pending) reorderQueues.delete(scope); }
}

function canvasSummary(item) {
  if (!(item?.id || item?.canvasId) || !item.projectId || !Number.isInteger(item.revision)) throw new Error('画布响应缺少编号或版本');
  return { ...item, id: item.id || item.canvasId, project_id: item.projectId,
    created_at: item.createdAt, updated_at: item.updatedAt, status: item.archivedAt ? 'archived' : 'active' };
}

export async function editLease(canvasId, action, token, expectedHolderId) {
  if (action === 'takeover' && !/^[a-f0-9]{64}$/.test(expectedHolderId)) throw new Error('缺少画布持有者标识');
  const url = BASE + '/api/v1/' + docPath(canvasId) + '/edit-lease';
  const body = JSON.stringify({ action, token, expectedHolderId });
  // 仅释放当前凭证，不排队等待页面销毁后可能无法执行的异步锁回调。
  if (action === 'release') return fetch(url, {
    method: 'POST', body, credentials: 'include', keepalive: true, headers: { 'Content-Type': 'application/json' },
  });
  const response = await authFetch(url, {
    method: 'POST', body,
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('无法确认画布编辑权限');
  const result = await response.json();
  const { granted, holderId } = result.data ?? result;
  if (typeof granted !== 'boolean') throw new Error('画布编辑权限响应异常');
  if (!granted && (action === 'acquire' || action === 'takeover') && !/^[a-f0-9]{64}$/.test(holderId)) {
    throw new Error('无法确认当前画布持有者');
  }
  return { granted, holderId };
}

async function v1(path, {method = 'GET', body, signal} = {}) {
  const session = getAuthSessionGeneration();
  const response = await authFetch(BASE + '/api/v1/' + path, { method, signal, cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  if (!response.ok) await throwCanvasResponseError(response, '画布操作失败');
  const data = await response.json();
  if (session !== getAuthSessionGeneration()) throw new Error('登录账号已变化');
  return data;
}
const docPath = id => 'canvases/' + encodeURIComponent(id);

function clipDownloadPath(canvasId, format) {
  if (format === 'mp4') return docPath(canvasId) + '/clip-downloads';
  if (format === 'jypack') return docPath(canvasId) + '/clip-jianying-exports';
  throw new Error('不支持的剪辑导出格式');
}

export async function startClipDownload(canvasId, nodeId, baseRevision, { format = 'mp4', requestId, signal } = {}) {
  const path = clipDownloadPath(canvasId, format);
  const body = { requestId: writeId(requestId), nodeId, baseRevision };
  if (format === 'jypack') body.format = format;
  try {
    const job = await v1(path, { method: 'POST', body, signal });
    if (typeof job?.jobId !== 'string' || !job.jobId) throw new Error('未收到下载任务编号');
    return job;
  } catch (error) {
    if (error.status === 404 && error.code === 'NOT_FOUND') {
      error.message = format === 'jypack' ? '当前服务暂不支持导出剪映格式' : '当前服务暂不支持本地下载';
    }
    throw error;
  }
}

export async function readClipDownload(canvasId, jobId, signal, format = 'mp4') {
  const result = await v1(`${clipDownloadPath(canvasId, format)}/${encodeURIComponent(jobId)}`, {signal});
  if (result?.jobId !== jobId) throw new Error('下载任务不匹配');
  return result;
}
function writeId(value) {
  if (!value) return crypto.randomUUID();
  if (!UUID.test(value) || value[14] !== '4' || !/[89ab]/i.test(value[19])) throw new Error('画布请求编号无效');
  return value.toLowerCase();
}

export async function apiListCanvasDocuments({ projectId, status = 'active', search, page = 1, pageSize = 100, signal } = {}) {
  if (!projectId) throw new Error('缺少画布项目编号');
  const items = [], seen = new Set();
  const session = getAuthSessionGeneration();
  let cursor;
  do {
    if (session !== getAuthSessionGeneration()) throw new Error('登录账号已变化');
    const query = new URLSearchParams({ projectId, status, limit: '100' });
    if (cursor) query.set('cursor', cursor);
    const data = await v1('canvases?' + query, {signal});
    for (const item of data.items) {
      if (item.projectId !== projectId) throw new Error('画布项目不匹配');
      if (Boolean(item.archivedAt) !== (status === 'archived')) continue;
      if (!search || item.title.toLowerCase().includes(search.toLowerCase())) items.push(canvasSummary(item));
    }
    cursor = data.nextCursor;
    if (cursor && (typeof cursor !== 'string' || seen.has(cursor))) throw new Error('画布列表分页未推进');
    seen.add(cursor);
  } while (cursor);
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page };
}

export async function apiCreateCanvasDocument({ title = '未命名画布', projectId, clientRequestId } = {}) {
  if (!projectId) throw new Error('缺少画布项目编号');
  const result = await v1('canvases', { method: 'POST', body: { requestId: writeId(clientRequestId), projectId, title } });
  if (result.projectId !== projectId) throw new Error('画布项目不匹配');
  return canvasSummary(result);
}

export async function apiGetCanvasDocument(canvasId, { signal } = {}) {
  const item = await v1(docPath(canvasId), { signal });
  if (item.id !== canvasId || !item.document) throw new Error('画布详情不匹配');
  return canvasSummary(item);
}

// 结果历史由节点接口管理。仅过滤发往画布接口的副本，保留本地编辑和撤销状态。
const resultField = /^(?:nodeResults|resultAssetViews|currentResultId|outputVersion|batches|usedInputs)$/i;

function withoutResultState(value) {
  if (Array.isArray(value)) return value.map(withoutResultState);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !resultField.test(key))
    .map(([key, item]) => [key, withoutResultState(item)]));
}

import { serializeCanvasTransform } from '../components/canvas/ClipProject.js';

export function canvasDocumentForSave(document) {
  if (!document?.records) return document;
  return {
    ...document,
    records: document.records.map(record => {
      const props = withoutResultState(record.props);
      // 旧草稿可能仍带有后端不接受的比例模式。
      if (props?.nodeType === 'clip' && props.clip) {
        delete props.clip.aspectMode;
        for (const segment of props.clip.segments || []) {
          if (segment.visualTransform) segment.visualTransform = serializeCanvasTransform(segment.visualTransform);
        }
      }
      return { ...record, props };
    }),
  };
}

export async function apiUpdateCanvasDocument(canvasId, { baseRevision, title, document, clientSaveId }) {
  const item = await v1(docPath(canvasId), { method: 'PATCH', body: {
    requestId: writeId(clientSaveId), baseRevision, title, document: canvasDocumentForSave(document),
  } });
  if (item.id !== canvasId || item.revision <= baseRevision) throw new Error('画布保存版本未确认');
  if (document && typeof window !== 'undefined') publishAssetChange('storage');
  return canvasSummary(item);
}

// 保留冲突版本和回填原因，不改变其他业务域的错误处理。
export async function throwCanvasResponseError(response, fallback) {
  try {
    await throwResponseError(response, fallback);
  } catch (error) {
    const detail = error.rawPayload?.detail;
    const fields = error.rawPayload?.error;
    const code = fields?.code || getResponseErrorCode(error.rawPayload);
    if (fields?.requestId) error.requestId = fields.requestId;
    if (code) error.code = code;
    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
      error.detail = detail;
    }
    throw error;
  }
}

/** 仅归档指定画布，不代表项目删除，不在前端推断级联规则。 */
export async function apiArchiveCanvasDocument(canvasId, { signal, requestId } = {}) {
  const data = await v1(docPath(canvasId), { method: 'DELETE', signal, body: { requestId: writeId(requestId) } });
  if (data?.id !== canvasId || !data.archivedAt) throw new Error('画布归档结果未确认，请刷新列表核对');
  return data;
}

export async function apiPurgeCanvasDocument(canvasId, { signal, requestId } = {}) {
  let data;
  try {
    data = await v1(docPath(canvasId) + '/purge', { method: 'POST', signal, body: { requestId: writeId(requestId) } });
  } catch (error) {
    if (error?.code === 'CANVAS_EDIT_OCCUPIED') {
      error.message = '该画布正在其他页面或设备中编辑，请退出编辑后重试';
    }
    throw error;
  }
  if (data?.id !== canvasId || data.purged !== true) throw new Error('画布永久删除结果未确认，请刷新列表核对');
  if (typeof window !== 'undefined') publishAssetChange('storage');
  return data;
}

async function waitCanvasOperation(operationId, kind, signal) {
  const session = getAuthSessionGeneration();
  if (typeof operationId !== 'string' || !operationId.trim()) throw new Error('未取得画布操作编号');
  for (let i = 0; i < 60; i++) {
    if (session !== getAuthSessionGeneration()) throw new Error('登录账号已变化');
    const op = await v1('canvas-operations/' + encodeURIComponent(operationId), {signal});
    if (op.operationId !== operationId || op.kind !== kind) throw new Error('画布任务不匹配');
    if (op.status === 'succeeded' && kind === 'projectCopy') {
      const projectId = op.result?.projectId;
      if (typeof projectId !== 'string' || !projectId.trim()) throw new Error('复制结果缺少项目编号，请刷新列表核对');
      return { projectId };
    }
    if (op.status === 'succeeded' && op.result?.canvasId) {
      const item = await apiGetCanvasDocument(op.result.canvasId);
      if (item.projectId !== op.result.projectId) throw new Error('画布项目不匹配');
      return item;
    }
    if (op.status !== 'queued' && op.status !== 'running') throw new Error(op.errorCode || '画布操作失败');
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw Object.assign(new Error('画布操作尚未确认，请刷新列表核对'), {operationId});
}

export async function apiCopyCanvasProject(projectId, { clientRequestId, signal } = {}) {
  if (!projectId) throw new Error('缺少画布项目编号');
  const task = await v1('canvas-projects/' + encodeURIComponent(projectId) + '/copies', {
    method: 'POST', signal, body: { requestId: writeId(clientRequestId) },
  });
  const result = await waitCanvasOperation(task?.operationId, 'projectCopy', signal);
  if (result.projectId === projectId) throw new Error('副本编号与原项目相同，请刷新列表核对');
  return result;
}

export async function apiDuplicateCanvasDocument(canvasId, { clientRequestId, signal } = {}) {
  const task = await v1(docPath(canvasId) + '/copies', {method: 'POST', signal, body: {requestId: writeId(clientRequestId)}});
  return waitCanvasOperation(task.operationId, 'canvasCopy', signal);
}

/** 返回运行时媒体视图；调用方不得将这些地址写回画布文档。 */
export function apiResolveCanvasAssetViews(canvasId, assetIds, { signal, liveMaterialAssetIds = [] } = {}) {
  if (!Array.isArray(assetIds) || assetIds.some((id) => typeof id !== 'string' || !id.trim())) {
    throw new Error('资产编号必须是非空字符串数组');
  }
  const ids = [...new Set(assetIds)];
  if (!Array.isArray(liveMaterialAssetIds) || liveMaterialAssetIds.some(id => !UUID.test(id))) throw new Error('虚拟认证素材编号必须是合法永久编号');
  const liveIds = [...new Set(liveMaterialAssetIds)];
  if (ids.length + liveIds.length > 200) throw new Error('单次最多解析200个资产');
  if (!canvasId) throw new Error('缺少画布编号');
  if (!ids.length && !liveIds.length) return Promise.resolve({ items: [], live_material_items: [] });
  return v1('assets/resolve', { method: 'POST', signal, body: {
    canvasId, assetIds: ids, ...(liveIds.length ? { materialIds: liveIds } : {}),
  } }).then(data => {
    function view(item) {
      const media = item.mediaType || item.contentType?.split('/')[0];
      if (item.available !== true || item.previewUnavailable) return { availability: 'missing' };
      const nativeHls = media === 'video' && item.hlsUrl && typeof document !== 'undefined' && document.createElement('video').canPlayType('application/vnd.apple.mpegurl');
      const playback = nativeHls ? item.hlsUrl : ['video', 'audio'].includes(media) ? item.playbackUrl : undefined;
      const preview = playback || item.previewUrl || item.originalUrl || item.downloadUrl || (media === 'video' && item.hlsUrl);
      const expiresIn = typeof item.expiresIn === 'number'
        ? item.expiresIn
        : typeof item.expiresIn === 'string' && item.expiresIn.trim() !== ''
          ? Number(item.expiresIn)
          : NaN;
      const durationMs = [item.durationMs, item.duration_ms, Number(item.durationSeconds) * 1000, Number(item.duration_seconds) * 1000]
        .map(Number).find(value => Number.isFinite(value) && value >= 1);
      return { availability: preview ? 'ready' : 'missing', media_type: media,
        ...(preview && durationMs && ['video', 'audio'].includes(media) ? { duration_ms: durationMs } : {}),
        preview_url: preview, playback_url: playback, original_url: item.originalUrl || item.downloadUrl,
        thumbnail_url: item.thumbnailUrl, poster_url: item.posterUrl,
        width: item.width, height: item.height, title: item.filename,
        ...(preview && media === 'audio' && typeof item.transcript === 'string' && item.transcript.trim()
          ? { transcript: item.transcript.trim() } : {}),
        ...(Number.isFinite(expiresIn) && expiresIn >= 0 ? { expires_in: expiresIn } : {}) };
    }
    const assets = new Map(data.assets.map(item => [item.assetId, item]));
    const materials = new Map((data.materials || []).map(item => [item.materialId, item]));
    return { items: ids.map(id => ({ asset_id: id, ...view(assets.get(id) || {}) })),
      live_material_items: liveIds.map(id => {
        const item = materials.get(id) || {};
        const media = view(item);
        return { live_material_asset_id: id, ...media, media_availability: media.availability,
          can_preview: media.availability === 'ready', can_reference: item.available === true,
          can_generate: item.available === true };
      }) };
  });
}

async function shareSettings(canvasId, signal, enabled) {
  const data = await v1(docPath(canvasId) + '/share', enabled === undefined ? { signal } : {
    method: 'PUT', signal, body: { requestId: writeId(), enabled },
  });
  if (typeof data.enabled !== 'boolean' || (data.enabled && !data.token) || (enabled !== undefined && data.enabled !== enabled)) throw new Error('分享状态未确认');
  return { ...data, share_enabled: data.enabled, share_token: data.token };
}

export function apiGetCanvasShareStatus(canvasId, { signal } = {}) {
  return shareSettings(canvasId, signal);
}

export function apiEnableCanvasShare(canvasId, { signal } = {}) {
  return shareSettings(canvasId, signal, true);
}

export function apiDisableCanvasShare(canvasId, { signal } = {}) {
  return shareSettings(canvasId, signal, false);
}

function sharedCanvasUrl(token) {
  if (typeof token !== 'string' || !token.trim()) throw new Error('分享凭证不能为空');
  return `${BASE}/api/v1/canvas-shares/${encodeURIComponent(token)}`;
}

/** 公开接口不经过登录刷新链路，也不附带登录凭证。 */
export async function apiGetSharedCanvas(token, { signal } = {}) {
  const response = await fetch(sharedCanvasUrl(token), { signal, credentials: 'omit' });
  if (!response.ok) await throwCanvasResponseError(response, `读取分享画布失败（${response.status}）`);
  const snapshot = await response.json();
  const selected = new Map((snapshot.nodeStates || []).map(state => [state.nodeId,
    state.outputs?.find(out => out.resultId === state.currentResultId)]));
  const ids = new Map();
  const records = snapshot.document.records.map(record => {
    if (record.type !== 'free-canvas-node') return record;
    const props = { ...record.props };
    if (props.nodeType === 'clip') {
      const coverId = props.coverAssetId ?? props.clip?.coverAssetId;
      if (typeof coverId === 'string' && UUID.test(coverId)) ids.set(coverId, 'image');
      return record;
    }
    const output = selected.get(record.id);
    if (typeof output?.text === 'string') props.content = output.text;
    const id = output?.assetId || props.assetId;
    if (id && UUID.test(id)) {
      props.assetId = id;
      ids.set(id, props.nodeType);
    }
    return { ...record, props };
  });
  const entries = [...ids];
  const assets = [];
  let next = 0;
  async function load() {
    while (next < entries.length) {
      signal?.throwIfAborted();
      const [id, media_type] = entries[next++];
      try {
        const res = await fetch(sharedCanvasUrl(token) + '/assets/' + encodeURIComponent(id), {
          credentials: 'omit', signal, cache: 'no-store',
        });
        if (!res.ok) continue;
        const item = await res.json();
        if (item.assetId !== id || !/^https?:\/\//i.test(item.url)) continue;
        assets.push({ asset_id: id, media_type, availability: 'ready', original_url: item.url, preview_url: item.url });
      } catch (error) {
        if (signal?.aborted || error.name === 'AbortError') throw error;
      }
    }
  }
  await Promise.all(Array.from({length: Math.min(entries.length, 4)}, load));
  return { title: snapshot.title, document: { ...snapshot.document, records }, assets };
}

export async function apiImportSharedCanvas(token, { signal, clientRequestId } = {}) {
  if (!token?.trim()) throw new Error('分享凭证不能为空');
  const task = await v1('canvas-shares/' + encodeURIComponent(token) + '/imports', {
    method: 'POST', signal, body: { requestId: writeId(clientRequestId) },
  });
  const item = await waitCanvasOperation(task.operationId, 'shareImport', signal);
  return { ...item, canvas_id: item.id };
}

export function normalizeCanvasDocument(item) {
  return { ...item, id: item?.id, name: item?.title || '未命名画布' };
}

function executionPath(canvasId, runId) {
  if (!canvasId || runId === '') throw new Error('画布或任务编号无效');
  return docPath(canvasId) + '/executions' + (runId ? '/' + encodeURIComponent(runId) : '');
}
function checkExecution(item, canvasId, nodeId, runId) {
  if (!item?.executionId || item.canvasId !== canvasId || !item.nodeId || (nodeId && item.nodeId !== nodeId)
    || (runId && item.executionId !== runId)) throw new Error('执行结果与当前画布任务不匹配');
  return item;
}
export async function apiSubmitCanvasExecution(canvasId, input, {signal} = {}) {
  const { requestId, nodeId, baseRevision, expectedOutputVersion, operation, modelRef, expectedCapabilitiesVersion, parameters } = input;
  if (!nodeId || ![baseRevision, expectedOutputVersion].every(n => Number.isInteger(n) && n >= 0)) throw new Error('画布或节点版本缺失');
  const body = { requestId: writeId(requestId), nodeId, baseRevision, expectedOutputVersion, operation, parameters,
    ...(modelRef ? {modelRef} : {}), ...(expectedCapabilitiesVersion != null ? {expectedCapabilitiesVersion} : {}) };
  const item = await v1(executionPath(canvasId), {method: 'POST', body, signal});
  if (item.operation !== operation) throw new Error('画布任务类型不匹配');
  return checkExecution(item, canvasId, nodeId);
}
export async function apiGetCanvasRuns(canvasId, { limit = 20, cursor, signal } = {}) {
  const query = new URLSearchParams({ limit: String(limit) });
  if (cursor) query.set('cursor', cursor);
  const page = await v1(executionPath(canvasId) + '?' + query, { signal });
  return { ...page, items: page.items.map(item => checkExecution(item, canvasId)) };
}
export async function apiCanvasNodeResults(canvasId, nodeId, {signal, resultId, expectedOutputVersion, requestId} = {}) {
  if (!canvasId || !nodeId) throw new Error('缺少画布节点编号');
  const base = docPath(canvasId) + '/nodes/' + encodeURIComponent(nodeId);
  const item = resultId ? await v1(base + '/current-result', {method:'PUT', signal,
    body: {requestId:writeId(requestId), expectedOutputVersion, resultId}}) : await v1(base + '/results', {signal});
  if (item.nodeId !== nodeId || (resultId && item.currentResultId !== resultId)) throw new Error('节点结果不匹配');
  return item;
}


export async function apiListCanvasGenerationHistory(canvasId, { targetCanvasId, type = 'all', limit = 50, cursor, signal } = {}) {
  if (typeof canvasId !== 'string' || !canvasId.trim()) throw new Error('生成历史缺少有效 canvasId');
  if (typeof targetCanvasId !== 'string' || !targetCanvasId.trim()) throw new Error('生成历史缺少有效 targetCanvasId');
  if (!['all', 'image', 'video', 'audio'].includes(type)) throw new Error('不支持的媒体类型');
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error('生成历史查询数量需为1至200');
  const params = new URLSearchParams({ limit: String(Math.min(limit, 100)) });
  if (type !== 'all') params.set('mediaType', type);
  if (cursor) params.set('cursor', cursor);
  const query = `?${params.toString()}`;
  const payload = await v1(docPath(canvasId) + '/generation-history' + query, { signal });
  if (!Array.isArray(payload?.items)) throw new Error('画布生成历史响应格式异常');
  return {
    items: payload.items,
    next_cursor: payload.nextCursor ?? null,
  };
}

export async function apiDeleteCanvasGenerationHistory(canvasId, historyId, { targetCanvasId, signal } = {}) {
  if (typeof canvasId !== 'string' || !canvasId.trim()) throw new Error('生成历史缺少有效 canvasId');
  if (typeof targetCanvasId !== 'string' || !targetCanvasId.trim()) throw new Error('生成历史缺少有效 targetCanvasId');
  if (typeof historyId !== 'string' || !historyId.trim()) throw new Error('生成历史缺少有效 historyId');
  const generation = getAuthSessionGeneration();
  const { assetManagementApi } = await import('./assetManagement.js');
  signal?.throwIfAborted();
  if (generation !== getAuthSessionGeneration()) throw new Error('登录账号已变化');
  const result = await assetManagementApi.history.remove([historyId], {signal});
  if (generation !== getAuthSessionGeneration()) throw new Error('登录账号已变化');
  const row = result?.items?.[0];
  if (result?.items?.length !== 1 || (row?.input?.resource_id ?? row?.resource_id) !== historyId
    || !['success','succeeded','completed'].includes(row.status)) throw new Error('删除生成历史未确认，请刷新后核对');
  return result;
}

async function executionAction(canvasId, id, action, {signal, nodeId, requestId} = {}) {
  if (!id) throw new Error('任务编号不能为空');
  const item = await v1(executionPath(canvasId, id) + action, {signal,
    ...(action ? {method:'POST',body:{requestId:writeId(requestId)}} : {})});
  return checkExecution(item, canvasId, nodeId, id);
}
export const apiGetCanvasRun = (canvasId, id, options) => executionAction(canvasId, id, '', options);
export const apiCancelCanvasRun = (canvasId, id, options) => executionAction(canvasId, id, '/cancel', options);
export const apiRecoverCanvasRun = (canvasId, id, options) => executionAction(canvasId, id, '/recover', options);

export async function canvasExportOriginal(canvasId, assetId, signal) {
  if (!UUID.test(assetId)) throw new Error('导出素材编号无效');
  try { await v1('assets/' + assetId, { signal }); }
  catch (error) { if (error.status === 404) return null; throw error; }
  for (const scope of [{ canvasId }, {}]) {
    const response = await v1('assets/resolve', { method: 'POST', signal, body: { ...scope, assetIds: [assetId] } });
    const item = response.assets.find(asset => asset.assetId === assetId && asset.available);
    if (item?.originalUrl) return item.originalUrl;
  }
  throw new Error('素材原件暂不可用，请稍后重新导出');
}

export async function appendImportedCanvasResult(canvasId, nodeId, value, expectedOutputVersion, signal) {
  const result = await v1(docPath(canvasId) + '/nodes/' + encodeURIComponent(nodeId) + '/results', {
    method: 'POST', signal, body: { requestId: writeId(), expectedOutputVersion, ...value },
  });
  if (result.nodeId !== nodeId || result.outputVersion !== expectedOutputVersion + 1) throw new Error('导入结果版本未确认');
  return result.outputVersion;
}
