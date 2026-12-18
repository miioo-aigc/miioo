import { Play } from 'lucide-react';
import { useState } from 'react';
import Checkbox from '../Checkbox';
import { ASSET_CARD_ASPECT_RATIO } from './AssetFolderGridSizing';

/**
 * 资产库媒体卡统一外壳。
 * 2026-12-03：生成历史、我的资产、认证素材库与回收站共用 3:2 卡片尺寸、选中描边、复选框和悬停层级。
 */
export default function AssetMediaCardShell({
  showVideoPlayIcon = false,
  children,
  itemLabel,
  selected = false,
  onToggleSelect,
  selectionPosition,
  onActivate,
  activateLabel,
  activateHasPopup,
  ariaPressed,
  renderOverlay,
  width,
  height,
  aspectRatio = ASSET_CARD_ASPECT_RATIO,
  style,
}) {
  const [hovered, setHovered] = useState(false);
  const interactive = Boolean(onActivate || onToggleSelect);
  const activate = onActivate || onToggleSelect;

  function handleKeyDown(event) {
    if (!interactive || event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    activate?.();
  }

  function keepInnerControlsIndependent(event) {
    if (event.target?.closest?.('button, a, input, textarea, select')) {
      event.stopPropagation();
    }
  }

  const interactionProps = interactive ? {
    role: 'button',
    tabIndex: 0,
    'aria-label': activateLabel || itemLabel,
    'aria-haspopup': activateHasPopup,
    'aria-pressed': ariaPressed,
    onClick: activate,
    onKeyDown: handleKeyDown,
  } : {};

  return (
    <div
      data-asset-card=""
      {...interactionProps}
      style={{
        width: width || '100%',
        height: aspectRatio ? undefined : height,
        aspectRatio,
        borderRadius: '8px',
        overflow: 'visible',
        position: 'relative',
        outline: selected ? '2px solid #2DC3E1' : 'none',
        outlineOffset: '-2px',
        cursor: interactive ? 'pointer' : undefined,
        ...style,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div
        style={{ width: '100%', height: '100%', borderRadius: '8px', overflow: 'hidden' }}
        onClick={keepInnerControlsIndependent}
        onKeyDown={keepInnerControlsIndependent}
      >
        {typeof children === 'function' ? children({ hovered }) : children}
      </div>
      {(hovered || selected) && onToggleSelect && (
        <span
          style={{ position: 'absolute', top: '8px', left: '8px', zIndex: 4, ...selectionPosition }}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <Checkbox
            checked={selected}
            style={{ width: '18px', height: '18px', outlineWidth: '1.5px' }}
            onChange={() => onToggleSelect()}
            aria-label={selected ? `取消选择${itemLabel}` : `选择${itemLabel}`}
          />
        </span>
      )}
        {showVideoPlayIcon && !hovered && <VideoPlayIndicator />}
      {renderOverlay?.({ hovered })}
    </div>
  );
}

export function VideoPlayIndicator() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3] grid place-items-center">
      <span className="grid size-[32px] place-items-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-sm">
        <Play className="ml-px" size={14} fill="currentColor" />
      </span>
    </span>
  );
}
