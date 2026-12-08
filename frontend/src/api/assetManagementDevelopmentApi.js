/**
 * 资产库专属开发期 API。
 *
 * 仅由资产库四个一级页面显式注入，不在共享 API 模块中自动降级，
 * 因此素材选择器、项目资产概况、角色页和其他业务入口仍使用真实接口。
 * 真实接口联调完成后可删除本文件，并移除 AssetsPage 中的开发 API 注入。
 */

import { assetManagementApi, createAssetManagementApi } from './assetManagement';
import {
  assetManagementDevelopmentMockEnabled,
  completeAssetManagementDevelopmentMockUpload,
  handleAssetManagementDevelopmentMockRequest,
  liveMaterialsDevelopmentMock,
  previewHistoryEdit,
} from './assetManagementDevelopmentMock';
import { liveMaterialsApi } from './liveMaterials';
import { createAssetEditConversationPreview } from './AssetEditConversationPreview';

export function createAssetAcceptanceApi(api, ownerId) {
  if (!assetManagementDevelopmentMockEnabled) return api;
  const conversationEdits = createAssetEditConversationPreview(ownerId);
  return { ...api, conversationEdits, history: { ...api.history, conversationEdits } };
}

export const assetManagementDevelopmentApi = assetManagementDevelopmentMockEnabled
  ? createAssetManagementApi({
    request: (path, options) => handleAssetManagementDevelopmentMockRequest(path, options),
    uploadContent: completeAssetManagementDevelopmentMockUpload,
  })
  : assetManagementApi;
if (assetManagementDevelopmentMockEnabled) assetManagementDevelopmentApi.history.editPreview = previewHistoryEdit;

export const liveMaterialsDevelopmentApi = assetManagementDevelopmentMockEnabled
  ? {
    createAuthSession: (payload) => liveMaterialsDevelopmentMock.createAuthSession(payload),
    getAuthSessionStatus: (sessionId) => liveMaterialsDevelopmentMock.getAuthSessionStatus(sessionId),
    createAigcGroup: (payload) => liveMaterialsDevelopmentMock.createAigcGroup(payload),
    updateGroup: (groupId, payload) => liveMaterialsDevelopmentMock.updateGroup(groupId, payload),
    getAsset: (assetId) => liveMaterialsDevelopmentMock.getAsset(assetId),
    deleteAsset: (assetId) => liveMaterialsDevelopmentMock.deleteAsset(assetId),
    deleteGroup: (groupId) => liveMaterialsDevelopmentMock.deleteGroup(groupId),
    listGroups: () => liveMaterialsDevelopmentMock.listGroups(),
    listAssets: (groupId) => liveMaterialsDevelopmentMock.listAssets(groupId),
    uploadAsset: (groupId, file, assetType, name) => liveMaterialsDevelopmentMock.uploadAsset(groupId, file, assetType, name),
  }
  : liveMaterialsApi;
