import * as materials from './MaterialLibraryAdapter.js';
import { apiResolveMediaAssets } from './MediaAssets.js';
export const apiCreateLiveMaterialAuthSession = materials.createAuthSession;
export const apiGetLiveMaterialAuthSessionStatus = materials.getAuthSessionStatus;
export const apiCreateAigcMaterialGroup = materials.createAigcGroup;
export const apiUpdateLiveMaterialGroup = materials.updateGroup;
export const apiGetLiveMaterialAsset = materials.getAsset;
export const apiDeleteLiveMaterialAsset = materials.deleteAsset;
export const apiDeleteLiveMaterialGroup = materials.deleteGroup;
export const apiListLiveMaterialGroups = materials.listGroups;
export const apiListLiveMaterialAssets = materials.listAssets;
export const apiUploadLiveMaterialAsset = materials.uploadAsset;
export async function apiGetLiveMaterialPreview(id, options) {
  const asset = await materials.getAsset(id, options);
  return { asset, previewUrl: asset.preview_url || null };
}
export async function apiGetLiveMaterialPreviewByRef(ref, { signal } = {}) {
  if (!ref) return null;
  if (String(ref).startsWith('asset://')) throw new Error('旧供应商引用缺少本地素材身份，无法重签预览');
  if (/^https?:/.test(ref)) return ref;
  const result = await apiResolveMediaAssets({ assetIds: [], materialIds: [ref] }, { signal });
  return result.materials?.find(item => item.materialId === ref && item.available)?.originalUrl || null;
}
export const apiBindSubjectFinalAsset = (groupId, { project_id, subject_id }) => materials.certifySubjectFinal(groupId, project_id, subject_id);
export const apiListLiveMaterialSubjectBindings = materials.listSubjectBindings;
export const liveMaterialsApi = {
  createAuthSession: apiCreateLiveMaterialAuthSession, getAuthSessionStatus: apiGetLiveMaterialAuthSessionStatus,
  createAigcGroup: apiCreateAigcMaterialGroup, updateGroup: apiUpdateLiveMaterialGroup,
  getAsset: apiGetLiveMaterialAsset, getPreview: apiGetLiveMaterialPreview, getPreviewByRef: apiGetLiveMaterialPreviewByRef,
  deleteAsset: apiDeleteLiveMaterialAsset, deleteGroup: apiDeleteLiveMaterialGroup,
  listGroups: apiListLiveMaterialGroups, listAssets: apiListLiveMaterialAssets, uploadAsset: apiUploadLiveMaterialAsset,
  listSubjectBindings: apiListLiveMaterialSubjectBindings, bindSubjectFinalAsset: apiBindSubjectFinalAsset,
  reauthenticate: materials.reauthenticate,
};
