/**
 * @file StoryboardUploadSlots.jsx
 * @structure-index
 *
 * ─── 组件职责 ───────────────────────────────────────────────
 *   FrameUploadSlot  首帧/尾帧图片上传、资产选择和分镜快捷入口
 *   PanelUploadSlot  参考主体、参考图、参考视频和参考音频的单/多媒体槽位
 *   上传与预览      负责文件校验、业务域上传 API 和资产预选；媒体展示复用 StoryboardMediaPrimitives
 *
 * ─── 依赖边界 ───────────────────────────────────────────────
 *   组件只依赖明确的素材 props、业务域上传 API 和通用资产/预览组件；
 *   不读取 StoryboardPage、GenerateVideoPanel 或 ReferenceMediaEditor 的闭包变量。
 *
 * ─── 迁移边界 ───────────────────────────────────────────────
 *   FrameUploadSlot / PanelUploadSlot 只负责槽位展示、文件校验、上传和资产选择；
 *   素材列表写回、生成请求、Toast 和任务轮询由上层显式回调负责。
 *
 *   2026-10-26  悬停预览失败固定浮层并就地刷新，正常移出及素材移除行为保留
 *
 * ─── 更新记录 ───────────────────────────────────────────────
 *   2026-09-18  角色类缺失占位兼容 role 类型，复用主体页面 CharIcon
 *   2026-09-16  缺失主体占位名称样式对齐设计稿（字号改为 12px）
 *   2026-09-16  缺失主体占位图标复用主体页面 SubjectTypeIcons（道具用立方体 PropIcon）
 *   2026-09-16  缺失主体空占位支持悬停删除叉号，tooltip 跟随鼠标移动
 *   2026-09-16  参考素材与首尾帧移除按钮统一为悬停显示的叉号
 *   2026-08-17  参考素材选择器接收当前视频模型，Seedance 模型可展示认证素材库
 *   2026-08-28  PanelUploadSlot 支持上传和资产库确认前的业务素材数量校验
 *   2026-07-16  从生成面板上传区迁移完成；由 ReferenceMediaEditor 直接引入并复用
 *   2026-07-17  抽离媒体内容、删除按钮和首尾帧快捷卡片展示，上传与资产逻辑保持不变
 *   2026-08-10  首尾帧快捷入口支持异步处理后再写入槽位
 *   2026-08-10  首尾帧上传卡片改为三列等宽布局，首帧三个入口可完整撑满一行
 * 当前定义定位：getUploadFn L52；getFileLimit L58；toUploadedMedia L64；FrameUploadSlot L77；PanelUploadSlot L191。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import AssetPickerModal from '../AssetPickerModal';
import { apiUploadCreationAudio, apiUploadCreationImage, apiUploadCreationVideo } from '../../api/creation';
import { MediaContent, MediaRemoveButton, ShortcutMediaCard } from './StoryboardMediaPrimitives';
import StoryboardMediaHoverPreview from './MediaHoverPreview';
import { useHoverPreviewBoundary } from '../../hooks/useHoverPreviewBoundary';
import FileUploadButton from '../ui/FileUploadButton';
import { normalizeImageUrl } from '../../utils/imageUrl';
import { getUploadedImageId, getUploadedImageUrl } from '../../utils/storyboardReferenceAdapter';
import { CharIcon, SceneIcon, PropIcon } from '../subject/SubjectTypeIcons';
import Tooltip from '../ui/Tooltip';
import { apiResolveMediaAssets } from '../../api/MediaAssets';
import { getAuthSessionGeneration, assertAuthSessionGeneration } from '../../api/request';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";



function getUploadFn(file) {
  if (file.type.startsWith('video/')) return apiUploadCreationVideo;
  if (file.type.startsWith('audio/')) return apiUploadCreationAudio;
  return apiUploadCreationImage;
}

function getFileLimit(file) {
  if (file.type.startsWith('video/')) return { size: 200 * 1024 * 1024, label: '视频' };
  if (file.type.startsWith('audio/')) return { size: 50 * 1024 * 1024, label: '音频' };
  return { size: 20 * 1024 * 1024, label: '图片' };
}

function toUploadedMedia(result, file) {
  const url = normalizeImageUrl(getUploadedImageUrl(result));
  const assetId = getUploadedImageId(result);
  if (!url) return null;
  return {
    id: assetId || url,
    ...(assetId ? { assetId } : {}),
    url,
    name: file.name,
    type: file.type,
  };
}

export function FrameUploadSlot({ label, media, onUpload, onRemove, shortcutLabel, shortcutImage, shortcutTooltip, onShortcutSelect, shortcutItems = [], projectId }) {
  const assetId = media?.assetId || media?.asset_id;
  const resolveFrame = useCallback(async (url, { signal } = {}) => {
    if (!assetId || !projectId) return url;
    const generation = getAuthSessionGeneration();
    const result = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: [assetId] }, { signal });
    assertAuthSessionGeneration(generation);
    const asset = result.assets?.find(item => item.assetId === assetId && item.available);
    if (!asset?.originalUrl) throw new Error('首尾帧图片暂不可用');
    return asset.originalUrl;
  }, [assetId, projectId]);
  // 保留资产身份；首次列表解析未取得 URL 时也能独立重新授权。
  const frameMedia = media && { ...media, url: media.url || (assetId ? 'asset-frame:' + assetId : '') };
  const fileRef = useRef(null);
  const hoverTimerRef = useRef(null);
  const [hov, setHov] = useState(false);
  const [mediaHovered, setMediaHovered] = useState(false);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [previewPos, setPreviewPos] = useState(null);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const limit = getFileLimit(file);
    if (file.size > limit.size) {
      alert(`抱歉，平台暂不支持上传${limit.size / 1024 / 1024}M以上的${limit.label}资源！`);
      return;
    }
    try {
      const result = await getUploadFn(file)({ file, category: 'reference', project_id: projectId });
      const uploadedMedia = toUploadedMedia(result, file);
      if (!uploadedMedia) throw new Error('上传接口未返回素材地址');
      onUpload?.(uploadedMedia);
    } catch {
      alert('上传失败，请重试');
    }
    event.target.value = '';
  }

  const hoverBoundary = useHoverPreviewBoundary(() => setPreviewPos(null));
  useEffect(() => () => clearTimeout(hoverTimerRef.current), []);

  function startPreview(event) {
    hoverBoundary.enter();
    const { clientX, clientY } = event;
    clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      if (media?.url) setPreviewPos({ x: clientX, y: clientY });
    }, 500);
  }

  function movePreview(event) {
    setPreviewPos((position) => position ? { x: event.clientX, y: event.clientY } : position);
  }

  function stopPreview() {
    clearTimeout(hoverTimerRef.current);
    hoverBoundary.leave();
  }

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' }}>
        {label && <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>{label}</span>}
        <div style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFile} />
          {media ? (
            <div
              onMouseEnter={(event) => { setMediaHovered(true); startPreview(event); }}
              onMouseMove={movePreview}
              onMouseLeave={() => { setMediaHovered(false); stopPreview(); }}
              style={{ position: 'relative', width: '100%', aspectRatio: '1', borderRadius: '6px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.12)', boxSizing: 'border-box' }}
            >
              <MediaContent media={frameMedia} resolveSrc={resolveFrame} automaticRecovery />
              <MediaRemoveButton visible={mediaHovered} ariaLabel={`移除${label || '参考素材'}`} onClick={() => { clearTimeout(hoverTimerRef.current); hoverBoundary.dismiss(); onRemove?.(); }} />
            </div>
          ) : (
            <div
              onMouseEnter={() => setHov(true)}
              onMouseLeave={() => setHov(false)}
              style={{ width: '100%', aspectRatio: '1', borderRadius: '6px', border: `1px dashed ${hov ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.08)'}`, backgroundColor: '#1D1E1E', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', transition: 'border-color 0.12s', boxSizing: 'border-box' }}
            >
              <FileUploadButton onClick={() => fileRef.current?.click()}>本地上传</FileUploadButton>
              <FileUploadButton onClick={() => setAssetPickerOpen(true)}>从资产库选择</FileUploadButton>
            </div>
          )}
          {!media && [
            ...(shortcutLabel ? [{ image: shortcutImage, label: shortcutLabel, tooltip: shortcutTooltip, onSelect: onShortcutSelect || onUpload }] : []),
            ...shortcutItems,
          ].map((shortcut, index) => (
            <ShortcutMediaCard
              key={`${shortcut.label || 'shortcut'}-${index}`}
              image={shortcut.image}
              label={shortcut.label}
              tooltip={shortcut.tooltip}
              onSelect={shortcut.onSelect || onUpload}
              enabled={shortcut.enabled}
              stretch
            />
          ))}
        </div>
      </div>
      <AssetPickerModal
        accept="image"
        open={assetPickerOpen}
        onClose={() => setAssetPickerOpen(false)}
        projectId={projectId}
        onConfirm={(assets) => {
          const asset = assets?.[0];
          if (asset) onUpload?.({
            id: asset.id,
            assetId: asset.id,
            url: asset.fileUrl || asset.originalUrl || asset.original_url || asset.thumbnailUrl || asset.thumbnail_url || asset.url || asset.file_url || '',
            name: asset.name || asset.filename || '',
          });
          setAssetPickerOpen(false);
        }}
      />
      {previewPos && frameMedia?.url && createPortal(
        <StoryboardMediaHoverPreview resolveSrc={resolveFrame} onPinnedChange={hoverBoundary.pin} onDismiss={hoverBoundary.dismiss} url={frameMedia.url} isVideo={false} mouseX={previewPos.x} mouseY={previewPos.y} />,
        document.body,
      )}
    </>
  );
}

function ResolvedReferenceContent({ item, onResolvePreview }) {
  const identity = useRef(item);
  useEffect(() => { identity.current = item; }, [item]);
  const resolveSrc = useCallback((url, options) => onResolvePreview(identity.current, options), [onResolvePreview]);
  return <MediaContent media={item} resolveSrc={resolveSrc} automaticRecovery continuousRecovery />;
}

export function PanelUploadSlot({ onResolvePreview, label, onUpload, media, onRemove, accept = 'image/*', projectId, model = '', countLabel, mediaList, canAddMore = true, onRemoveItem, onAssetConfirm, onInsert, onValidateAdd, validationType }) {
  const fileRef = useRef(null);
  const hoverTimerRef = useRef(null);
  const [hov, setHov] = useState(false);
  const [hoveredMediaIndex, setHoveredMediaIndex] = useState(null);
  const [addHov, setAddHov] = useState(false);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [previewMedia, setPreviewMedia] = useState(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const isMultiMode = Array.isArray(mediaList);
  const THUMB = 120;

  async function handleFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const limit = getFileLimit(file);
    if (file.size > limit.size) {
      alert(`抱歉，平台暂不支持上传${limit.size / 1024 / 1024}M以上的${limit.label}资源！`);
      return;
    }
    const validationMessage = onValidateAdd?.([file]);
    if (validationMessage) {
      alert(validationMessage);
      event.target.value = '';
      return;
    }
    try {
      const result = await getUploadFn(file)({ file, category: 'reference', project_id: projectId });
      const uploadedMedia = toUploadedMedia(result, file);
      if (!uploadedMedia) throw new Error('上传接口未返回素材地址');
      onUpload?.(uploadedMedia);
    } catch {
      alert('上传失败，请重试');
    }
    event.target.value = '';
  }

  const hoverBoundary = useHoverPreviewBoundary(() => setPreviewMedia(null));
  useEffect(() => () => clearTimeout(hoverTimerRef.current), []);

  function startPreview(event, item) {
    hoverBoundary.enter();
    setMousePos({ x: event.clientX, y: event.clientY });
    clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      if (item?.url) setPreviewMedia({ url: item.url, isVideo: !!item.type?.startsWith('video') });
    }, 500);
  }

  function movePreview(event) {
    setMousePos({ x: event.clientX, y: event.clientY });
  }

  function stopPreview() {
    clearTimeout(hoverTimerRef.current);
    hoverBoundary.leave();
  }

  function renderMedia(item) {
    return onResolvePreview ? <ResolvedReferenceContent item={item} onResolvePreview={onResolvePreview} /> : <MediaContent media={item} automaticRecovery continuousRecovery />;
  }

  function renderUploadButtons() {
    return (
      <>
        <FileUploadButton onClick={() => fileRef.current?.click()}>本地上传</FileUploadButton>
        <FileUploadButton onClick={() => setAssetPickerOpen(true)}>从资产库选择</FileUploadButton>
      </>
    );
  }

  function renderEmptySubject(item, index) {
    const subjectType = item.subject_type || item.subjectType || item.type;
    const subjectName = item.name || '未命名主体';

    // 根据主体类型选择对应图标
    const IconComponent =
      subjectType === 'char' || subjectType === 'character' || subjectType === 'role' ? CharIcon :
      subjectType === 'scene' ? SceneIcon :
      subjectType === 'prop' ? PropIcon :
      null;
    if (!IconComponent) return null;

    return (
      <Tooltip label="请去主体页面创作该主体图" followCursor>
        <div
          onMouseEnter={() => setHoveredMediaIndex(index)}
          onMouseLeave={() => setHoveredMediaIndex(null)}
          style={{
            position: 'relative',
            width: `${THUMB}px`,
            height: `${THUMB}px`,
            borderRadius: '6px',
            overflow: 'hidden',
            flexShrink: 0,
            border: '1px solid rgba(255,255,255,0.12)',
            backgroundColor: '#1D1E1E',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
          }}
        >
          <IconComponent size={24} color="rgba(255,255,255,0.20)" />
          <span style={{ fontSize: '12px', lineHeight: '18px', color: 'rgba(255,255,255,0.35)', fontFamily: FONT, textAlign: 'center', maxWidth: '100px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{subjectName}</span>
          <MediaRemoveButton visible={hoveredMediaIndex === index} ariaLabel={`移除${subjectName}`} onClick={() => { onRemoveItem ? onRemoveItem(index) : onRemove?.(); }} />
        </div>
      </Tooltip>
    );
  }


  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' }}>
        {(label || countLabel) && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '8px' }}>
          {label && <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>{label}</span>}
          {countLabel && <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.35)', fontFamily: FONT, flexShrink: 0 }}>{countLabel}</span>}
        </div>}
        <input ref={fileRef} type="file" accept={accept} style={{ display: 'none' }} onChange={handleFile} />
        {isMultiMode ? (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {(mediaList || []).map((item, index) => {
              const isEmptySubject = !item.url && !item.image_url && !item.thumbnail_url && (item.subject_type || item.subjectType || (item.type && ['char', 'scene', 'prop', 'character', 'role'].includes(item.type)));

              if (isEmptySubject) {
                return <div key={item.id || item.subject_id || index}>{renderEmptySubject(item, index)}</div>;
              }

              return (
              <div key={item.id || index} onMouseEnter={(event) => { setHoveredMediaIndex(index); startPreview(event, item); }} onMouseMove={movePreview} onMouseLeave={() => { setHoveredMediaIndex(null); stopPreview(); }} style={{ position: 'relative', width: `${THUMB}px`, height: `${THUMB}px`, borderRadius: '6px', overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.12)' }}>
                {renderMedia(item)}
                <MediaRemoveButton visible={hoveredMediaIndex === index} ariaLabel={`移除${label || '参考素材'}`} onClick={() => { stopPreview(); onRemoveItem ? onRemoveItem(index) : onRemove?.(); }} />
              </div>
              );
            })}
            {canAddMore && <div onMouseEnter={() => setAddHov(true)} onMouseLeave={() => setAddHov(false)} style={{ width: `${THUMB}px`, height: `${THUMB}px`, borderRadius: '6px', flexShrink: 0, border: `1px dashed ${addHov ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.08)'}`, backgroundColor: '#1D1E1E', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', transition: 'border-color 0.12s', cursor: 'pointer' }}>{renderUploadButtons()}</div>}
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {media ? (
              <div onMouseDown={(event) => { if (onInsert) event.preventDefault(); }} onClick={() => onInsert?.(media)} onMouseEnter={(event) => { setHoveredMediaIndex(0); startPreview(event, media); }} onMouseMove={movePreview} onMouseLeave={() => { setHoveredMediaIndex(null); stopPreview(); }} style={{ position: 'relative', width: '120px', height: '120px', borderRadius: '6px', overflow: 'hidden', flexShrink: 0, border: `1px solid ${onInsert ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.12)'}`, cursor: onInsert ? 'pointer' : 'default' }}>
                {renderMedia(media)}
                {media.type?.startsWith('audio') && <span style={{ position: 'absolute', bottom: '6px', left: 0, right: 0, paddingInline: '4px', textAlign: 'center', fontSize: '11px', color: 'rgba(255,255,255,0.40)', fontFamily: FONT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{media.name}</span>}
                <MediaRemoveButton visible={hoveredMediaIndex === 0} ariaLabel={`移除${label || '参考素材'}`} onClick={() => { clearTimeout(hoverTimerRef.current); hoverBoundary.dismiss(); onRemove?.(); }} />
              </div>
            ) : (
              <div onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{ width: '120px', height: '120px', borderRadius: '6px', flexShrink: 0, border: `1px dashed ${hov ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.08)'}`, backgroundColor: '#1D1E1E', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', transition: 'border-color 0.12s' }}>{renderUploadButtons()}</div>
            )}
          </div>
        )}
      </div>
      <AssetPickerModal
        accept={accept.startsWith('video') ? 'video' : accept.startsWith('image') ? 'image' : accept.startsWith('audio') ? 'audio' : 'all'}
        open={assetPickerOpen}
        onClose={() => setAssetPickerOpen(false)}
        projectId={projectId}
        model={model}
        preSelectedIds={isMultiMode ? (mediaList || []).map((item) => item.assetId || item.id).filter((id) => id && !id.startsWith('blob:')) : (media?.assetId || (!media?.id?.startsWith('blob:') ? media?.id : null)) ? [media.assetId || media.id] : []}
        preSelectedUrls={isMultiMode ? (mediaList || []).map((item) => item.url).filter(Boolean) : (media?.url ? [media.url] : [])}
        onConfirm={(assets) => {
          const validationMessage = onValidateAdd?.(assets || [], validationType);
          if (validationMessage) {
            alert(validationMessage);
            return;
          }
          onAssetConfirm?.(assets);
          setAssetPickerOpen(false);
        }}
      />
      {previewMedia && createPortal(
        <StoryboardMediaHoverPreview onPinnedChange={hoverBoundary.pin} onDismiss={hoverBoundary.dismiss} url={previewMedia.url} isVideo={previewMedia.isVideo} mouseX={mousePos.x} mouseY={mousePos.y} />,
        document.body,
      )}
    </>
  );
}
