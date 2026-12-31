import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite } from './projectWriteJournal.js';

const root = '/api/v1/materials';
const segment = value => encodeURIComponent(value);
/** 分页只读本地映射；不因打开列表触发上游同步。 */
export async function listMaterialPages(path, query = {}, { signal } = {}) {
  const items = [], seen = new Set(); let cursor;
  for (;;) {
    const params = new URLSearchParams({ ...query, limit: 100, ...(cursor ? { cursor } : {}) });
    const page = await requestJson(root + path + '?' + params, { signal });
    if (!Array.isArray(page?.items)) throw new Error('素材列表响应异常');
    items.push(...page.items);
    if (page.nextCursor === null) return items;
    if (typeof page.nextCursor !== 'string' || !page.nextCursor || seen.has(page.nextCursor)) throw new Error('素材分页游标异常');
    seen.add(page.nextCursor); cursor = page.nextCursor;
  }
}
export const listMaterialGroups = (query, options) => listMaterialPages('/groups', query, options);
export const listGroupMaterials = (id, options) => listMaterialPages('/groups/' + segment(id) + '/materials', {}, options);
export const readMaterialGroup = (id, options) => requestJson(root + '/groups/' + segment(id), options);
export const readMaterial = (id, options) => requestJson(root + '/items/' + segment(id), options);
export const readMaterialOperation = (id, options) => requestJson(root + '/operations/' + segment(id), options);
export const readMaterialAuthSession = (id, options) => requestJson(root + '/auth-sessions/' + segment(id), options);
export const refreshMaterial = id => requestJson(root + '/items/' + segment(id) + '/refresh', { method: 'POST', body: {} });
export const refreshMaterialAuthSession = id => requestJson(root + '/auth-sessions/' + segment(id) + '/refresh', { method: 'POST', body: {} });
export const syncMaterialGroupPage = (id, cursor) => requestJson(root + '/groups/' + segment(id) + '/sync', { method: 'POST', body: cursor ? { cursor } : {} });
export async function renameMaterialGroup(id, name, revision) {
  const current = revision ?? (await readMaterialGroup(id)).revision;
  return requestJson(root + '/groups/' + segment(id), { method: 'PATCH', body: { name, revision: current } });
}
/** 持久操作受理后只查原operation，不发第二次外部创建。 */
async function submitMaterialOperation(scope, path, fields, kind) {
  const generation = getAuthSessionGeneration();
  return runProjectWrite(scope, fields, async (record, save) => {
    let operation;
    if (record.operation) {
      assertAuthSessionGeneration(generation);
      operation = await readMaterialOperation(record.operation);
      if (operation?.operationId !== record.operation) throw new Error('素材操作身份异常');
    } else {
      const result = await requestJson(root + path, { method: 'POST', body: { requestId: record.requestId, ...fields } });
      operation = result?.operation;
      if (!operation?.operationId) throw new Error('素材操作结果尚未确认，请按原输入重试');
      record.operation = operation.operationId; save();
    }
    for (let attempt = 0; attempt < 40; attempt++) {
      assertAuthSessionGeneration(generation);
      if (operation.state === 'failed') {
        const message = typeof operation.errorMessage === 'string' ? operation.errorMessage.trim() : '';
        throw Object.assign(new Error(message || operation.errorCode || '素材操作失败'), { code: operation.errorCode, status: 422, operationTerminal: true });
      }
      if (operation.state === 'unknown') throw Object.assign(new Error('供应商结果尚未确认，原操作已保留，请稍后查询'), { operation });
      if (operation.state === 'succeeded') {
        const id = operation.resultLocalId;
        if (!id) throw new Error('素材操作已完成但缺少本地身份');
        if (kind === 'deleted') return { id, deleted: true };
        return kind === 'group' ? readMaterialGroup(id) : readMaterial(id);
      }
      await new Promise(resolve => setTimeout(resolve, 3000));
      assertAuthSessionGeneration(generation);
      operation = await readMaterialOperation(record.operation);
      if (operation?.operationId !== record.operation) throw new Error('素材操作身份异常');
    }
    throw Object.assign(new Error('素材操作等待超时，原操作已保留，请稍后查询'), { operation });
  });
}
export const createMaterialGroup = name => submitMaterialOperation('material-group-create:' + name, '/groups', { type: 'aigc', name }, 'group');
export const registerMaterial = (groupId, assetId, name) => submitMaterialOperation('material-register:' + groupId + ':' + assetId,
  '/groups/' + segment(groupId) + '/materials', { assetId, ...(name ? { name } : {}) }, 'material');
export function deleteMaterialResource(kind, id, { revision, scope, confirmCascade } = {}) {
  if (!['groups', 'items'].includes(kind) || !['local', 'upstream'].includes(scope) || !Number.isSafeInteger(revision) || revision < 1) throw new Error('素材删除参数不完整');
  if (scope === 'local') return requestJson(root + '/' + kind + '/' + segment(id) + '/delete', { method: 'POST', body: { requestId: crypto.randomUUID(), revision, scope } });
  return submitMaterialOperation('material-delete:' + kind + ':' + id, '/' + kind + '/' + segment(id) + '/delete',
    { revision, scope, ...(kind === 'groups' ? { confirmCascade: confirmCascade === true } : {}) }, 'deleted');
}
export function createMaterialAuthSession() {
  return runProjectWrite('material-auth-session', {}, async (record, save) => {
    if (record.sessionId) {
      const session = await readMaterialAuthSession(record.sessionId);
      if (!['completed', 'failed', 'expired'].includes(session.state)) throw Object.assign(new Error('认证会话已创建'), { session });
      return session;
    }
    const session = await requestJson(root + '/auth-sessions', { method: 'POST', body: { requestId: record.requestId, source: 'materials', returnTarget: 'materials' } });
    if (!session?.sessionId) throw new Error('认证会话受理结果尚未确认');
    record.sessionId = session.sessionId; save();
    if (!['completed', 'failed', 'expired'].includes(session.state)) throw Object.assign(new Error('认证会话已创建'), { session });
    return session;
  });
}
