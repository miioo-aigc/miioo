/* eslint-disable react-refresh/only-export-components -- 同一资产浮动工具栏及其卡片锚点适配。 */
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GripVertical } from 'lucide-react';
import CanvasToolbarSurface from '../canvas/CanvasToolbarSurface';
import CanvasToolbarButton from '../canvas/CanvasToolbarButton';
import './AssetFloatingToolbar.css';

/** 仅记录新增勾选的卡片；业务选择和批量动作仍由各面板持有。 */
export function useAssetSelectionAnchor() {
  const [anchor, setAnchor] = useState(null);
  function captureSelection(event) {
    const checkbox = event.target.closest?.('[role="checkbox"]');
    if (!checkbox || checkbox.getAttribute('aria-checked') !== 'false' || checkbox.getAttribute('aria-disabled') === 'true') return;
    const element = event.target.closest('[data-asset-card]');
    if (element) setAnchor({ element });
  }
  return {
    anchor,
    onClickCapture: captureSelection,
    onKeyDownCapture: (event) => {
      if (event.key === ' ' || event.key === 'Enter') captureSelection(event);
    },
  };
}

function clampPosition(position, width, height) {
  return {
    x: Math.max(8, Math.min(position.x, window.innerWidth - width - 8)),
    y: Math.max(8, Math.min(position.y, window.innerHeight - height - 8)),
  };
}

/** 定位、视口约束和拖动；取消全部选择时由调用方卸载以重置拖动锁定。 */
export default function AssetFloatingToolbar({ anchor, label, children }) {
  const root = useRef(null);
  const manual = useRef(false);
  const drag = useRef(null);
  const [position, setPosition] = useState(null);

  useLayoutEffect(() => {
    function place() {
      const bounds = root.current?.getBoundingClientRect();
      if (!bounds) return;
      if (manual.current) {
        setPosition((current) => current && clampPosition(current, bounds.width, bounds.height));
        return;
      }
      const card = anchor?.element?.isConnected ? anchor.element.getBoundingClientRect() : null;
      const next = card
        ? { x: card.left + (card.width - bounds.width) / 2, y: card.top - bounds.height - 12 }
        : { x: (window.innerWidth - bounds.width) / 2, y: 100 };
      setPosition(clampPosition(next, bounds.width, bounds.height));
    }
    place();
    const observer = new ResizeObserver(place);
    if (root.current) observer.observe(root.current);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor]);

  function startDrag(event) {
    if (event.button !== 0) return;
    const bounds = root.current.getBoundingClientRect();
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: bounds.left, top: bounds.top };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveDrag(event) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!manual.current && Math.hypot(dx, dy) < 3) return;
    manual.current = true;
    const bounds = root.current.getBoundingClientRect();
    setPosition(clampPosition({ x: start.left + dx, y: start.top + dy }, bounds.width, bounds.height));
  }

  return createPortal(
    <div ref={root} className="asset-floating-toolbar" style={{ left: position?.x ?? 0, top: position?.y ?? 0, visibility: position ? 'visible' : 'hidden' }}>
      <CanvasToolbarSurface label={label} className="canvas-node__toolbar--content">
        <CanvasToolbarButton label="拖动工具栏" style={{ touchAction: 'none', cursor: 'grab' }} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
          <GripVertical size={18} />
        </CanvasToolbarButton>
        {children}
      </CanvasToolbarSurface>
    </div>, document.body,
  );
}
