import { mergeStoryboardMediaItems } from '../../utils/storyboardMediaDedup';
/**
 * @file GenerateImagePanel.jsx
 * @structure-index
 *
 * ─── 组件职责 ───────────────────────────────────────────────
 *   生成面板容器       负责图片生成表单、参考图编辑区和结果列表布局
 *   模型与分辨率状态   负责模型能力加载及当前分辨率联动
 *   GenerationModelField / GenerationOptionFields  参数选择纯展示组合
 *   ReferenceImageField  参考图展示、上传入口和删除回调组合
 *   GenerationSubmitButton  底部生成动作纯展示按钮
 *   参考图状态         负责本地上传、资产库选择、预览和删除
 *   生成结果状态       通过显式回调接收结果列表更新和定稿写回
 *   媒体详情弹窗       负责生成图片详情查看和下载交互
 *   下载反馈           直链下载统一启动全局下载 Toast/进度反馈
 *
 * ─── 依赖边界 ───────────────────────────────────────────────
 *   页面通过 props 注入页面级 UI、提示词构建器和业务回调；
 *   图片上传 API、模型 API 和资产选择能力在本组件内部使用；
 *   不引用页面入口、页面 Store 或页面闭包变量。
 *
 * ─── 更新记录 ───────────────────────────────────────────────
 *   2026-09-18  下载入口接入全局下载 Toast/进度反馈
 *   2026-08-11  手动新增空白分镜保持空提示词，不代入后端返回的默认内容，并跳过异步表单恢复覆盖
 *   2026-08-10  收敛异步恢复 effect 的依赖快照，修复热更新时依赖数组长度变化的 React 警告
 *   2026-08-05  修复异步表单恢复时首次空状态回写，确保上传参考图快照恢复后才触发持久化
 *   2026-08-10  合并当前主体引用与普通参考图时统一去重，删除同图重复项时同步清理旧快照副本
 *   2026-07-30  修复主体参考列新增资产未带入创作图片面板：保留已保存表单状态，实时合并当前分镜主体引用，不再过滤 avif/derived 预览地址
 *   2026-08-03  参考主体与普通参考图分别归一化后再合并为图片生成输入，避免类型和重复项混淆

 * 2026-10-23：模型目录仅采用服务器可用项，失败/空目录暂停提交并保留草稿。
 * 当前定义定位：normalizeShotReference L54；GenerateImagePanel L65。
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import AssetPickerModal from '../AssetPickerModal';
import MediaDetailModal from '../MediaDetailModal';
import { useAvailableModels } from '../../hooks/useAvailableModels';
import ModelReadStatus from '../feedback/ModelReadStatus';
import { apiUploadCreationAudio, apiUploadCreationImage, apiUploadCreationVideo } from '../../api/creation';
import { normalizeImageUrl } from '../../utils/imageUrl';
import { downloadUrlWithFeedback } from '../../utils/downloadFeedback';
import { getReferenceImagePathKey, normalizeStoryboardImageReferences, normalizeStoryboardReferenceGroups } from '../../utils/referenceMediaAdapter';
import { getUploadedImageId, getUploadedImageUrl } from '../../utils/storyboardReferenceAdapter';
import { normalizeStoryboardModelList } from '../../utils/storyboardModelAdapter';
import { isManualBlankPromptProtected } from '../../utils/storyboardManualBlank';
import { GenerationModelField, GenerationOptionFields } from './GenerationParamsFields';
import GenerationSubmitButton from './GenerationSubmitButton';
import ReferenceImageField from './ReferenceImageField';
import { ImgUploadCard } from './StoryboardImageUpload';
import ImageResultCard from './ImageResultCard';

const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

function normalizeShotReference(ref, chars, scenes, props) {
  if (!ref) return null;
  if (ref.url) return ref;
  if (!ref.type || !ref.id) return ref;
  const subjects = ref.type === 'char' ? chars : ref.type === 'scene' ? scenes : props;
  const found = subjects?.find((subject) => subject.id === ref.id);
  return found?.imageUrl
    ? { ...ref, url: normalizeImageUrl(found.imageUrl), name: found.name }
    : ref;
}

export default function GenerateImagePanel({
  shot,
  isManualBlank = false,
  projectId,
  chars = [],
  scenes = [],
  props = [],
  onClose,
  onGenerate,
  onShowToast,
  generatedImages = [],
  onSetGeneratedImages,
  onSettleImage,
  projectRatio,
  buildStoryboardPrompt,
  ModalCloseBtn,
  PanelPromptInput,
  embedded = false,
  onCandidateMedia,
  formState,
  onFormStateChange,
}) {
  const { models: availableModels, loading: modelsLoading, error: modelsError, retry: retryModels } = useAvailableModels('image');
  const modelList = useMemo(() => normalizeStoryboardModelList(availableModels, 'image'), [availableModels]);
  const [model, setModel] = useState(() => formState?.model || '');
  const [resolution, setResolution] = useState(() => formState?.resolution || '');
  const formStateHydratedRef = useRef(Array.isArray(formState?.refImages));

  useEffect(() => {
    if (modelsLoading) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const merged = modelList;
      if (merged.length > 0) {
        const first = merged.find(m => m.is_default) || merged[0];
        // 保留当前可用模型和分辨率，后台刷新不能恢复旧表单值。
        setModel(previous => merged.some(item => item.value === previous) ? previous : first.value);
      }

    });
    return () => { active = false; };
  }, [modelList, modelsLoading]);
  // 提示词：仅暂存在当前弹窗的本地 state，编辑不回写分镜列表字段。
  // 关闭面板时组件卸载、本地态丢弃，下次打开按 shot 当前字段重新生成初始内容。
  // 手动新增的空白分镜保持空提示词，不代入后端返回的默认内容。
  // 点击「生成分镜图」时才把 prompt 随 onGenerate 传回后端。
  const [prompt, setPrompt] = useState(() => (
    isManualBlankPromptProtected(isManualBlank, formState) ? '' : (formState?.prompt ?? buildStoryboardPrompt(shot))
  ));
  const [promptUserEdited, setPromptUserEdited] = useState(() => formState?.prompt_user_edited === true);
  const [refImages, setRefImages] = useState(() => {
    const shotReferences = [];
    // 添加主体参考图——为项目主体补全 url/name（否则标签丢失 type 会变紫色）
    if (shot?.mainRefs?.length > 0) {
      shot.mainRefs.forEach(ref => {
        const normalized = normalizeShotReference(ref, chars, scenes, props);
        if (normalized?.url) shotReferences.push(normalized);
      });
    }
    // 已保存的弹窗状态优先保留；当前分镜列表新增的主体参考补到末尾。
    // 不能再按文件后缀过滤主体图，资产库返回的 avif/derived 地址也是有效预览地址。
    return normalizeStoryboardImageReferences({
      subjects: shotReferences,
      images: formState?.refImages,
    });
  });
  const [refImgPickerOpen, setRefImgPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mediaDetailOpen, setMediaDetailOpen] = useState(false);
  const [mediaDetailActiveIdx, setMediaDetailActiveIdx] = useState(0);
  // 将异步恢复所需的多个输入收敛为一个快照，保持 effect 依赖数组长度稳定，
  // 也避免开发热更新把旧的单项依赖数组与新的多项数组进行比较。
  const formRestoreSnapshot = useMemo(() => ({
    formState,
    mainRefs: shot?.mainRefs,
  }), [formState, shot?.mainRefs]);

  // 父级可能先挂载面板、后收到异步恢复的创作表单。恢复完成前不能把本地
  // 初始空值回传保存；首次收到快照时恢复提示词和参考图。
  useEffect(() => {
    const { formState: restoredFormState, mainRefs } = formRestoreSnapshot;
    if (restoredFormState == null || formStateHydratedRef.current || !Array.isArray(restoredFormState.refImages)) return;
    const restoreTimer = setTimeout(() => {
      setModel(restoredFormState.model || '');
      setResolution(restoredFormState.resolution || '');
      if (!isManualBlankPromptProtected(isManualBlank, restoredFormState) && typeof restoredFormState.prompt === 'string') setPrompt(restoredFormState.prompt);
      setPromptUserEdited(restoredFormState.prompt_user_edited === true);
      setRefImages(normalizeStoryboardImageReferences({
        subjects: mainRefs,
        images: restoredFormState.refImages,
      }));
      formStateHydratedRef.current = true;
    }, 0);
    return () => clearTimeout(restoreTimer);
  }, [formRestoreSnapshot, isManualBlank]);

  useEffect(() => {
    if (!formStateHydratedRef.current) return;
    onFormStateChange?.({ model, resolution, prompt, prompt_user_edited: promptUserEdited, refImages });
  }, [model, resolution, prompt, promptUserEdited, refImages, onFormStateChange]);

  // 获取当前模型支持的分辨率（从后端 capabilities 派生）
  const currentModel = useMemo(() => modelList.find(m => m.value === model), [model, modelList]);
  const availableResolutions = (() => {
    const caps = currentModel?.capabilities || {};
    const allRes = (caps.supported_resolutions?.length ? caps.supported_resolutions : caps.supported_sizes) || [];
    if (projectRatio && currentModel?.resolutionSizeMap) {
      return allRes.filter(r => {
        const ratios = currentModel.resolutionSizeMap[r] || {};
        return Object.keys(ratios).length === 0 || Object.keys(ratios).includes(projectRatio);
      });
    }
    return allRes;
  })();

  // 只在真实能力不再包含当前选项时校正分辨率。
  useEffect(() => {
    if (!availableResolutions.length || availableResolutions.includes(resolution)) return;
    const timer = setTimeout(() => setResolution(availableResolutions[0]), 0);
    return () => clearTimeout(timer);
  }, [availableResolutions, resolution]);

  const maxRefImages = currentModel?.capabilities?.max_reference_images;
  const refCountText = maxRefImages != null ? `${refImages.length}/${maxRefImages}` : null;
  const canAddRef = maxRefImages == null || refImages.length < maxRefImages;

  // 当模型切换时，重置分辨率
  function handleModelChange(label) {
    const selected = modelList.find((item) => item.label === label);
    if (!selected) return;

    setModel(selected.value);
    const capabilities = selected.capabilities || {};
    const resolutions = (capabilities.supported_resolutions?.length
      ? capabilities.supported_resolutions
      : capabilities.supported_sizes) || [];
    const compatibleResolutions = projectRatio && selected.resolutionSizeMap
      ? resolutions.filter((item) => {
          const ratios = selected.resolutionSizeMap[item] || {};
          return Object.keys(ratios).length === 0 || Object.keys(ratios).includes(projectRatio);
        })
      : resolutions;
    if (compatibleResolutions.length > 0 && !compatibleResolutions.includes(resolution)) {
      setResolution(compatibleResolutions[0]);
    }
  }

  async function handleRefImageUpload(file) {
    try {
      const result = await apiUploadCreationImage({
        file,
        category: 'reference',
        project_id: projectId,
      });
      const uploadedUrl = normalizeImageUrl(getUploadedImageUrl(result));
      if (!uploadedUrl) throw new Error('上传接口未返回参考图地址');

      // 添加到参考图列表（不再自动插入提示词标签，标签由用户手动 @ 引入）
      setRefImages(prev => normalizeStoryboardReferenceGroups({
        images: [...prev, { id: getUploadedImageId(result, uploadedUrl), assetId: getUploadedImageId(result), url: uploadedUrl, name: file.name }],
      }).images);

      return result;
    } catch (error) {
      console.error('主体图上传失败:', error);
      onShowToast?.('主体图上传失败', 'error');
      throw error;
    }
  }

  // 从资产库选择参考图
  function handleRefImageAssetConfirm(selectedAssets) {
    if (!selectedAssets || selectedAssets.length === 0) return;
    const newItems = selectedAssets.map(a => ({
      id: a.id,
      assetId: a.id, // 标记来自资产库，用于 preSelectedIds 匹配
      url: normalizeImageUrl(a.fileUrl || a.originalUrl || a.original_url || a.thumbnailUrl || a.thumbnail_url || a.url || a.file_url),
      name: a.name || a.filename || '',
    }));
    setRefImages(prev => {
      const merged = [...prev, ...newItems];
      const normalized = normalizeStoryboardReferenceGroups({ images: merged }).images;
      return maxRefImages != null ? normalized.slice(0, maxRefImages) : normalized;
    });
    setRefImgPickerOpen(false);
  }

  async function handleRefFileChange(files) {
    // ReferenceImageField 已将原生 change 事件转换为文件数组；这里不要再读取 target.files。
    const selectedFiles = Array.from(files || []);
    if (!selectedFiles.length) return;

    for (const file of selectedFiles) {
      if (file.size > 20 * 1024 * 1024) { onShowToast?.('抱歉，平台暂不支持上传20M以上的图片资源！', 'error'); continue; }
      try {
        await handleRefImageUpload(file);
      } catch {
        // 错误已在 handleRefImageUpload 中处理
        // 继续处理下一个文件
      }
    }
  }

  function removeRefImage(id) {
    setRefImages((prev) => {
      const target = prev.find((img) => img.id === id);
      const targetPath = target?.url ? getReferenceImagePathKey(target.url) : null;
      return normalizeStoryboardReferenceGroups({
        images: prev.filter((img) => {
          if (img.id === id) return false;
          return !targetPath || getReferenceImagePathKey(img.url) !== targetPath;
        }),
      }).images;
    });
  }

  async function handleGenerate() {
    if (loading || modelsLoading || !modelList.some(item => item.value === model)) return;
    if (!prompt.trim()) {
      onShowToast?.('请输入提示词', 'warning');
      return;
    }
    setLoading(true);
    const placeholder = `pending-${Date.now()}`;
    const refImagesSnapshot = refImages.map(r => ({ url: r.url, fileUrl: r.url }));
    onSetGeneratedImages((prev) => [{ url: null, settled: false, id: placeholder, refImages: refImagesSnapshot, prompt, model, resolution, created_at: new Date().toISOString().replace('T', ' ').slice(0, 19) }, ...prev]);
    try {
      const result = await onGenerate?.({ model, resolution, prompt, refImages });
      onSetGeneratedImages(prev => mergeStoryboardMediaItems(
        prev.filter(item => item.id !== placeholder),
        (result?.candidates || []).map(item => ({ ...item, settled: Boolean(item.is_finalized) })),
      ));
      onShowToast?.('图片生成成功', 'success');
    } catch (err) {
      onSetGeneratedImages((prev) => prev.filter((item) => item.id !== placeholder));
      const status = err?.status;
      const msg = err?.message || '';
      if (msg) {
        console.error('[GenerateImagePanel] 图片生成错误详情:', { status, msg, err });
      }
      if (status === 502 || status === 504 || msg.includes('fetch') || msg.includes('Network')) {
        onShowToast?.('生成服务暂时不可用，请稍后重试', 'error');
      } else if (status === 429) {
        onShowToast?.('生成请求过于频繁，请稍后再试', 'error');
      } else if (status === 401 || status === 403) {
        onShowToast?.('登录已过期，请重新登录', 'error');
      } else if (status === 422) {
        onShowToast?.(msg || '生成参数有误，请检查后重试', 'error');
      } else if (status) {
        onShowToast?.(msg || `生成失败（${status}），请稍后重试`, 'error');
      } else {
        onShowToast?.(msg || '生成失败，请检查网络连接后重试', 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  const imageReferenceItems = useMemo(() => {
    return refImages.map((img) => ({
      id: img.id,
      name: img.name || (img.url ? img.url.split('/').pop()?.split('?')[0]?.replace(/\.[^.]+$/, '') || '参考图' : '参考图'),
      _type: 'image',
    }));
  }, [refImages]);


  const content = (
    <>
      {/* 点击空白关闭 */}
      {!embedded && <div
        style={{ position: 'fixed', inset: 0, zIndex: 900, pointerEvents: 'auto' }}
        onMouseDown={onClose}
      />}
      <div
        style={{
          position: embedded ? 'relative' : 'fixed', right: embedded ? undefined : '24px', top: embedded ? undefined : '60px', bottom: embedded ? undefined : '24px',
          width: embedded ? '100%' : '600px', height: embedded ? '100%' : undefined, zIndex: embedded ? undefined : 901,
          display: 'flex', flexDirection: 'column',
          backgroundColor: '#161616',
          borderRadius: embedded ? 0 : '12px',
          border: embedded ? 0 : '1px solid rgba(255,255,255,0.08)',
          boxShadow: embedded ? 'none' : '-10px 24px 64px rgba(0,0,0,0.60)',
          animation: embedded ? 'none' : 'slideInRight 220ms cubic-bezier(0.22,1,0.36,1) forwards',
          overflow: 'hidden',
          pointerEvents: 'auto',
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {!embedded && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', flexShrink: 0 }}>
          <span style={{ fontSize: '16px', lineHeight: '20px', color: '#FFFFFF', fontFamily: FONT_MEDIUM, fontWeight: 500 }}>生成分镜图</span>
          <ModalCloseBtn onClick={onClose} />
        </div>}

        {/* 内容区：左表单 + 右预览 */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          {/* 左侧表单 */}
          <div style={{ display: 'flex', flexDirection: 'column', width: embedded ? '457px' : '419px', flexShrink: 0, padding: embedded ? '16px 16px 80px 24px' : '8px 12px 80px 24px', gap: '20px', overflowY: 'auto', boxSizing: 'border-box' }}>
            <PanelPromptInput value={prompt} onChange={(value) => { setPromptUserEdited(true); setPrompt(value); }} referenceItems={[...chars.map(item => ({ ...item, _type: 'char' })), ...scenes.map(item => ({ ...item, _type: 'scene' })), ...props.map(item => ({ ...item, _type: 'prop' })), ...imageReferenceItems]} />
            <ModelReadStatus loading={modelsLoading} error={modelsError} empty={!modelList.length} onRetry={retryModels} />
            <GenerationModelField
              value={modelsLoading ? '加载中...' : (modelList.find(m => m.value === model)?.label || '请选择')}
              options={modelList.map(m => m.label)}
              onChange={handleModelChange}
              disabled={modelsLoading}
            />

            <ReferenceImageField
              images={refImages}
              countLabel={refCountText}
              canAdd={canAddRef}
              onFilesSelected={handleRefFileChange}
              onRemove={removeRefImage}
              onOpenAssetPicker={() => setRefImgPickerOpen(true)}
            />
            <AssetPickerModal accept="image" open={refImgPickerOpen} onClose={() => setRefImgPickerOpen(false)} projectId={projectId} preSelectedIds={refImages.map(img => img.assetId).filter(Boolean)} preSelectedUrls={refImages.map(img => img.url).filter(Boolean)} onConfirm={handleRefImageAssetConfirm} />

            <GenerationOptionFields resolution={resolution} resolutionOptions={availableResolutions} onResolutionChange={setResolution} />

          </div>

          {/* 右侧图片列表 */}
          <div style={{ display: embedded ? 'none' : 'flex', flex: 1, overflowY: 'auto', flexDirection: 'column', gap: '12px', paddingLeft: '12px', paddingRight: '24px', paddingTop: '8px', paddingBottom: '8px', background: '#161616', height: '100%', boxSizing: 'border-box' }}>
            <ImgUploadCard
              projectId={projectId}
              onUpload={async (file) => {
                try {
                  const isVideo = file.type.startsWith('video/');
                  const isAudio = file.type.startsWith('audio/');
                  const maxSize = isVideo ? 200 * 1024 * 1024 : isAudio ? 50 * 1024 * 1024 : 20 * 1024 * 1024;
                  const typeLabel = isVideo ? '视频' : isAudio ? '音频' : '图片';
                 if (file.size > maxSize) { alert(`抱歉，平台暂不支持上传${maxSize / 1024 / 1024}M以上的${typeLabel}资源！`); return; }
                 const uploadFn = isVideo ? apiUploadCreationVideo : isAudio ? apiUploadCreationAudio : apiUploadCreationImage;
                  const result = await uploadFn({ file, category: 'reference', project_id: projectId });
                  const uploadedUrl = result.uploaded_url || result.uploadedUrl || result.url || result.file_url || '';
                  // 仅加入候选列表，不自动定稿；只有勾选「定稿」才会传入封面
                  const candidate = { url: normalizeImageUrl(uploadedUrl), settled: false, id: result.asset_id || result.id || uploadedUrl, asset_id: result.asset_id || result.assetId || null, media_type: 'image', source: 'local-upload' };
                  onSetGeneratedImages((prev) => [candidate, ...prev]);
                  onCandidateMedia?.(candidate);
                } catch {
                  onShowToast?.('上传失败，请重试', 'error');
                }
              }}
              onAssetSelect={(assets) => {
                assets.forEach(a => {
                  const url = normalizeImageUrl(a.fileUrl || a.originalUrl || a.original_url || a.thumbnailUrl || a.thumbnail_url || a.url || a.file_url);
                  // 仅加入候选列表，不自动定稿；只有勾选「定稿」才会传入封面
                  if (url) {
                    const candidate = { url, settled: false, id: a.id || url, asset_id: a.asset_id || a.assetId || a.id || null, media_type: 'image', source: 'asset-library' };
                    onSetGeneratedImages((prev) => [candidate, ...prev]);
                    onCandidateMedia?.(candidate);
                  }
                });
              }}
            />
            {generatedImages.map((img, i) => (
              <ImageResultCard
                key={img.id ?? img.url + i}
                imageUrl={img.url}
                settled={img.settled}
                onView={() => { setMediaDetailActiveIdx(i); setMediaDetailOpen(true); }}
                onSettledChange={(newSettled) => {
                  onSetGeneratedImages((prev) =>
                    prev.map((item, idx) =>
                      idx === i ? { ...item, settled: newSettled } : { ...item, settled: newSettled ? false : item.settled }
                    )
                  );
                  if (img.url) onSettleImage?.(img.url, newSettled, img);
                }}
                onDownload={(imageUrl) => {
                  if (!imageUrl) return;
                  downloadUrlWithFeedback(imageUrl, imageUrl.split('/').pop() || 'image.jpg');
                }}
              />
            ))}
          </div>
        </div>

        {/* footer: 生成按钮 — 绝对定位于底部 */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            width: embedded ? '457px' : '419px',
            padding: '16px 24px',
            background: '#161616',
            borderBottomLeftRadius: '16px',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <GenerationSubmitButton
            loading={false}
            disabled={loading || modelsLoading || !modelList.some(item => item.value === model) || !prompt.trim()}
            disabledReason={!prompt.trim() ? '请输入提示词' : ''}
            label="生成分镜图"
            type="image"
            onClick={handleGenerate}
          />
        </div>
      </div>
      {mediaDetailOpen && (
        <MediaDetailModal
          zIndex={902}
          mode="image"
          source="ai-generated"
          images={generatedImages.filter(img => img.url).map(img => ({
            id: img.id,
            url: img.url,
            fileUrl: img.url,
            is_primary: img.settled ?? false,
            prompt: img.prompt || prompt,
            model: img.model || model,
            resolution: img.resolution || resolution,
            created_at: img.created_at,
            refImages: (img.refImages && img.refImages.length > 0) ? img.refImages : refImages.filter(r => r.url).map(r => ({ url: normalizeImageUrl(r.url || r.fileUrl || ''), fileUrl: r.url })),
          }))}
          name={`镜头 ${String(shot?.number ?? 1).padStart(2, '0')}`}
          shotNumber={`镜头 ${String(shot?.number ?? 1).padStart(2, '0')}`}
          generatedAt={generatedImages[mediaDetailActiveIdx]?.created_at || null}
          showDelete={false}
          showDownload={true}
          activeIndex={mediaDetailActiveIdx}
          onClose={() => setMediaDetailOpen(false)}
          onDownload={(imageId, fileUrl) => {
            const imageUrl = fileUrl || generatedImages[mediaDetailActiveIdx]?.url;
            if (!imageUrl) return;
            downloadUrlWithFeedback(imageUrl, `storyboard-image-${imageId || 'download'}.jpg`);
          }}
        />
      )}

    </>
  );
  return embedded ? content : createPortal(content, document.body);
}
