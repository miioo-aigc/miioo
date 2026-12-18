import { useDramaSnapshotReferences } from '../../hooks/useDramaSnapshotReferences';
import Toggle from '../Toggle';
import ProjectMediaDetailPanel from '../creation/ProjectMediaDetailPanel';
import ProjectDetailReferences from '../creation/ProjectDetailReferences';
/**
 * @structure-index
 * 依赖与常量 → 弹窗状态/编辑回调 → 预览与候选切换 → 共用详情面板 → 删除确认。
 * 2026-12-04：右栏固定360px，复用14px文字、参数标签、渐隐滚动和编辑图标；取消整体缩放。
 */

import AsyncImagePreview from '../AsyncImagePreview';
import { useState } from 'react';
import { useModalSize } from '../../utils/useModalSize';
import placeholderFlowers from '../../assets/placeholder-flowers.webp';
import ConfirmDialog from '../ConfirmDialog';
import LocalImageEditor from '../image-edit/LocalImageEditor';
import { ImageEditContext } from '../image-edit/ImageEditContext';
import { formatEastEightDateTime } from '../../utils/formatTime';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

// 主体资产详情弹窗 — 图片列表（角色/场景/道具的多张图聚合）
export default function SubjectAssetDetailModal({ projectId, onClose, onDownload, onDeleteImage, onShowToast, name, description, images, onCreateImage, onPrimaryChange, onSaveToAsset }) {
  const { width: modalW, height: modalH, scale: modalScale } = useModalSize(1200, 800, false);
  const imgs = images ?? [];
  const defaultIdx = imgs.findIndex((img) => img.is_primary);
  const [activeImg, setActiveImg] = useState(defaultIdx >= 0 ? defaultIdx : 0);
  const [hovClose, setHovClose] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editMode, setEditMode] = useState(null);


  const currentImg = imgs[activeImg];
  const isPrimary = currentImg?.is_primary ?? false;
  const snapshot = currentImg?.generation;
  const references = useDramaSnapshotReferences(projectId, snapshot?.references);
  const refImages = snapshot ? references : currentImg?.refImages ?? [];
  const timestamp = snapshot?.completedAt || currentImg?.created_at;
  if (editMode) return <LocalImageEditor mode={editMode} card={{ ...currentImg, imageUrl: currentImg?.fileUrl ?? currentImg?.url }} onSave={onCreateImage} onClose={() => setEditMode(null)} onComplete={() => { setEditMode(null); onClose?.(); }} />;

  return (
    <ImageEditContext.Provider value={setEditMode}>
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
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
          boxSizing: 'border-box',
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
        <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          {/* Left: preview + thumbnails */}
          <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, flexShrink: 1, flexBasis: '0%', minWidth: 0, minHeight: 0, boxSizing: 'border-box', backgroundColor: '#0D0D0D' }}>
            {/* Main image */}
            <div style={{ flexGrow: 1, flexShrink: 1, flexBasis: '0%', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0, position: 'relative', backgroundColor: '#0A0A0A' }}>
              <AsyncImagePreview visual plain
                src={currentImg?.fileUrl ?? currentImg?.url ?? placeholderFlowers}
                style={{ position: 'absolute', inset: 0, padding: '16px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                imageStyle={{ width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
              />
            </div>

            {/* Thumbnails strip */}
            <div style={{
              flexShrink: 0,
              boxSizing: 'border-box',
              paddingTop: '14px', paddingBottom: '16px', paddingLeft: '16px', paddingRight: '16px',
              backgroundColor: '#111111',
            }}>
              <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', alignItems: 'center' }}>
                {imgs.map((img, idx) => {
                  const isActive = activeImg === idx;
                  return (
                    <div
                      key={img.id}
                      style={{
                        position: 'relative',
                        borderRadius: '6px', overflow: 'hidden',
                        width: '120px', height: '84px', flexShrink: 0,
                        boxShadow: isActive ? '#2DC3E166 0px 0px 10px 1px' : 'none',
                        backgroundColor: '#FFFFFF14',
                        border: isActive ? '1px solid #2DC3E1' : '1px solid #FFFFFF33',
                        cursor: 'pointer',
                        transition: 'border-color 0.15s, box-shadow 0.15s',
                      }}
                      onClick={() => setActiveImg(idx)}
                    >
                      <AsyncImagePreview visual plain src={img.url ?? placeholderFlowers} fallbackSrc={img.fileUrl} imageStyle={{ objectFit: 'cover' }} />
                      {/* Primary badge */}
                      {img.is_primary && (
                        <div style={{
                          position: 'absolute', top: '4px', left: '4px',
                          paddingLeft: '4px', paddingRight: '4px', paddingTop: '2px', paddingBottom: '2px',
                          borderRadius: '2px', backgroundColor: '#4AC981',
                          boxShadow: '#FFFFFF14 0px 0px 0px 1px inset',
                          height: '18px',
                          display: 'flex',
                          alignItems: 'center',
                        }}>
                          <span style={{ fontFamily: FONT, fontSize: '10px', lineHeight: '14px', color: '#0A0A0A', fontWeight: 500 }}>定稿</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <ProjectMediaDetailPanel
            showTools={false}
            prompt={currentImg?.input_prompt || currentImg?.prompt}
            turn={snapshot ? { ...snapshot, mediaType: 'image' } : currentImg || {}}
            timestamp={timestamp ? formatEastEightDateTime(timestamp) : ''}
            references={<ProjectDetailReferences items={refImages} />}
            onSaveToAsset={onSaveToAsset ? () => onSaveToAsset(currentImg) : undefined}
            onDownload={() => onDownload?.(currentImg?.id, currentImg?.fileUrl ?? currentImg?.url)}
            onDelete={() => setShowDeleteConfirm(true)}
          >
            <div className="flex items-center justify-between border-b border-white/[0.04] pb-[12px]"><span>是否定稿</span><Toggle value={isPrimary} onChange={(next) => onPrimaryChange?.(currentImg, next)} /></div>
            {name && <span>{name}</span>}
            {description && <p className="m-0 whitespace-pre-wrap break-words">{description}</p>}
          </ProjectMediaDetailPanel>
        </div>
      </div>

      {/* Delete confirmation */}
      {showDeleteConfirm && (
        <ConfirmDialog
          title="确定要删除吗？"
          description={`删除此图片后，将无法恢复。`}
          confirmText="删除"
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={() => {
            setShowDeleteConfirm(false);
            onShowToast?.('删除成功', 'success');
            const deletedId = currentImg.id;
            if (imgs.length === 1) {
              // 最后一张：先关弹窗，再通知父组件删除
              onDeleteImage?.(deletedId);
            } else {
              // 切换到上一张（若是第一张则切到下一张）
              const nextIdx = activeImg > 0 ? activeImg - 1 : 0;
              setActiveImg(nextIdx);
              onDeleteImage?.(deletedId);
            }
          }}
          zIndex={300}
        />
      )}

    </div>
    </ImageEditContext.Provider>
  );
}
