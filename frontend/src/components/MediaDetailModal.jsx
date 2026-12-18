import { useDramaSnapshotReferences } from '../hooks/useDramaSnapshotReferences';
import { formatEastEightDateTime } from '../utils/formatTime';
import ProjectMediaDetailPanel from './creation/ProjectMediaDetailPanel';
import ProjectDetailReferences from './creation/ProjectDetailReferences';
/**
 * @structure-index
 * 依赖与常量 → 弹窗状态/编辑回调 → 预览与候选切换 → 共用详情面板 → 删除确认。
 * 2026-12-04：右栏固定360px，复用14px文字、参数标签、渐隐滚动和编辑图标；取消整体缩放。
 */

import { useRef, useState } from 'react';
import MediaVideoPlayerBar from './ui/MediaVideoPlayerBar';
import { useModalSize } from '../utils/useModalSize';
import LocalImageEditor from './image-edit/LocalImageEditor';
import { ImageEditContext } from './image-edit/ImageEditContext';
import ConfirmDialog from './ConfirmDialog';
import Toggle from './Toggle';
import { normalizeImageUrl } from '../utils/imageUrl';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

export default function MediaDetailModal({
  projectId,
  activeIndex = 0,
  onActiveIndexChange,
  mode = 'image',
  images = [],
  name = '',
  description = '',
  videoUrl = null,
  showDelete = false,
  shotNumber = '',
  generatedAt = '',
  showDownload = true,
  zIndex = 200,
  source = '',
  onClose,
  onDownload,
  onDeleteImage,
  onPrimaryChange,
  onSaveToAsset,
  onCreateImage,
  showPrimaryBadge = true,
  hidePromptForImportedSource = false,
}) {
  const { width: modalW, height: modalH, scale: modalScale } = useModalSize(1200, 800, false);
  const videoRef = useRef(null);
  const imgs = images ?? [];
  const defaultIdx = activeIndex >= 0 && activeIndex < imgs.length ? activeIndex : imgs.findIndex((img) => img.is_primary);
  const [activeImg, setActiveImg] = useState(defaultIdx >= 0 ? defaultIdx : 0);
  const [hovClose, setHovClose] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editMode, setEditMode] = useState(null);


  const currentImg = imgs[activeImg];
  const snapshot = currentImg?.generation;
  const references = useDramaSnapshotReferences(projectId, snapshot?.references);
  if (editMode) return <LocalImageEditor mode={editMode} card={{ ...currentImg, imageUrl: currentImg?.fileUrl ?? currentImg?.url }} onClose={() => setEditMode(null)} onComplete={() => { setEditMode(null); onClose?.(); }} onSave={onCreateImage} />;
  const isPrimary = currentImg?.is_primary ?? false;
  const currentSource = currentImg?.detailSource || currentImg?.source || source;
  const refImages = snapshot ? references : (currentSource === 'local-upload' ? [] : (currentImg?.refImages ?? [])).map((ref) => {
    const url = typeof ref === 'string' ? ref : ref?.url ?? ref?.fileUrl ?? ref?.file_url;
    return typeof ref === 'string' ? { url: normalizeImageUrl(url) } : { ...ref, url: normalizeImageUrl(url) };
  }).filter((ref) => ref.url);

  // 分镜模式 / 非分镜模式判断
  const isShotMode = !!shotNumber;
  // 当前图片的生成参数（模型、分辨率、画面比例）
  const genModel = currentImg?.model || null;
  const genResolution = currentImg?.resolution || null;
  const genRatio = currentImg?.ratio || null;
  // 是否 AI 生成
  const isAiGenerated = !currentSource || currentSource === 'ai-generated' || currentSource === 'subject-image';
  const canShowGenerationInfo = isAiGenerated || currentSource === 'asset-library';
  // 来源标签
  const sourceLabel = currentSource === 'local-upload' ? '本地上传' : currentSource === 'asset-library' ? '资产库' : '';
  const visiblePrompt = hidePromptForImportedSource && currentSource === 'asset-library'
    ? ''
    : (currentImg?.input_prompt ?? currentImg?.prompt ?? '');
  const isImageMode = mode === 'image';


  return (
    <ImageEditContext.Provider value={mode === 'image' ? setEditMode : null}>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: zIndex,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        }}
        onClick={onClose}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: `${modalW}px`,
            height: `${modalH}px`,
            transform: `scale(${modalScale})`,
            transformOrigin: 'center center',
            borderRadius: '16px',
            overflow: 'hidden',
            boxShadow: '#00000099 -10px 24px 64px',
            backgroundColor: '#161616',
            border: '1px solid #FFFFFF14',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
            paddingTop: '20px',
            paddingBottom: '20px',
            paddingLeft: '24px',
            paddingRight: '24px',
            backgroundColor: '#161616',
          }}>
            <span style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '16px', lineHeight: '20px', letterSpacing: '0.01em', color: '#FFFFFF' }}>查看详情</span>
            <button
              type="button"
              style={{
                width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: hovClose ? '#FFFFFF14' : 'transparent', border: 'none', cursor: 'pointer',
                borderRadius: '6px', padding: 0, flexShrink: 0, transition: 'background 0.12s',
              }}
              onMouseEnter={() => setHovClose(true)}
              onMouseLeave={() => setHovClose(false)}
              onClick={onClose}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
                <path d="M12 4L4 12M4 4L12 12" stroke="#FFFFFF99" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {/* Body */}
          <div style={{ display: 'flex', height: isImageMode ? undefined : `${modalH - 60}px`, flex: 1, minHeight: isImageMode ? 0 : undefined }}>
            {/* Left: preview + thumbnails */}
            <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, flexShrink: 1, flexBasis: '0%', minWidth: 0, minHeight: 0, backgroundColor: '#0D0D0D' }}>
              {/* Main media */}
              <div style={{ flexGrow: 1, flexShrink: 1, flexBasis: '0%', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0, position: 'relative', backgroundColor: '#0A0A0A' }}>
                {mode === 'video' && videoUrl ? (
                  <video
                    src={videoUrl}
                    ref={videoRef} playsInline
                    style={{ maxWidth: '100%', maxHeight: '100%', display: 'block', padding: '16px', boxSizing: 'border-box' }}
                  />
                ) : (
                  <img
                    src={currentImg?.fileUrl ?? currentImg?.url ?? null}
                    alt=""
                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', display: 'block', padding: '16px', boxSizing: 'border-box', transition: 'opacity 0.15s' }}
                  />
                )}
              </div>

              {mode === 'video' && videoUrl && <MediaVideoPlayerBar displayScale={modalScale} videoRef={videoRef} src={videoUrl} />}

              {/* Thumbnails */}
                <div style={{
                  flexShrink: 0,
                  paddingTop: '14px', paddingBottom: '16px', paddingLeft: '16px', paddingRight: '16px',
                  backgroundColor: '#161616',
                  borderTop: '1px solid #FFFFFF0F',
                }}>
                  <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', alignItems: 'center' }}>
                    {imgs.map((img, idx) => {
                      const thumbUrl = img.fileUrl ?? img.url ?? null;
                      if (!thumbUrl) return null;
                      const isActive = idx === activeImg;
                      return (
                        <div
                          key={img.id ?? idx}
                          style={{
                            borderRadius: '6px',
                            overflow: 'hidden',
                            width: '120px',
                            height: '84px',
                            flexShrink: 0,
                            cursor: 'pointer',
                            boxShadow: isActive ? '#2DC3E166 0px 0px 10px 1px' : 'none',
                            backgroundColor: '#FFFFFF14',
                            border: isActive ? '1px solid #2DC3E1' : '1px solid #FFFFFF33',
                            transition: 'border-color 0.15s, box-shadow 0.15s',
                          }}
                          onClick={() => { setActiveImg(idx); onActiveIndexChange?.(idx); }}
                        >
                          <div style={{ position: 'relative', width: '100%', height: '100%' }}>
                            <div style={{ width: '100%', height: '100%', backgroundImage: `url(${thumbUrl})`, backgroundSize: 'cover', backgroundPosition: '50%' }} />
                            {showPrimaryBadge && img.is_primary && (
                              <span style={{ position: 'absolute', left: '6px', bottom: '6px', padding: '2px 4px', borderRadius: '2px', backgroundColor: '#4AC981', color: '#0A0A0A', fontFamily: FONT, fontSize: '10px', lineHeight: '12px', fontWeight: 500 }}>定稿</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
            </div>

            <ProjectMediaDetailPanel
              prompt={canShowGenerationInfo ? visiblePrompt : ''}
              turn={snapshot ? { ...snapshot, mediaType: 'image' } : canShowGenerationInfo ? { ...currentImg, model: genModel, ratio: isShotMode ? null : genRatio, resolution: genResolution } : {}}
              extraTags={sourceLabel ? [sourceLabel] : []}
              timestamp={isAiGenerated ? formatEastEightDateTime(snapshot?.completedAt || currentImg?.created_at || generatedAt) : ''}
              references={<ProjectDetailReferences items={refImages} />}
              showTools={isImageMode}
              onSaveToAsset={onSaveToAsset ? () => onSaveToAsset(currentImg) : undefined}
              onDownload={showDownload ? () => onDownload?.(currentImg?.id, currentImg?.fileUrl ?? currentImg?.url ?? videoUrl) : undefined}
              onDelete={showDelete ? () => setShowDeleteConfirm(true) : undefined}
            >
              <div className="flex items-center justify-between border-b border-white/[0.04] pb-[12px]"><span>是否定稿</span>{onPrimaryChange ? <Toggle value={isPrimary} onChange={(next) => onPrimaryChange(currentImg, next)} /> : <span>{isPrimary ? '定稿' : '否'}</span>}</div>
              {isShotMode ? <span>分镜编号：{shotNumber}</span> : <>{name && <span>{name}</span>}{description && <p className="m-0 whitespace-pre-wrap break-words">{description}</p>}</>}
            </ProjectMediaDetailPanel>
          </div>
        </div>
      </div>

      {/* Delete confirm dialog */}
      {showDeleteConfirm && (
        <ConfirmDialog
          title="确认删除图片"
          description="删除后无法恢复，需谨慎操作。"
          confirmText="删除"
          confirmVariant="danger"
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={() => {
            setShowDeleteConfirm(false);
            onDeleteImage?.(currentImg?.id);
          }}
        />
      )}


    </ImageEditContext.Provider>
  );
}
