import { getAuthSessionGeneration } from '../../api/request';
/**
 * @file MainRefCol.jsx
 * @structure-index
 *
 * ─── 主体参考列组件 ───────────────────────────────────────────────
 *   MainRefColWrapper       标题、边框和列布局容器
 *   MainRefCol               主体参考图网格、添加菜单、资产选择和删除交互
 *   AddSlotDropdown          本地上传/资产库选择菜单
 *   MediaHoverPreview        独立模块导入，图片/视频失败锁定及刷新
 *   StoryboardAddSlotButton   主体参考列的虚线添加格
 *
 * ─── 依赖边界 ─────────────────────────────────────────────────────
 *   通过 props 接收 shot、onChange、onUploadFile 和 onAssetConfirm；
 *   上传 API、资产字段映射、页面状态、Toast 和持久化副作用由页面负责。
 *   组件不读取 StoryboardPage 的闭包变量，不直接调用业务 API。
 *
 *   2026-10-26  悬停预览失败固定浮层并就地刷新，正常移出及素材移除行为保留
 *
 * ─── 更新记录 ─────────────────────────────────────────────────────
 *   2026-08-04  分镜/时间轴视频悬浮预览统一使用 preview_video_url，封面不再误作为视频源
 *   2026-08-03  主体参考列过滤无有效图片地址的失效引用，避免后端残留对象渲染成问号占位框
 *   2026-07-15  抽离 StoryboardPage 主体参考列，保留临时预览、资产选择、删除和悬浮预览行为
 *   2026-10-26  固定媒体框接入有限恢复；刷新与业务操作隔离。
 * 当前定义定位：IconPlus L36；StoryboardAddSlotButton L44；AddSlotDropdown L79；MainRefCol L154；MainRefColWrapper L320。
 */
import StoryboardMediaPreview from './StoryboardMediaPreview';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import AssetPickerModal from '../AssetPickerModal';
import NarrationAddButton from './NarrationAddButton';
import MediaHoverPreview from './MediaHoverPreview';
import { useHoverPreviewBoundary } from '../../hooks/useHoverPreviewBoundary';

const FONT = '"Alibaba PuHuiTi 2.0", system-ui, sans-serif';

function IconPlus({ color = '#FFFFFF40' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 2V12M2 7H12" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function StoryboardAddSlotButton({ onClick }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onClick?.();
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        width: '44px',
        height: '44px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '4px',
        backgroundColor: pressed ? 'rgba(255,255,255,0.08)' : hovered ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)',
        border: `1px dashed ${hovered ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.12)'}`,
        cursor: 'pointer',
        flexShrink: 0,
        transition: 'background-color 0.12s, border-color 0.12s',
      }}
    >
      <IconPlus color={hovered ? 'rgba(255,255,255,0.70)' : undefined} />
    </div>
  );
}

function AddSlotDropdown({ anchor, onUpload, onAssetPicker, onClose }) {
  const menuRef = useRef(null);
  const [hoveredIndex, setHoveredIndex] = useState(null);

  useEffect(() => {
    function handleOutsideMouseDown(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        onClose();
      }
    }

    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown);
  }, [onClose]);

  if (!anchor) return null;

  const items = [
    { label: '本地上传', action: onUpload },
    { label: '从资产库选择', action: onAssetPicker },
  ];

  return createPortal(
    <div
      ref={menuRef}
      style={{
        position: 'fixed',
        top: anchor.bottom + 4,
        left: anchor.left,
        zIndex: 9999,
        backgroundColor: '#1D1E1E',
        border: '1px solid rgba(255,255,255,0.10)',
        borderRadius: '8px',
        padding: '4px',
        boxShadow: '0px 4px 16px rgba(0,0,0,0.50)',
        minWidth: '120px',
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
      }}
    >
      {items.map((item, index) => (
        <div
          key={item.label}
          role="menuitem"
          onMouseEnter={() => setHoveredIndex(index)}
          onMouseLeave={() => setHoveredIndex(null)}
          onMouseDown={(event) => {
            event.preventDefault();
            item.action?.();
            onClose();
          }}
          style={{
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            paddingInline: '10px',
            borderRadius: '6px',
            cursor: 'pointer',
            backgroundColor: hoveredIndex === index ? 'rgba(255,255,255,0.08)' : 'transparent',
            fontSize: '13px',
            color: hoveredIndex === index ? '#FFFFFF' : 'rgba(255,255,255,0.70)',
            fontFamily: FONT,
            whiteSpace: 'nowrap',
            transition: 'background-color 0.10s, color 0.10s',
          }}
        >
          {item.label}
        </div>
      ))}
    </div>,
    document.body,
  );
}

function ReferenceThumbnail({ image, onResolvePreview }) {
  const latest = useRef(image);
  useEffect(() => { latest.current = image; }, [image]);
  const resolveSource = useCallback(async (url, options) => {
    const ref = latest.current;
    if (!onResolvePreview) return url;
    try {
      return await onResolvePreview(ref, options);
    } catch (error) {
      // 新增资产可能尚未随分镜保存，先沿用本次上传或选图返回的预览地址。
      if (ref.freshPreview && !options?.signal?.aborted && error?.name !== 'AbortError'
        && ![401, 403].includes(error?.status) && ref.url) return ref.url;
      throw error;
    }
  }, [onResolvePreview]);
  return <StoryboardMediaPreview media={image} resolveSrc={image.uploading ? undefined : resolveSource} recoverOnce retryOnError showErrorLabel />;
}

function MainRefCol({ shot, onChange, projectId, onUploadFile, onAssetConfirm, onResolvePreview }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownAnchor, setDropdownAnchor] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const hoverTimerRef = useRef(null);
  const hoverBoundary = useHoverPreviewBoundary(() => setPreviewVisible(false));
  useEffect(() => () => clearTimeout(hoverTimerRef.current), []);
  const addButtonRef = useRef(null);
  const fileInputRef = useRef(null);

  const previewIdentity = useRef(null);
  const previewResolver = useRef(onResolvePreview);
  useEffect(() => { previewResolver.current = onResolvePreview; }, [onResolvePreview]);
  const resolvePreview = useCallback((url, options) => (
    previewResolver.current ? previewResolver.current(previewIdentity.current, options) : url
  ), []);

  function handleImageMouseEnter(event, image) {
    hoverBoundary.enter();
    clearTimeout(hoverTimerRef.current);
    setMousePosition({ x: event.clientX, y: event.clientY });
    hoverTimerRef.current = setTimeout(() => {
      if (image?.url) {
        previewIdentity.current = image;
        setPreviewImage(previous => previous?.url === image.url && previous?.id === image.id && previous?.assetId === image.assetId ? previous : image);
        setPreviewVisible(true);
      }
    }, 500);
  }

  function handleImageMouseMove(event) {
    setMousePosition({ x: event.clientX, y: event.clientY });
  }

  function handleImageMouseLeave() {
    clearTimeout(hoverTimerRef.current);
    hoverBoundary.leave();
  }

  function handleDelete(refToDelete) {
    clearTimeout(hoverTimerRef.current);
    setPreviewImage(null);
    onChange({ ...shot, mainRefs: shot.mainRefs.filter((ref) => ref !== refToDelete) });
  }

  async function handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      alert('抱歉，平台暂不支持上传20M以上的图片资源！');
      event.target.value = '';
      return;
    }

    const localUrl = URL.createObjectURL(file);
    const tempRef = { id: localUrl, url: localUrl, name: file.name, type: file.type, uploading: true };
    const nextRefs = [...shot.mainRefs, tempRef];
    onChange({ ...shot, mainRefs: nextRefs });
    event.target.value = '';

    try {
      await onUploadFile({ file, tempRef, nextRefs });
    } finally {
      URL.revokeObjectURL(localUrl);
    }
  }

  function handleAssetConfirm(assets) {
    onAssetConfirm?.(assets);
    setAssetPickerOpen(false);
  }

  function handleAddButtonClick(event) {
    if (dropdownOpen) {
      setDropdownOpen(false);
      setDropdownAnchor(null);
      return;
    }

    setDropdownAnchor(event?.currentTarget?.getBoundingClientRect() ?? addButtonRef.current?.getBoundingClientRect() ?? null);
    setDropdownOpen(true);
  }

  function handleDropdownClose() {
    setDropdownOpen(false);
    setDropdownAnchor(null);
  }

  // 无 URL 的主体引用已经无法展示，也不能继续占用一个问号卡片。
  // 上传中的临时引用有 blob URL，因此仍会保留并正常显示。
  const visibleRefs = shot.mainRefs.filter((ref) => ref?.url || ref?.uploading);
  const hasContent = visibleRefs.length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', flexShrink: 0 }}>
      <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFileSelect} />
      <AssetPickerModal
        open={assetPickerOpen}
        projectId={projectId}
        onClose={() => setAssetPickerOpen(false)}
        preSelectedIds={visibleRefs.map((ref) => ref.assetId).filter(Boolean)}
        preSelectedUrls={visibleRefs.map((ref) => ref.url).filter(Boolean)}
        preSelectedSubjectIds={visibleRefs.map((ref) => ref.subjectId || ((ref.type === 'char' || ref.type === 'scene' || ref.type === 'prop') ? ref.id : null)).filter(Boolean)}
        onConfirm={handleAssetConfirm}
      />
      {dropdownOpen && (
        <AddSlotDropdown
          anchor={dropdownAnchor}
          onUpload={() => fileInputRef.current?.click()}
          onAssetPicker={() => setAssetPickerOpen(true)}
          onClose={handleDropdownClose}
        />
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flex: '0 1 auto', height: '20px' }}>
        <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>主体参考</span>
        {hasContent && <NarrationAddButton tooltip="新增参考主体" onClick={handleAddButtonClick} />}
      </div>
      <div style={{ width: '100%', maxHeight: '92px', overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexWrap: 'wrap', gap: '4px', scrollbarWidth: 'none' }}>
        {!hasContent && (
          <div ref={addButtonRef} style={{ display: 'inline-flex', flexShrink: 0 }}>
            <StoryboardAddSlotButton onClick={handleAddButtonClick} />
          </div>
        )}
        {visibleRefs.map((image, index) => (
          <div
            key={image.id ?? index}
            onMouseEnter={(event) => { setHoveredIndex(index); handleImageMouseEnter(event, image); }}
            onMouseLeave={() => { setHoveredIndex(null); handleImageMouseLeave(); }}
            onMouseMove={handleImageMouseMove}
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '4px',
              position: 'relative',
              overflow: 'hidden',
              flexShrink: 0,
              border: hoveredIndex === index ? '1px solid #2DC3E1' : '1px solid rgba(255,255,255,0.06)',
              transition: 'border-color 150ms',
            }}
          >
            {image.url ? (
              <ReferenceThumbnail image={image} onResolvePreview={onResolvePreview} />
            ) : (
              <div style={{ width: '100%', height: '100%', backgroundColor: image.bgColor ?? '#252525', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.50)', fontFamily: FONT }}>{(image.name ?? '?')[0]}</span>
              </div>
            )}
            {hoveredIndex === index && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => handleDelete(image)}
                onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') handleDelete(image); }}
                style={{ position: 'absolute', top: '2px', right: '2px', width: '16px', height: '16px', backgroundColor: 'rgba(0,0,0,0.70)', borderRadius: '3px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                  <path d="M2 2L8 8M8 2L2 8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
              </div>
            )}
          </div>
        ))}
      </div>

      {previewImage && createPortal(
        <MediaHoverPreview visible={previewVisible} onPinnedChange={hoverBoundary.pin} onDismiss={hoverBoundary.dismiss} url={previewImage.url} resolveSrc={resolvePreview} isVideo={false} mouseX={mousePosition.x} mouseY={mousePosition.y} />,
        document.body,
      )}
    </div>
  );
}

export default function MainRefColWrapper({ shot, onChange, projectId, onUploadFile, onAssetConfirm, onResolvePreview }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '165px', minWidth: '165px', boxSizing: 'border-box', padding: '12px', borderRight: '1px solid rgba(255,255,255,0.08)', alignItems: 'stretch', flexShrink: 0 }}>
      <MainRefCol
        key={`${getAuthSessionGeneration()}:${projectId}:${shot?.id}`}
        shot={shot}
        onChange={onChange}
        projectId={projectId}
        onUploadFile={onUploadFile}
        onAssetConfirm={onAssetConfirm}
        onResolvePreview={onResolvePreview}
      />
    </div>
  );
}
