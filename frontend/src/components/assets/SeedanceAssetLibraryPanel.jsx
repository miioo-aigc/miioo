/**
 * @file SeedanceAssetLibraryPanel.jsx
 * @structure-index
 *   folderReadVersion L177、handleOpenFolder L272、handleBackToFolders L720 隔离读取、批量上传与轮询。上传结果汇总 L549。
 * ─── 页面区块 ───────────────────────────────────────
 *   SeedanceAssetLibraryPanel：Seedance素材库子 Tab 和文件夹网格
 *   真人素材组：从真人素材接口读取，空数据时仅展示录入入口
 *   SeedanceFolderDetail：打开文件夹后的图片/视频列表与上传入口
 *   AddVirtualGroupCard：虚拟人像素材库的新建素材组入口
 *   ConfirmDialog / AssetsProjectRenameModal：删除确认与素材库重命名
 *   CreationLiveMaterialModal：复用创作模块的真人素材录入流程
 *   上传与审核轮询共享文件夹生命周期，在本面板汇总结果。核对失败提示、重选和部分成功。
 *   2026-10-29 新建入口复用 CreateCard，尺寸与业务行为不变。
 *   批量认证：当前素材组失效素材，三个并发，逐项结果汇总后统一刷新。
 * ─── 更新记录 ───────────────────────────────────────
 *   2026-12-26  上传和重新认证失败展示中文原因，仅有上传成功项时提示已提交审核。
 *   2026-12-07  认证尝试、上传和素材组读取隔离账号／面板／文件夹迟到结果；停止本地等待不撤销后台任务。
 *   2026-11-03  真人/虚拟人像素材组列表读取期间使用品牌青色 DotsLoading，并保持内容区居中。
 *   2026-07-24  按 Paper 设计稿新增真人人像素材库 UI，抽离文件夹卡片
 *   2026-07-24  按 Paper 设计稿校准「录入新的真人」卡片的渐变、描边和文字颜色
 *   2026-07-24  统一录入卡片和文件夹卡片的 270×180 基准比例及宽度边界
 *   2026-07-24  卡片不再因少量内容拉伸，网格间距固定为 16px
 *   2026-10-20  复用 AssetFolderGrid：按 216px 计算列数，均分空间并保留 270px 上限
 *   2026-07-24  增加素材库重命名和删除二次确认交互
 *   2026-07-24  复用创作模块真人素材弹窗，接入扫码录入和认证流程
 *   2026-07-24  增加文件夹详情页，接入真人素材图片上传与真实列表
 *   2026-07-27  支持文件夹上传图片和视频素材，并按媒体类型展示
 *   2026-07-27  按官方规则增加图片、视频和音频上传前校验
 *   2026-07-29  真人素材上传后立即刷新审核状态，并持续轮询审核终态
 *   2026-07-24  增加虚拟人像素材库卡片网格和新建素材组入口
 *   2026-07-24  接入 AIGC 素材组真实接口，真人与虚拟素材组按类型隔离
 *   2026-07-27  详情页素材卡片增加悬停预览、删除确认和删除后列表同步
 *   2026-08-17  文件夹上传入口增加本地上传/资产库选择，并限制资产库选择为图片和视频
 *   2026-08-17  资产库导入优先下载原图地址，避免将 AVIF 缩略图上传至 Seedance
 *   2026-09-02  素材组新增、重命名、删除的 400 错误透传 detail，并通过确认型 Notice 展示
 *   2026-11-13  打开素材文件夹失败时，页面错误态和 Toast 直接展示后端反馈。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAssetAsyncScope } from '../../hooks/useAssetAsyncScope';
import { resolvePublicErrorMessage } from '../../utils/ProviderModelMessages.js';

import { publishAssetChange } from '../../utils/assetManagementEvents';
import Tabs from '../ui/Tabs';
import { Button, CreateCard } from '../ui';
import ConfirmDialog from '../ConfirmDialog';
import CreationLiveMaterialModal from '../creation/CreationLiveMaterialModal';
import { showGlobalToast } from '../../stores/toastStore';
import { AssetsProjectRenameModal } from './AssetsProjectModals';
import { liveMaterialsApi as defaultLiveMaterialsApi } from '../../api/liveMaterials';
import SeedanceFolderCard from './SeedanceFolderCard';
import SeedanceFolderDetail from './SeedanceFolderDetail';
import AddVirtualGroupCard from './AddVirtualGroupCard';
import AssetFolderGrid from './AssetFolderGrid';
import { ASSET_CARD_ASPECT_RATIO } from './AssetFolderGridSizing';
import { createVideoFirstFrame, validateSeedanceUpload } from './SeedanceUploadValidation';
import SeedanceResolutionDialog from './SeedanceResolutionDialog';
import SeedanceAssetPreviewModal from './SeedanceAssetPreviewModal';
import AssetPickerModal from '../AssetPickerModal';
import { apiResolveMediaAssets } from '../../api/MediaAssets.js';
import { authFetch, getAuthSessionUserId } from '../../api/request';
import { normalizeImageUrl } from '../../utils/imageUrl';
import { downloadBlob } from '../../utils/downloadBlob';
import { startDownloadFeedback } from '../../utils/downloadFeedback';
import DotsLoading from '../DotsLoading';
import { AssetReadFailure } from './AssetManagementShared';
import { runSeedanceUploadQueue } from './SeedanceUploadQueue';

const SUB_TABS = [
  { value: 'virtual', label: '虚拟人像' },
  { value: 'real', label: '真人人像' },
];
const VIDEO_POSTER_STORAGE_KEY = 'seedance-video-posters';

function getBadRequestDetail(error) {
  if (error?.status !== 400) return '';
  return error.detail || error.message || '请求失败（400）';
}

function getStoredVideoPoster(assetId) {
  if (!assetId) return null;
  try {
    const posters = JSON.parse(localStorage.getItem(VIDEO_POSTER_STORAGE_KEY + ':' + getAuthSessionUserId()) || '{}');
    return posters[assetId] || null;
  } catch {
    return null;
  }
}

function storeVideoPoster(assetId, posterUrl) {
  if (!assetId || !posterUrl) return;
  try {
    const posters = JSON.parse(localStorage.getItem(VIDEO_POSTER_STORAGE_KEY + ':' + getAuthSessionUserId()) || '{}');
    localStorage.setItem(VIDEO_POSTER_STORAGE_KEY + ':' + getAuthSessionUserId(), JSON.stringify({ ...posters, [assetId]: posterUrl }));
  } catch {
    // 本地存储空间不足时仍使用当前会话中的首帧和视频原生首帧。
  }
}

function getLiveAssetType(asset) {
  const type = String(asset?.asset_type || asset?.assetType || asset?.type || 'image').toLowerCase();
  return type.startsWith('video/') ? 'video' : type;
}

function getLiveAssetUrl(asset) {
  const assetType = getLiveAssetType(asset);
  const mediaUrl = asset?.source_url
    || asset?.sourceUrl
    || asset?.file_url
    || asset?.fileUrl
    || asset?.preview_url
    || asset?.previewUrl;
  if (mediaUrl) return mediaUrl;
  return assetType === 'video' || assetType === 'audio'
    ? null
    : asset?.asset_ref_url || asset?.assetRefUrl || null;
}

function getLiveAssetPoster(asset) {
  return asset?.poster_url
    || asset?.posterUrl
    || asset?.thumbnail_url
    || asset?.thumbnailUrl
    || asset?.cover_url
    || asset?.coverUrl
    || asset?.first_frame_url
    || asset?.firstFrameUrl
    || null;
}

function getLiveAssetStatus(asset) {
  return String(asset?.status || '').trim().toLowerCase();
}

function isLiveAssetApproved(asset) {
  return ['active', 'approved', 'success', 'succeeded', 'completed', 'complete', 'ready', 'done'].includes(getLiveAssetStatus(asset));
}

function isLiveAssetRejected(asset) {
  return ['failed', 'rejected', 'reject', 'invalid', 'expired', 'revoked', 'error'].includes(getLiveAssetStatus(asset));
}

function isLiveAssetPending(asset) {
  return !isLiveAssetApproved(asset) && !isLiveAssetRejected(asset);
}

export default function SeedanceAssetLibraryPanel({
  initialTab = 'virtual',
  api = defaultLiveMaterialsApi,

}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const capturePanel = useAssetAsyncScope(api);
  const [folders, setFolders] = useState([]);
  const [virtualFolders, setVirtualFolders] = useState([]);
  const [foldersLoading, setFoldersLoading] = useState(true);
  const [foldersReadError, setFoldersReadError] = useState(false);
  const [liveMaterialModalOpen, setLiveMaterialModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [createVirtualGroupOpen, setCreateVirtualGroupOpen] = useState(false);
  const [creatingVirtualGroup, setCreatingVirtualGroup] = useState(false);
  const [activeFolder, setActiveFolder] = useState(null);
  const captureFolderAction = useAssetAsyncScope(JSON.stringify([activeTab, activeFolder?.id]));
  const [folderAssets, setFolderAssets] = useState([]);
  const [folderAssetsLoading, setFolderAssetsLoading] = useState(false);
  const [folderReadError, setFolderReadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [resolutionDialogOpen, setResolutionDialogOpen] = useState(false);
  const [previewAsset, setPreviewAsset] = useState(null);
  const [assetDeleteTarget, setAssetDeleteTarget] = useState(null);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [deletingAsset, setDeletingAsset] = useState(false);
  const [notice, setNotice] = useState(null);
  const assetPollRef = useRef(null);
  const folderReadVersion = useRef(0);
  const uploadPending = useRef(false);
  const assetPollTargetRef = useRef(null);
  const assetPollRequestRef = useRef(false);
  const uploadedAssetNamesRef = useRef(new Map());
  const uploadedAssetPostersRef = useRef(new Map());
  const folderListVersion = useRef(0);
  const authenticationAttempts = useRef(new Map());
  const batchAuthentication = useRef(null);
  const [batchAuthenticationFolder, setBatchAuthenticationFolder] = useState(null);

  const showToast = useCallback((message, type = 'error', duration) => {
    showGlobalToast(message, type, duration);
  }, []);

  const handleTabChange = (value) => {
    folderReadVersion.current++;
    stopAssetStatusPolling();
    setUploading(false);
    uploadPending.current = false;
    setAssetPickerOpen(false);
    setActiveTab(value);
    setActiveFolder(null);
    setFolderAssets([]);
  };

  const mapGroupToFolder = useCallback(async (group) => {
    let assets = [];
    try {
      if (group.state !== 'deleting') assets = await api.listAssets(group.id);
    } catch (error) {
      console.warn('[SeedanceAssetLibraryPanel] 获取素材组预览失败', error);
    }
    return {
      id: group.id,
      state: group.state,
      name: group.name || '未命名素材组',
      count: group.asset_count ?? assets.length,
      images: assets.filter(isLiveAssetApproved).slice(0, 2).map((asset) => {
        const assetType = getLiveAssetType(asset);
        const posterUrl = uploadedAssetPostersRef.current.get(asset.id) || getStoredVideoPoster(asset.id) || getLiveAssetPoster(asset);
        const mediaUrl = getLiveAssetUrl(asset);
        if (!mediaUrl && !posterUrl) return null;
        return assetType === 'video'
          ? { url: mediaUrl, type: 'video', posterUrl }
          : { url: posterUrl || mediaUrl, type: assetType, posterUrl };
      }).filter((preview) => preview?.url),
      groupType: group.group_type,
    };
  }, [api]);

  const refreshFolders = useCallback(async () => {
    const ticket = capturePanel();
    const version = ++folderListVersion.current;
    setFoldersLoading(true);
    setFoldersReadError(false);
    try {
      const groups = await api.listGroups();
      if (!ticket.isCurrent() || version !== folderListVersion.current) return;
      const realGroups = groups.filter((group) => String(group.group_type || '').toUpperCase() !== 'AIGC');
      const aigcGroups = groups.filter((group) => String(group.group_type || '').toUpperCase() === 'AIGC');
      const [nextFolders, nextVirtualFolders] = await Promise.all([
        Promise.all(realGroups.map(mapGroupToFolder)),
        Promise.all(aigcGroups.map(mapGroupToFolder)),
      ]);
      if (!ticket.isCurrent() || version !== folderListVersion.current) return;
      setFolders(nextFolders);
      setVirtualFolders(nextVirtualFolders);
    } catch (error) {
      if (!ticket.isCurrent() || version !== folderListVersion.current) return;
      console.warn('[SeedanceAssetLibraryPanel] 刷新素材库失败', error);
      setFoldersReadError(true);
    } finally {
      if (ticket.isCurrent() && version === folderListVersion.current) setFoldersLoading(false);
      ticket.release();
    }
  }, [api, mapGroupToFolder, capturePanel]);

  useEffect(() => {
    const refreshTimer = setTimeout(() => refreshFolders(), 0);
    return () => clearTimeout(refreshTimer);
  }, [refreshFolders]);

  const handleDelete = (folder) => setDeleteTarget(folder);

  const stopAssetStatusPolling = useCallback(() => {
    clearInterval(assetPollRef.current);
    assetPollRef.current = null;
    assetPollTargetRef.current?.ticket?.cancel();
    assetPollTargetRef.current?.ticket?.release();
    assetPollTargetRef.current = null;
    authenticationAttempts.current.forEach((ticket) => { ticket.cancel(); ticket.release(); });
    authenticationAttempts.current.clear();
    assetPollRequestRef.current = false;
  }, []);

  const handleOpenFolder = async (folder) => {
    if (folder.state === 'deleting') return showToast('素材组正在删除，请稍后刷新');
    const ticket = capturePanel();
    const version = ++folderReadVersion.current;
    stopAssetStatusPolling();
    setFolderReadError('');
    setUploading(false);
    uploadPending.current = false;
    setActiveFolder(folder);
    if (activeFolder?.id !== folder.id) setFolderAssets([]);
    setFolderAssetsLoading(true);
    try {
      const assets = await api.listAssets(folder.id, { refresh: true });
      if (!ticket.isCurrent() || version !== folderReadVersion.current) return;
      setFolderAssets(assets.map((asset) => ({
        ...asset,
        name: uploadedAssetNamesRef.current.get(asset.id) || asset.name,
        posterUrl: uploadedAssetPostersRef.current.get(asset.id) || getStoredVideoPoster(asset.id) || getLiveAssetPoster(asset),
      })));
    } catch (error) {
      if (!ticket.isCurrent() || version !== folderReadVersion.current) return;
      console.warn('[SeedanceAssetLibraryPanel] 获取文件夹素材失败', error);
      setFolderReadError(resolvePublicErrorMessage({ code: error?.code, message: error?.message, fallback: '获取失败' }));
    } finally {
      if (ticket.isCurrent() && version === folderReadVersion.current) setFolderAssetsLoading(false);
      ticket.release();
    }
  };

  const applyServerAssets = useCallback((assets, previousAssets = []) => {
    const previousById = new Map(previousAssets.map((asset) => [asset.id, asset]));
    const serverIds = new Set(assets.map((asset) => asset.id));
    const localPendingAssets = previousAssets.filter((asset) => asset.id && !serverIds.has(asset.id) && isLiveAssetPending(asset));
    return [...localPendingAssets, ...assets].map((asset) => {
      const previous = previousById.get(asset.id);
      if (previous) {
        const previousHasMedia = Boolean(
          previous.preview_url
          || previous.previewUrl
          || previous.source_url
          || previous.sourceUrl
          || previous.file_url
          || previous.fileUrl
          || previous.posterUrl
          || previous.poster_url
        );
        const serverHasMedia = Boolean(
          asset.preview_url
          || asset.previewUrl
          || asset.source_url
          || asset.sourceUrl
          || asset.file_url
          || asset.fileUrl
          || getLiveAssetPoster(asset)
        );
        // 轮询只改变审核字段，避免用服务端新对象替换已有媒体节点导致图片/视频闪刷。
        // 仅当旧对象还没有任何媒体地址、服务端首次补齐地址时合并一次媒体字段。
        if (previousHasMedia || !serverHasMedia) {
          return {
            ...previous,
            status: asset.status || previous.status,
            error_message: asset.error_message || previous.error_message,
            updated_at: asset.updated_at || previous.updated_at,
          };
        }
      }
      const nextAsset = {
        ...asset,
        name: uploadedAssetNamesRef.current.get(asset.id) || asset.name || previous?.name,
        posterUrl: uploadedAssetPostersRef.current.get(asset.id) || getStoredVideoPoster(asset.id) || getLiveAssetPoster(asset) || previous?.posterUrl,
      };
      return nextAsset;
    });
  }, []);

  const startAssetStatusPolling = (groupId, targetAssetId = null) => {
    if (assetPollRef.current && assetPollTargetRef.current?.groupId === groupId) {
      if (targetAssetId) assetPollTargetRef.current.assetIds.add(targetAssetId);
      return;
    }
    stopAssetStatusPolling();
    assetPollTargetRef.current = { groupId, assetIds: new Set(targetAssetId ? [targetAssetId] : []) };
    const target = assetPollTargetRef.current;
    let pollingAttempts = 0, pollingFailures = 0;
    const version = folderReadVersion.current;
    const ticket = capturePanel();
    target.ticket = ticket;
    const isCurrent = () => ticket.isCurrent() && assetPollTargetRef.current === target && version === folderReadVersion.current;

    const refreshStatus = async () => {
      if (!isCurrent()) { stopAssetStatusPolling(); return; }
      if (assetPollRequestRef.current) return;
      if (++pollingAttempts > 150) { stopAssetStatusPolling(); showToast('审核结果尚未确认，请稍后重新打开素材组查看'); return; }
      assetPollRequestRef.current = true;
      try {
        const assets = await api.listAssets(groupId, { refresh: true, signal: ticket.signal });
        if (!isCurrent()) return;
        pollingFailures = 0;
        const targetsFinished = target.assetIds.size > 0 && [...target.assetIds].every((id) => {
          const asset = assets.find((item) => item.id === id);
          return asset && (isLiveAssetApproved(asset) || isLiveAssetRejected(asset));
        });
        setFolderAssets((current) => {
          // 轮询可能比上传回调更早拿到新素材，上传期间只更新已有编号。
          const refreshed = applyServerAssets(assets, current);
          const byId = new Map(refreshed.map(item => [item.id, item]));
          const updated = current.map(item => byId.get(item.id) ?? item);
          if (current.some(item => item.uploadState === 'uploading')) return updated;
          const knownIds = new Set(current.map(item => item.id));
          return [...updated, ...refreshed.filter(item => !knownIds.has(item.id))];
        });
        // 目标素材尚未出现在刷新结果中时不能停止，否则会跳过上游审核同步。
        if (!uploadPending.current && targetsFinished) {
          stopAssetStatusPolling();
          await refreshFolders();
        }
      } catch (error) {
        console.warn('[SeedanceAssetLibraryPanel] 刷新真人素材审核状态失败', error);
        if (isCurrent() && ++pollingFailures >= 3) { stopAssetStatusPolling(); showToast('审核状态读取失败，原登记仍保留，请稍后重新打开素材组查看'); }
      } finally {
        if (isCurrent()) assetPollRequestRef.current = false;
      }
    };

    assetPollRef.current = setInterval(refreshStatus, 4000);
    refreshStatus();
  };

  const uploadAsset = async (file, { groupId, isCurrent, placeholderId, sourceAssetId }) => {
    const placeholderType = String(file.type || '').toLowerCase().startsWith('video/') ? 'video' : 'image';
    const uploadingPlaceholder = {
      id: placeholderId,
      name: file.name,
      asset_type: placeholderType,
      uploadState: 'uploading',
      status: 'uploading',
    };
    setFolderAssets((current) => [uploadingPlaceholder, ...current]);
    try {
      const validation = await validateSeedanceUpload(file);
      if (!isCurrent()) return;
      if (validation.error || !validation.type) {
        setFolderAssets((current) => current.filter((asset) => asset.id !== placeholderId));
        if (validation.errorCode === 'resolution') {
          return { error: validation.error || '分辨率不符合要求', resolution: true };
        }
        return { error: validation.error || '当前素材类型暂不支持上传' };
      }
      const asset = await api.uploadAsset(groupId, file, validation.type, file.name, sourceAssetId);
      if (!isCurrent()) return;
      if (!asset?.id) throw new Error('上传未返回素材编号');
      if (asset?.id) {
        uploadedAssetNamesRef.current.set(asset.id, file.name);
      }
      const pendingAsset = {
        ...asset,
        name: file.name,
        // 上传接口的初始状态不能代表审核结果，先强制进入审核中。
        status: 'pending',
        localFile: validation.type === 'video' ? file : null,
        posterUrl: getLiveAssetPoster(asset),
      };
      setFolderAssets((current) => current
        .filter(item => item.id !== pendingAsset.id)
        .map(item => item.id === placeholderId ? pendingAsset : item));
      // 与创作模块保持一致：上传成功后无条件启动素材组审核轮询。
      // 审核同步由 assets?refresh=true 触发，不能依赖上传接口返回的初始 status。
      startAssetStatusPolling(groupId, asset.id);

      // 首帧生成不阻塞上传请求，避免浏览器无法解码视频时导致接口永远不被调用。
      if (validation.type === 'video' && asset?.id) {
        createVideoFirstFrame(file)
          .then((firstFrameUrl) => {
            if (!isCurrent()) return;
            uploadedAssetPostersRef.current.set(asset.id, firstFrameUrl);
            storeVideoPoster(asset.id, firstFrameUrl);
            setFolderAssets((current) => current.map((item) => (
              item.id === asset.id ? { ...item, posterUrl: firstFrameUrl } : item
            )));
          })
          .catch((error) => {
            console.warn('[SeedanceAssetLibraryPanel] 生成视频首帧失败，将使用视频预览', error);
          });
      }
    } catch (error) {
      if (!isCurrent()) return;
      console.warn('[SeedanceAssetLibraryPanel] 上传素材失败', error);
      return { error: resolvePublicErrorMessage({ code: error?.code, message: error?.message, fallback: '上传失败，请重试' }) };
    } finally {
      if (isCurrent()) setFolderAssets((current) => current.filter((item) => item.id !== placeholderId));
    }
    return { success: true };
  };

  const handleDownloadAsset = async (asset) => {
    const feedback = startDownloadFeedback();
    try {
      const payload = await api.getAsset(asset.id);
      const current = payload?.asset || payload?.data || payload?.result || payload;
      const url = normalizeImageUrl(current.download_url || current.downloadUrl || current.original_url || current.source_url || current.file_url || current.url || current.preview_url);
      if (!url || url.startsWith("asset://")) throw new Error("素材暂不可下载");
      const response = await fetch(url, { credentials: 'omit' });
      if (!response.ok) throw new Error("下载失败，请重试");
      const blob = await response.blob();
      if (!blob.size || blob.type.includes("application/json") || blob.type.startsWith("text/")) throw new Error("未获取到有效素材文件");
      downloadBlob(blob, current.name || asset.name || "素材");
      await feedback.complete();
    } catch (error) {
      await feedback.fail(error.message || "下载失败，请重试");
    }
  };

  const assetToFile = async (asset) => {
    const assetId = asset?.assetId || asset?.asset_id || asset?.id;
    let blob;

    if (assetId) {
      // 认证需要原件，不能使用卡片缩略图或过期的预览地址。
      const resolved = await apiResolveMediaAssets({ assetIds: [assetId] });
      const original = resolved?.assets?.find(item => item.assetId === assetId && item.available);
      if (!original?.originalUrl) throw new Error('无法获取原文件，请确认资产仍可用');
      const response = await fetch(original.originalUrl, { credentials: 'omit' });
      if (!response.ok) throw new Error(`读取原文件失败：${response.status}`);
      blob = await response.blob();
      if (!blob.size || blob.type.startsWith('text/') || blob.type.includes('application/json')) {
        throw new Error('未获取到有效素材文件');
      }
    } else {
      const url = normalizeImageUrl(
        asset?.downloadUrl
        || asset?.download_url
        || asset?.originalUrl
        || asset?.original_url
        || asset?.largeUrl
        || asset?.large_url
        || asset?.fileUrl
        || asset?.file_url
        || asset?.url,
      );
      if (!url) throw new Error('资产缺少可下载地址');
      // 受控下载地址需要和业务 API 一样携带 Bearer，不能使用原生 fetch。
      const response = await authFetch(url);
      if (!response.ok) throw new Error(`下载资产失败: ${response.status}`);
      blob = await response.blob();
    }

    const assetType = String(asset?.asset_type || asset?.assetType || asset?.type || '').toLowerCase();
    const isVideo = assetType === 'video' || assetType.startsWith('video/');
    const fallbackType = isVideo ? 'video/mp4' : 'image/jpeg';
    const type = blob.type || fallbackType;
    const extension = isVideo
      ? 'mp4'
      : ({ 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heic' }[type] || 'jpg');
    const rawName = String(asset?.name || `asset-${asset?.id || Date.now()}`).trim();
    const existingExtension = rawName.split('.').pop()?.toLowerCase();
    const supportedExtensions = isVideo ? ['mp4', 'mov'] : ['jpeg', 'jpg', 'png', 'webp', 'gif', 'heic'];
    const name = supportedExtensions.includes(existingExtension)
      ? rawName
      : `${rawName || 'asset'}.${extension}`;
    return new File([blob], name, { type });
  };

  const uploadBatch = async (items, fromLibrary = false) => {
    if (!activeFolder || folderAssetsLoading || uploadPending.current || !items?.length) return;
    uploadPending.current = true;
    setUploading(true);
    const version = folderReadVersion.current;
    const groupId = activeFolder.id;
    const ticket = capturePanel();
    const isCurrent = () => ticket.isCurrent() && version === folderReadVersion.current;
    const batchId = crypto.randomUUID();
    try {
      const results = await runSeedanceUploadQueue(items, async (item, index) => {
        const file = fromLibrary ? await assetToFile(item) : item;
        if (!isCurrent()) return;
        return uploadAsset(file, { groupId, isCurrent, sourceAssetId: fromLibrary ? (item.assetId || item.asset_id) : undefined, placeholderId: `uploading-${batchId}-${index}` });
      }, isCurrent);
      if (!isCurrent()) return;
      const succeeded = results.filter((result) => result?.success).length;
      const failed = results.filter((result) => result?.error);
      if (failed.some((result) => result.resolution)) setResolutionDialogOpen(true);
      if (failed.length) {
        const details = results.flatMap((result, index) => result?.error
          ? [`${items[index].name || `素材${index + 1}`}：${result.error}`] : []);
        const submitted = succeeded > 0 ? '成功素材已提交认证审核。' : '';
        setNotice({ title: '批量上传结果', message: `上传成功 ${succeeded} 个，失败 ${failed.length} 个。${submitted}${details.join('；')}` });
      } else {
        showToast(`已上传 ${succeeded} 个素材，已提交认证审核`, 'success');
      }
    } finally {
      if (isCurrent()) {
        uploadPending.current = false;
        setUploading(false);
      }
      ticket.release();
    }
  };

  const handleUploadAssets = (files) => uploadBatch(files);
  const handleSelectLibraryAssets = (selectedAssets) => {
    setAssetPickerOpen(false);
    const unique = new Map(selectedAssets.map(item => [item.assetId || item.asset_id || item.id, item]));
    return uploadBatch([...unique.values()], true);
  };

  const handleDeleteManyAssets = async (assets) => {
    const ticket = captureFolderAction();
    try {
      const results = await runSeedanceUploadQueue(assets, async asset => {
        await api.deleteAsset(asset.id);
        if (ticket.isCurrent()) {
          setFolderAssets(current => current.filter(item => item.id !== asset.id));
          setPreviewAsset(current => current?.id === asset.id ? null : current);
        }
        return { success: true };
      }, ticket.isCurrent);
      if (!ticket.isCurrent()) return;
      const failed = results.filter(result => result?.error).length;
      const succeeded = results.filter(result => result?.success).length;
      showToast(failed ? `已删除${succeeded}项，${failed}项删除失败，请重试` : `已删除${succeeded}项素材`, failed ? 'error' : 'success');
      void refreshFolders();
    } finally { ticket.release(); }
  };

  const handleConfirmDeleteAsset = async () => {
    if (!assetDeleteTarget || deletingAsset) return;
    setDeletingAsset(true);
    const ticket = captureFolderAction();
    try {
      await api.deleteAsset(assetDeleteTarget.id);
      if (!ticket.isCurrent()) return;
      setFolderAssets((current) => current.filter((asset) => asset.id !== assetDeleteTarget.id));
      setPreviewAsset((current) => current?.id === assetDeleteTarget.id ? null : current);
      setAssetDeleteTarget(null);
      await refreshFolders();
      if (!ticket.isCurrent()) return;
      showToast('素材已删除', 'success');
    } catch (error) {
      if (!ticket.isCurrent()) return;
      console.warn('[SeedanceAssetLibraryPanel] 删除素材失败', error);
      showToast(resolvePublicErrorMessage({ code: error?.code, message: error?.message, fallback: '删除失败，请重试' }));
    } finally {
      if (ticket.isCurrent()) setDeletingAsset(false); ticket.release();
    }
  };

  const handleEdit = (folder) => {
    setRenameTarget(folder);
    setRenameValue(folder.name);
  };

  const handleRename = async () => {
    const nextName = renameValue.trim();
    if (!renameTarget || !nextName) return;

    const ticket = capturePanel();
    try {
      const updated = await api.updateGroup(renameTarget.id, { name: nextName });
      if (!ticket.isCurrent()) return;
      const updateFolderName = (current) => current.map((folder) => (
        folder.id === renameTarget.id ? { ...folder, name: updated.name || nextName } : folder
      ));
      setFolders(updateFolderName);
      setVirtualFolders(updateFolderName);
      setActiveFolder((current) => current?.id === renameTarget.id
        ? { ...current, name: updated.name || nextName }
        : current);
      setRenameTarget(null);
      setRenameValue('');
    } catch (error) {
      if (!ticket.isCurrent()) return;
      console.warn('[SeedanceAssetLibraryPanel] 保存真人素材库名称失败', error);
      const detail = getBadRequestDetail(error);
      if (detail) {
        setRenameTarget(null);
        setRenameValue('');
        setNotice({ title: '重命名失败', message: detail });
      } else {
        showToast(resolvePublicErrorMessage({ code: error?.code, message: error?.message, fallback: '重命名素材组失败，请重试' }));
      }
    } finally { ticket.release(); }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const ticket = capturePanel();
    try {
      await api.deleteGroup(deleteTarget.id);
      if (!ticket.isCurrent()) return;
      const removeFolder = (current) => current.filter((folder) => folder.id !== deleteTarget.id);
      setFolders(removeFolder);
      setVirtualFolders(removeFolder);
      setDeleteTarget(null);
    } catch (error) {
      if (!ticket.isCurrent()) return;
      console.warn('[SeedanceAssetLibraryPanel] 删除真人素材库失败', error);
      const detail = getBadRequestDetail(error);
      if (detail) {
        setDeleteTarget(null);
        setNotice({ title: '删除失败', message: detail });
      } else {
        showToast(resolvePublicErrorMessage({ code: error?.code, message: error?.message, fallback: '删除素材组失败，请重试' }));
      }
    } finally { ticket.release(); }
  };

  const handleOpenLiveMaterialModal = () => {
    setLiveMaterialModalOpen(true);
    refreshFolders();
  };

  const handleCloseLiveMaterialModal = () => {
    setLiveMaterialModalOpen(false);
    refreshFolders();
  };

  const handleOpenCreateVirtualGroup = () => {
    setRenameTarget(null);
    setRenameValue('');
    setCreateVirtualGroupOpen(true);
  };

  const handleCreateVirtualGroup = async () => {
    const nextName = renameValue.trim();
    if (!nextName || creatingVirtualGroup) return;
    setCreatingVirtualGroup(true);
    const ticket = capturePanel();
    try {
      const group = await api.createAigcGroup({ name: nextName });
      if (!ticket.isCurrent()) return;
      const folder = await mapGroupToFolder(group);
      if (!ticket.isCurrent()) return;
      setVirtualFolders((current) => [folder, ...current]);
      setCreateVirtualGroupOpen(false);
      setRenameValue('');
    } catch (error) {
      if (!ticket.isCurrent()) return;
      console.warn('[SeedanceAssetLibraryPanel] 创建AIGC素材组失败', error);
      const detail = getBadRequestDetail(error);
      if (detail) {
        setNotice({ title: '新建失败', message: detail });
      } else {
        showToast(resolvePublicErrorMessage({ code: error?.code, message: error?.message, fallback: '新建素材组失败，请重试' }));
      }
    } finally {
      if (ticket.isCurrent()) setCreatingVirtualGroup(false); ticket.release();
    }
  };

  const handleBackToFolders = () => {
    folderReadVersion.current++;
    stopAssetStatusPolling();
    setActiveFolder(null);
    setFolderAssets([]);
    refreshFolders();
  };

  const handleReauthenticate = async (asset, { batch = false } = {}) => {
    if (!asset?.id || !activeFolder || authenticationAttempts.current.has(asset.id)) return;
    if (!batch && batchAuthentication.current?.isCurrent()) return;
    const ticket = capturePanel();
    const folder = activeFolder;
    const version = folderReadVersion.current;
    const isCurrent = () => ticket.isCurrent() && version === folderReadVersion.current
      && authenticationAttempts.current.get(asset.id) === ticket;
    authenticationAttempts.current.set(asset.id, ticket);
    try {
      setFolderAssets((current) => current.map((item) => item.id === asset.id ? { ...item, status: 'pending' } : item));
      const replacement = await api.reauthenticate(asset.id, { signal: ticket.signal });
      if (!isCurrent()) return;
      setFolderAssets(current => [replacement, ...current.filter(item => item.id !== replacement.id)]);
      startAssetStatusPolling(folder.id, replacement.id);
      publishAssetChange('certification');
      if (!batch) {
        showToast('已重新提交审核', 'success');
        void handleOpenFolder(folder);
      }
      return { success: true };
    } catch (error) {
      if (!isCurrent()) return;
      const message = resolvePublicErrorMessage({
        code: error?.code, message: error?.message, fallback: batch ? '重新认证失败' : '重新认证失败，请重试',
      });
      if (!batch) {
        showToast(message);
        void handleOpenFolder(folder);
      }
      return { error: message };
    } finally {
      if (authenticationAttempts.current.get(asset.id) === ticket) authenticationAttempts.current.delete(asset.id);
      ticket.release();
    }
  };

  const expiredAssets = folderAssets.filter(asset =>
    ['expired', 'revoked', 'invalid'].includes(String(asset.status || '').trim().toLowerCase()));
  const batchAuthenticating = batchAuthenticationFolder === activeFolder?.id;

  const handleBatchReauthenticate = async (targets = expiredAssets) => {
    if (!Array.isArray(targets)) targets = expiredAssets;
    if (!activeFolder || folderAssetsLoading || folderReadError || !targets.length || batchAuthentication.current?.isCurrent()) return;
    const currentTargets = targets.map(asset => folderAssets.find(item => item.id === asset.id));
    if (!currentTargets.every(asset => asset && ['expired', 'revoked', 'invalid'].includes(String(asset.status || '').trim().toLowerCase()))) return;
    const ticket = captureFolderAction();
    const folder = activeFolder;
    batchAuthentication.current = ticket;
    setBatchAuthenticationFolder(folder.id);
    try {
      const results = await runSeedanceUploadQueue(currentTargets, asset => handleReauthenticate(asset, { batch: true }), ticket.isCurrent);
      if (!ticket.isCurrent()) return;
      const succeeded = results.filter(result => result?.success).length;
      const failed = results.filter(result => result?.error).length;
      showToast(failed ? `已完成${succeeded}项，${failed}项认证失败，请重试` : `已完成${succeeded}项素材认证`, failed ? 'error' : 'success');
      void handleOpenFolder(folder);
    } finally {
      if (batchAuthentication.current === ticket) {
        batchAuthentication.current = null;
        setBatchAuthenticationFolder(null);
      }
      ticket.release();
    }
  };

  useEffect(() => () => {
    folderReadVersion.current++;
    stopAssetStatusPolling();
    uploadedAssetNamesRef.current.clear();
    uploadedAssetPostersRef.current.clear();
  }, [stopAssetStatusPolling]);

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Seedance素材库">
      <div className="flex h-[48px] shrink-0 items-start justify-between px-[24px]">
        <Tabs options={SUB_TABS} value={activeTab} onChange={handleTabChange} variant="plain-ghost" gap="24px" />
        {activeFolder && <Button variant="secondary" loading={batchAuthenticating} style={{ marginTop: '6px', cursor: 'pointer' }}
          contentClassName="group-disabled:!text-white/30"
          disabled={folderAssetsLoading || Boolean(folderReadError) || !expiredAssets.length}
          onClick={handleBatchReauthenticate}>
          {batchAuthenticating ? '正在批量认证' : '批量认证失效素材'}
        </Button>}
      </div>
      {activeFolder ? (
        <>
          <SeedanceFolderDetail
            key={activeFolder.id}
            folder={activeFolder}
            assets={folderAssets}
            loading={folderAssetsLoading}
            error={folderReadError}
            uploading={uploading}
            onBack={handleBackToFolders}
            onUpload={handleUploadAssets}
            onSelectFromLibrary={() => setAssetPickerOpen(true)}
            onPreview={setPreviewAsset}
            onDownload={handleDownloadAsset}
            onDelete={setAssetDeleteTarget}
            onDeleteMany={handleDeleteManyAssets}
            onReauthenticate={handleReauthenticate}
            onReauthenticateMany={handleBatchReauthenticate}
            reauthenticating={batchAuthenticating}
          />
        </>
      ) : !foldersLoading && foldersReadError ? <AssetReadFailure /> : activeTab === 'real' ? (
        foldersLoading ? <div role="status" aria-label="真人人像列表加载中" className="flex min-h-0 flex-1 items-center justify-center"><DotsLoading size={5} color="#2DC3E1" gap={4} /></div> : <AssetFolderGrid className="min-h-0 flex-1 content-start overflow-y-auto px-[24px] py-[6px]">
          <CreateCard label="录入新的真人" onClick={handleOpenLiveMaterialModal} className="max-w-[270px] [&:enabled:hover>span:last-child]:!text-white" style={{ aspectRatio: ASSET_CARD_ASPECT_RATIO }} />
          {folders.map((folder) => (
            <SeedanceFolderCard
              key={folder.id}
              {...folder}
              maxWidth="none"
              aspectRatio={ASSET_CARD_ASPECT_RATIO}
              onOpen={() => handleOpenFolder(folder)}
              onEdit={() => handleEdit(folder)}
              onDelete={() => handleDelete(folder)}
            />
          ))}
        </AssetFolderGrid>
      ) : (
        foldersLoading ? <div role="status" aria-label="虚拟人像列表加载中" className="flex min-h-0 flex-1 items-center justify-center"><DotsLoading size={5} color="#2DC3E1" gap={4} /></div> : <AssetFolderGrid className="min-h-0 flex-1 content-start overflow-y-auto px-[24px] py-[6px]">
          <AddVirtualGroupCard className="[&:enabled:hover>span:last-child]:!text-white" onClick={handleOpenCreateVirtualGroup} maxWidth="none" aspectRatio={ASSET_CARD_ASPECT_RATIO} />
          {virtualFolders.map((folder) => (
            <SeedanceFolderCard
              key={folder.id}
              {...folder}
              maxWidth="none"
              aspectRatio={ASSET_CARD_ASPECT_RATIO}
              onOpen={() => handleOpenFolder(folder)}
              onEdit={() => handleEdit(folder)}
              onDelete={() => handleDelete(folder)}
            />
          ))}
        </AssetFolderGrid>
      )}

      {(renameTarget || createVirtualGroupOpen) && (
        <AssetsProjectRenameModal
          value={renameValue}
          onChange={setRenameValue}
          title={createVirtualGroupOpen ? '新建素材组' : '重命名'}
          nameLabel="素材组名称"
          confirming={createVirtualGroupOpen && creatingVirtualGroup}
          onConfirm={createVirtualGroupOpen ? handleCreateVirtualGroup : handleRename}
          onClose={() => {
            setRenameTarget(null);
            setCreateVirtualGroupOpen(false);
            setRenameValue('');
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="确定要删除吗？"
          description={`「${deleteTarget.name}」将被永久删除，无法恢复。`}
          confirmText="删除"
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {notice !== null && (
        <ConfirmDialog
          title={notice.title}
          description={notice.message}
          confirmText="确认"
          showCancel={false}
          onConfirm={() => setNotice(null)}
          onCancel={() => setNotice(null)}
          zIndex={12000}
        />
      )}

      {assetDeleteTarget && (
        <ConfirmDialog
          title="确认删除"
          description={`「${assetDeleteTarget.name || '该素材'}」删除后无法恢复，确定要删除吗？`}
          confirmText={deletingAsset ? '删除中...' : '删除'}
          onConfirm={handleConfirmDeleteAsset}
          onCancel={() => { if (!deletingAsset) setAssetDeleteTarget(null); }}
          zIndex={2100}
        />
      )}

      <CreationLiveMaterialModal
        open={liveMaterialModalOpen}
        qrOnly
        api={api}
        onClose={handleCloseLiveMaterialModal}
        onCreated={handleCloseLiveMaterialModal}
      />
      <SeedanceResolutionDialog open={resolutionDialogOpen} onClose={() => setResolutionDialogOpen(false)} />
      <SeedanceAssetPreviewModal asset={previewAsset} onClose={() => setPreviewAsset(null)} />
      <AssetPickerModal
        open={assetPickerOpen}
        excludedAssetIds={folderAssets.map(asset => asset.source_asset_id || asset.sourceAssetId).filter(Boolean)}
        accept="media"
        selectionMode="multiple"
        onClose={() => setAssetPickerOpen(false)}
        onConfirm={handleSelectLibraryAssets}
      />
    </section>
  );
}
