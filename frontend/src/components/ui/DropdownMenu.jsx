/**
 * @file DropdownMenu.jsx
 * @structure-index
 *
 * ─── 组件职责 ───────────────────────────────────────────────────────
 *   DropdownMenu       通用操作菜单面板与菜单项交互
 *   DropdownMenuItem   纯文本、图标、右侧图标和二级菜单项
 *
 * ─── 更新记录 ───────────────────────────────────────────────────────
 *   2026-07-22  按标准菜单元素新增通用下拉菜单组件
 *   2026-10-09  二级菜单支持可视项上限、滚动与视口边缘避让
 *   2026-10-22  新增分割线和仅悬停危险态
 *   2026-10-28  二级菜单支持最小宽度和内容自适应，按实际宽度避让
 *   2026-12-07  外部关闭改用捕获阶段 pointerdown，兼容阻止兼容鼠标事件的素材卡片
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

function ChevronRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6 3.333L10.667 8L6 12.667" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DropdownMenuItem({ item, onClose, openSubmenuKey, onOpenSubmenu, surfaceId }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [childSubmenuKey, setChildSubmenuKey] = useState(null);
  const [submenuPosition, setSubmenuPosition] = useState({ left: 0, top: 0 });
  const itemRef = useRef(null);
  const submenuRef = useRef(null);
  const disabled = item.disabled === true;
  const submenuItems = Array.isArray(item.items) ? item.items : null;
  const hasSubmenu = submenuItems?.length > 0;
  const itemKey = item.key || item.label;
  const submenuOpen = openSubmenuKey === itemKey;
  const active = hovered || pressed;
  const submenuWidth = item.submenuWidth || 178;
  const submenuHeight = Math.min(submenuItems?.length || 0, item.submenuMaxVisible || Infinity) * 34 + 10;

  useLayoutEffect(() => {
    if (!submenuOpen || !submenuRef.current || !itemRef.current) return;
    const anchor = itemRef.current.getBoundingClientRect();
    const panel = submenuRef.current;
    const { width, height } = panel.getBoundingClientRect();
    const left = anchor.right + 5 + width <= window.innerWidth - 8 ? anchor.right + 5 : anchor.left - width - 5;
    panel.style.left = Math.max(8, Math.min(left, window.innerWidth - width - 8)) + 'px';
    panel.style.top = Math.max(8, Math.min(anchor.top - 5, window.innerHeight - height - 8)) + 'px';
  });

  function openSubmenu() {
    if (disabled || !hasSubmenu) { onOpenSubmenu?.(null); return; }
    const rect = itemRef.current.getBoundingClientRect();
    setSubmenuPosition({
      left: Math.max(8, rect.right + 5 + submenuWidth <= window.innerWidth - 8 ? rect.right + 5 : rect.left - submenuWidth - 5),
      top: Math.max(8, Math.min(rect.top - 5, window.innerHeight - Math.min(submenuHeight, window.innerHeight - 16) - 8)),
    });
    onOpenSubmenu?.(itemKey);
  }

  function handleClick(event) {
    event.stopPropagation();
    if (disabled) return;
    if (hasSubmenu) {
      if (submenuOpen) onOpenSubmenu?.(null);
      else openSubmenu();
      return;
    }
    onClose?.();
    item.onClick?.(item);
  }

  if (item.type === 'separator') return <div role="separator" style={{ height: '1px', flexShrink: 0, margin: '4px 8px', backgroundColor: 'var(--color-stroke-normal)' }} />;

  return (
    <div
      ref={itemRef}
      style={{ position: 'relative' }}
      onMouseEnter={openSubmenu}
    >
      <button
        type="button"
        role="menuitem"
        disabled={disabled}
        aria-haspopup={hasSubmenu ? 'menu' : undefined}
        aria-expanded={hasSubmenu ? submenuOpen : undefined}
        className="flex w-full items-center rounded-[6px] border-0 bg-transparent text-left"
        style={{
          padding: '8px 12px',
          gap: 'var(--dropdown-menu-item-gap, 4px)',
          justifyContent: item.endIcon || hasSubmenu ? 'space-between' : 'flex-start',
          backgroundColor: active ? '#FFFFFF14' : 'transparent',
          color: disabled ? '#FFFFFF33' : (item.danger || (item.dangerOnHover && active)) ? '#F75F5F' : (item.color || '#FFFFFFCC'),
          cursor: disabled ? 'not-allowed' : 'pointer',
          fontFamily: FONT,
          fontSize: '14px',
          lineHeight: '18px',
          outline: 'none',
          transition: 'background-color 120ms, color 120ms',
        }}
        onMouseEnter={() => !disabled && setHovered(true)}
        onFocus={openSubmenu}
        onMouseLeave={() => {
          setHovered(false);
          setPressed(false);
        }}
        onMouseDown={() => !disabled && setPressed(true)}
        onMouseUp={() => setPressed(false)}
        onClick={handleClick}
      >
        {item.icon && <span style={{ display: 'inline-flex', width: '16px', height: '16px', flexShrink: 0 }}>{item.icon}</span>}
        <span style={{ flex: 1, minWidth: 0 }}>{item.label}</span>
        {(item.endIcon || hasSubmenu) && (
          <span style={{ display: 'inline-flex', width: '16px', height: '16px', flexShrink: 0 }}>
            {item.endIcon || <ChevronRightIcon />}
          </span>
        )}
      </button>
      {hasSubmenu && submenuOpen && createPortal(
        <div
          ref={submenuRef}
          role="menu"
          data-dropdown-menu-surface={surfaceId}
          onMouseDown={(event) => event.stopPropagation()}
          onMouseEnter={(event) => event.stopPropagation()}
          onFocus={(event) => event.stopPropagation()}
          style={{
            position: 'fixed',
            ...submenuPosition,
            zIndex: 110,
            width: item.submenuMinWidth != null ? 'max-content' : submenuWidth,
            minWidth: item.submenuMinWidth,
            whiteSpace: item.submenuMinWidth != null ? 'nowrap' : undefined,
            maxWidth: 'calc(100vw - 16px)',
            maxHeight: Math.min(submenuHeight, window.innerHeight - 16),
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            boxSizing: 'border-box',
            backgroundColor: '#161616',
            border: '1px solid rgba(255,255,255,0.05)',
            borderRadius: '8px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
            padding: '4px',
          }}
        >
          {submenuItems.map((submenuItem, index) => (
            <DropdownMenuItem
              key={submenuItem.key || submenuItem.label || index}
              item={submenuItem}
              onClose={onClose}
              openSubmenuKey={childSubmenuKey}
              onOpenSubmenu={setChildSubmenuKey}
              surfaceId={surfaceId}
            />
          ))}
        </div>, document.body
      )}
    </div>
  );
}

export default function DropdownMenu({ items = [], onClose, triggerSelector, width = '178px', style, className = '' }) {
  const menuRef = useRef(null);
  const surfaceId = useId();
  const [openSubmenuKey, setOpenSubmenuKey] = useState(null);

  useEffect(() => {
    function handleOutsidePointerDown(event) {
      // 触发按钮由自身的点击事件切换菜单，避免按下时先关闭、点击时又打开。
      if (triggerSelector && event.target?.closest?.(triggerSelector)) return;
      const surface = event.target?.closest?.('[data-dropdown-menu-surface]');
      if (menuRef.current?.contains(event.target) || surface?.dataset.dropdownMenuSurface === surfaceId) return;
      onClose?.();
    }

    function handleEscape(event) {
      if (event.key === 'Escape') onClose?.();
    }

    document.addEventListener('pointerdown', handleOutsidePointerDown, true);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [onClose, surfaceId, triggerSelector]);

  return (
    <div
      ref={menuRef}
      role="menu"
      data-dropdown-menu-surface={surfaceId}
      className={`flex flex-col items-stretch rounded-[8px] ${className}`}
      style={{
        position: 'absolute',
        bottom: '100%',
        right: 0,
        marginBottom: '4px',
        zIndex: 50,
        width,
        boxSizing: 'border-box',
        backgroundColor: '#161616',
        border: '1px solid rgba(255,255,255,0.05)',
        boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
        padding: '4px',
        ...style,
      }}
    >
      {items.map((item, index) => (
        <DropdownMenuItem
          key={item.key || item.label || index}
          item={item}
          onClose={onClose}
          openSubmenuKey={openSubmenuKey}
          onOpenSubmenu={setOpenSubmenuKey}
          surfaceId={surfaceId}
        />
      ))}
    </div>
  );
}
