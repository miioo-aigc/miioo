import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { createProjectResource } from './projectWriteJournal.js';
import { invalidate } from '../utils/cache.js';
import { K } from '../utils/cacheKeys.js';
const revisions = new Map();
const key = id => getAuthSessionGeneration() + ':' + id;
function normalize(style) {
  if (!style?.id || !Number.isSafeInteger(style.revision)) throw new Error('视觉风格响应异常');
  revisions.set(key(style.id), style.revision);
  return { ...style, value: 'custom:' + style.id, label: style.name, prompt: style.profile, is_custom: true, is_builtin: false };
}
export async function apiGetVisualStyleOptions() {
  const generation = getAuthSessionGeneration();
  const data = await requestJson('/api/v1/visual-styles');
  assertAuthSessionGeneration(generation);
  if (!Array.isArray(data?.items)) throw new Error('视觉风格列表响应异常');
  return data.items.map(normalize);
}
export async function apiCreateUserStyle({ name, prompt, requestId }) {
  const generation = getAuthSessionGeneration();
  const style = await createProjectResource('style-create', '/api/v1/visual-styles', { name, profile: prompt }, requestId);
  assertAuthSessionGeneration(generation);
  invalidate(K.visualStyles());
  return normalize(style);
}
function revision(id, supplied) {
  const value = supplied ?? revisions.get(key(id));
  if (!Number.isSafeInteger(value) || value < 1) throw new Error('请重新读取风格后再修改');
  return value;
}
export async function apiUpdateUserStyle(id, { name, prompt, baseRevision }) {
  const generation = getAuthSessionGeneration();
  const style = await requestJson('/api/v1/visual-styles/' + encodeURIComponent(id), { method: 'PATCH', body: { baseRevision: revision(id, baseRevision), ...(name !== undefined ? { name } : {}), ...(prompt !== undefined ? { profile: prompt } : {}) } });
  assertAuthSessionGeneration(generation);
  if (style?.id !== id) throw new Error('视觉风格响应归属异常');
  invalidate(K.visualStyles());
  return normalize(style);
}
export async function apiDeleteUserStyle(id, { baseRevision } = {}) {
  const generation = getAuthSessionGeneration();
  const result = await requestJson('/api/v1/visual-styles/' + encodeURIComponent(id), { method: 'DELETE', body: { baseRevision: revision(id, baseRevision) } });
  assertAuthSessionGeneration(generation);
  if (result?.id !== id || result.deleted !== true) throw new Error('视觉风格删除结果未确认');
  revisions.delete(key(id));
  invalidate(K.visualStyles());
  return result;
}
