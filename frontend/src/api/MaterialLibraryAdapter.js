import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite, readProjectWrite } from './projectWriteJournal.js';
import { apiUploadMediaAsset, apiResolveMediaAssets } from './MediaAssets.js';
import { listMaterialGroups, listGroupMaterials, readMaterialGroup, readMaterial,
  renameMaterialGroup, registerMaterial, createMaterialGroup, deleteMaterialResource,
  createMaterialAuthSession, readMaterialAuthSession, refreshMaterial } from './MaterialsV1.js';

let registrationTail = Promise.resolve();
function registerInOrder(groupId, assetId, name) {
  const generation = getAuthSessionGeneration();
  const execute = async () => {
    assertAuthSessionGeneration(generation);
    return registerMaterial(groupId, assetId, name);
  };
  const task = registrationTail.then(execute, execute);
  registrationTail = task.catch(() => {});
  return task;
}
const groupView = group => ({ ...group, id: group.groupId, group_type: group.type === 'aigc' ? 'AIGC' : 'REAL', asset_count: group.materialCount });
export async function materialView(material, { signal } = {}) {
  let media;
  if (material.state === 'active') {
    const resolved = await apiResolveMediaAssets({ assetIds: [], materialIds: [material.materialId] }, { signal });
    media = resolved.materials?.find(item => item.materialId === material.materialId && item.available);
  }
  return { ...material, id: material.materialId, materialId: material.materialId, group_id: material.groupId, asset_type: material.assetType, status: material.state,
    source_asset_id: material.sourceAssetId, source_url: media?.originalUrl || null,
    preview_url: media?.originalUrl || null, download_url: media?.downloadUrl || null,
    thumbnail_url: media?.thumbnailUrl || null, poster_url: media?.posterUrl || null };
}
export async function listGroups(options) { return (await listMaterialGroups({}, options)).map(groupView); }
export async function listAssets(groupId, { refresh = false, signal } = {}) {
  const items = await listGroupMaterials(groupId, { signal });
  // 显式观察审核中的素材；不因列表展示扫描供应商所有组。
  if (refresh) {
    for (const item of items) {
      signal?.throwIfAborted();
      if (['processing', 'active', 'unknown', 'rejected', 'failed'].includes(item.state)) {
        try { Object.assign(item, await refreshMaterial(item.materialId)); }
        catch (error) { if (![409, 429].includes(error.status)) throw error; }
      }
    }
  }
  const views = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, items.length) }, async () => {
    while (next < items.length) { const index = next++; signal?.throwIfAborted(); views[index] = await materialView(items[index], { signal }); }
  }));
  return views;
}
export async function createAigcGroup({ name }) { return groupView(await createMaterialGroup(name)); }
export async function updateGroup(id, { name }) { return groupView(await renameMaterialGroup(id, name)); }
export async function getAsset(id, options) { return materialView(await readMaterial(id, options), options); }

const INVALID_MATERIAL_UPLOAD_CODES = new Set([
  'ASSET_NOT_FOUND', 'ASSET_NOT_READY', 'ASSET_EXPIRED', 'ASSET_SOURCE_CHANGED',
  'ASSET_SIZE_MISMATCH', 'ASSET_INPUT_INVALID', 'MATERIAL_IMAGE_INVALID',
  'MATERIAL_VIDEO_INVALID', 'MATERIAL_NOT_FOUND', 'BODY_INVALID',
]);

export async function uploadAsset(groupId, file, _type, name, sourceAssetId) {
  // 已有资产直接用原编号登记，刷新后仍能按 sourceAssetId 禁选。
  if (sourceAssetId) {
    return runProjectWrite('material-library:' + groupId + ':' + sourceAssetId, { sourceAssetId }, async (record, save) => {
      if (!record.materialId) {
        record.materialId = (await registerInOrder(groupId, sourceAssetId, name || file.name)).materialId;
        save();
      }
      return materialView(await readMaterial(record.materialId));
    });
  }
  return runProjectWrite('material-upload:' + groupId + ':' + JSON.stringify([file.name, file.size, file.lastModified]), { name: file.name, size: file.size, modified: file.lastModified }, async (record, save) => {
    if (!record.assetId) { record.assetId = (await apiUploadMediaAsset(file)).assetId; save(); }
    if (!record.materialId) {
      record.materialId = (await registerInOrder(groupId, record.assetId, name || file.name)).materialId;
      save();
    }
    return materialView(await readMaterial(record.materialId));
  }, {
    // 登记被拒绝后，仅复用已上传且仍可用于登记的原件。
    keepOnError: (record, error) => Boolean(record.assetId && !record.materialId)
      && !INVALID_MATERIAL_UPLOAD_CODES.has(error.code),
  });
}
async function deleteResource(kind, id) {
  return runProjectWrite('material-delete-intent:' + kind + ':' + id, { kind, id }, async (record, save) => {
    if (record.revision === undefined) {
      const current = kind === 'groups' ? await readMaterialGroup(id) : await readMaterial(id);
      record.revision = current.revision; save();
    }
    return deleteMaterialResource(kind, id, { revision: record.revision, scope: 'upstream', ...(kind === 'groups' ? { confirmCascade: true } : {}) });
  });
}
export const deleteGroup = id => deleteResource('groups', id);
export const deleteAsset = id => deleteResource('items', id);
export async function createAuthSession() {
  let session;
  try { session = await createMaterialAuthSession(); } catch (error) { if (!error.session) throw error; session = error.session; }
  if (['failed', 'expired'].includes(session.state)) throw Object.assign(new Error(session.errorMessage || session.errorCode || '认证会话已失败或过期，请重新发起'), { code: session.errorCode });
  if (!session.launchUrl && session.state !== 'completed') throw new Error(session.state === 'unknown' ? '认证会话结果未知，请勿重复创建' : '认证会话尚未就绪，请稍后重试');
  return { ...session, session_id: session.sessionId, launch_url: session.launchUrl };
}
export async function getAuthSessionStatus(id) {
  const session = await readMaterialAuthSession(id);
  return { ...session, status: ['failed', 'expired'].includes(session.state) ? 'failed' : session.state === 'completed' ? 'completed' : 'pending',
    group: session.groupId ? groupView(await readMaterialGroup(session.groupId)) : null };
}
export async function reauthenticate(id, { signal } = {}) {
  signal?.throwIfAborted();
  const original = await readMaterial(id);
  if (!original.sourceAssetId) throw new Error('该素材没有本地原件，请重新上传原文件提交审核');
  return runProjectWrite('material-reauth:' + id, { id }, async (record, save) => {
    if (!record.materialId) { record.materialId = (await registerInOrder(original.groupId, original.sourceAssetId, original.name)).materialId; save(); }
    signal?.throwIfAborted();
    return materialView(await readMaterial(record.materialId), { signal });
  });
}
/** 保留“选组认证当前定稿”流程；冻结原图，active之后才绑定角色。 */
export async function certifySubjectFinal(groupId, projectId, subjectId) {
  return runProjectWrite('subject-certification:' + subjectId, { groupId, projectId, subjectId }, async (record, save) => {
    if (!record.sourceAssetId) {
      const subject = await requestJson('/api/v1/drama-subjects/' + encodeURIComponent(subjectId));
      if (subject.projectId !== projectId || subject.kind !== 'character') throw new Error('认证目标不是当前项目角色');
      const candidates = await requestJson('/api/v1/drama-subjects/' + encodeURIComponent(subjectId) + '/candidates');
      const primary = candidates.items?.find(item => item.id === subject.primaryCandidateId);
      if (!primary?.assetId) throw new Error('请先设置角色定稿图');
      record.sourceAssetId = primary.assetId; record.primaryCandidateId = primary.id; record.subjectRevision = subject.revision; record.name = subject.name; save();
    }
    if (!record.materialId) {
      const material = await registerInOrder(groupId, record.sourceAssetId, record.name);
      record.materialId = material.materialId; save();
    }
    let material = await readMaterial(record.materialId);
    if (['processing', 'unknown'].includes(material.state)) {
      try { material = await refreshMaterial(record.materialId); }
      catch (error) { if (![409, 429].includes(error.status)) throw error; }
    }
    if (material.state !== 'active' || material.assetType !== 'image') {
      const pending = ['registering', 'processing', 'unknown'].includes(material.state);
      throw Object.assign(new Error(pending ? '认证仍在审核或结果未知，原记录已保留，稍后继续查询' : '该图片认证未通过，不能绑定角色'), { certificationPending: pending, status: pending ? undefined : 422 });
    }
    const subject = await requestJson('/api/v1/drama-subjects/' + encodeURIComponent(subjectId));
    if (subject.projectId !== projectId || subject.primaryCandidateId !== record.primaryCandidateId) throw Object.assign(new Error('角色定稿图已改变，未自动绑定旧图片'), { status: 409 });
    if (subject.materialId !== record.materialId) {
      if (subject.revision !== record.subjectRevision) throw Object.assign(new Error('角色内容已变化，请核对后再绑定，未覆盖其他修改'), { status: 409 });
      await requestJson('/api/v1/drama-subjects/' + encodeURIComponent(subjectId), { method: 'PATCH',
        body: { baseRevision: record.subjectRevision, materialId: record.materialId } });
    }
    return { materialId: record.materialId, status: 'active', subject_id: subjectId, primary_asset_id: record.sourceAssetId, group_id: groupId };
  });
}
export async function listSubjectBindings(projectId) {
  const response = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/subjects?kind=character');
  if (!Array.isArray(response?.items)) throw new Error('角色列表响应异常');
  const bindings = [];
  for (const subject of response.items) {
    const pending = readProjectWrite('subject-certification:' + subject.id);
    if (pending?.fingerprint) {
      const input = JSON.parse(pending.fingerprint);
      if (input.projectId === projectId) {
        try { await certifySubjectFinal(input.groupId, projectId, subject.id); }
        catch (error) {
          bindings.push({ subject_id: subject.id, subject_type: 'character', group_id: input.groupId,
            primary_asset_id: pending.sourceAssetId, status: error.certificationPending || !error.status ? 'pending' : 'failed', error_message: error.message });
          continue;
        }
      }
    }
    const current = pending ? await requestJson('/api/v1/drama-subjects/' + encodeURIComponent(subject.id)) : subject;
    if (!current.materialId) continue;
    let material;
    try { material = await readMaterial(current.materialId); }
    catch (error) {
      if (error.status !== 404) throw error;
      const candidates = await requestJson('/api/v1/drama-subjects/' + encodeURIComponent(subject.id) + '/candidates');
      bindings.push({ subject_id: subject.id, subject_type: 'character', material_id: current.materialId,
        primary_asset_id: candidates.items?.find(item => item.id === current.primaryCandidateId)?.assetId, status: 'failed' });
      continue;
    }
    bindings.push({ subject_id: subject.id, subject_type: 'character', material_id: material.materialId,
      group_id: material.groupId, primary_asset_id: material.sourceAssetId, status: material.state });
  }
  return bindings;
}
