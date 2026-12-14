/**
 * @file Tooltip.jsx
 * @structure-index
 *
 * ─── 组件职责 ───────────────────────────────────────────────────────
 *   Tooltip 显示跟随触发元素的纯文字悬停提示
 *
 * ─── 依赖边界 ───────────────────────────────────────────────────────
 *   仅负责通用视觉、悬停状态和 Portal 定位；不引用页面、业务 API 或 Store
 *
 * ─── 更新记录 ───────────────────────────────────────────────────────
 *   2026-07-31  按设计系统 Tooltip 规范新增通用提示组件
 *   2026-08-19  支持通过换行符展示多行纯文字提示
 *   2026-08-21  支持提示面板按触发元素中心点定位到下方
 *   2026-08-21  支持按使用场景配置提示文字字号和行高
 *   2026-08-21  支持按使用场景配置提示面板描边颜色
 *   2026-08-21  支持在指定最大宽度内自然换行
 *   2026-09-16  支持 followCursor 模式，提示跟随鼠标移动
 *   2026-11-12  全站统一文字提示样式，默认延迟 300ms
 *   2026-09-29  支持可选显示延迟，移开及卸载时清理定时器
 *   2026-11-25  支持为触发容器追加类名，便于在弹性布局中保持占位
 *   2026-12-08  支持上报展示状态及关闭按下即隐藏，供宿主延迟启用高风险操作
 *   2026-12-09  支持可选的 Toast 浮窗外观
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

export default function Tooltip({ label, children, offset, color, borderColor, multiline = false, placement = 'top', fontSize = 12, lineHeight = 16, maxWidth, followCursor = false, delay, className = '', surface = 'tooltip', onVisibleChange, hideOnPointerDown = true }) {
  offset ??= 8;
  delay ??= 300;
  color ??= 'rgba(255,255,255,0.90)';
  const isToastSurface = surface === 'toast';
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState(null);
  const timerRef = useRef(null);
  const animateTooltip = useCallback((element) => {
    if (element) element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 120, easing: 'ease-out' });
  }, []);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);
  useEffect(() => {
    onVisibleChange?.(visible);
  }, [onVisibleChange, visible]);

  function handleMouseEnter(event) {
    window.clearTimeout(timerRef.current);
    if (delay > 0) timerRef.current = window.setTimeout(() => setVisible(true), delay);
    else setVisible(true);
    if (followCursor) {
      setPosition({ left: event.clientX, top: event.clientY });
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    setPosition({ left: rect.left + rect.width / 2, top: placement === 'bottom' ? rect.bottom : rect.top });
  }

  function handleMouseMove(event) {
    if (!followCursor) return;
    setPosition({ left: event.clientX, top: event.clientY });
  }

  function handleMouseLeave() {
    window.clearTimeout(timerRef.current);
    setVisible(false);
    setPosition(null);
  }

  return (
    <span
      className={className}
      style={{ display: 'inline-flex', position: 'relative' }}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onPointerDownCapture={hideOnPointerDown ? handleMouseLeave : undefined}
      onClickCapture={handleMouseLeave}
    >
      {children}
      {visible && position && createPortal(
        <span
          role="tooltip"
          ref={animateTooltip}
          style={{
            position: 'fixed',
            left: position.left,
            top: position.top,
            transform: followCursor
              ? (position.left > window.innerWidth - 220
                  ? 'translate(calc(-100% - 12px), 18px)'
                  : 'translate(12px, 18px)')
              : placement === 'bottom'
                ? `translate(-50%, ${offset}px)`
                : `translate(-50%, calc(-100% - ${offset}px))`,
            zIndex: 10000,
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: isToastSurface ? '8px 16px' : '6px 10px',
            borderRadius: isToastSurface ? 'var(--radius-medium)' : '6px',
            backgroundColor: isToastSurface ? 'var(--color-toast-bg)' : 'var(--color-tooltip-bg)',
            border: isToastSurface
              ? 'none'
              : borderColor ? `1px solid ${borderColor}` : '1px solid rgba(255,255,255,0.10)',
            backdropFilter: isToastSurface ? 'blur(20px)' : 'blur(10px)',
            WebkitBackdropFilter: isToastSurface ? 'blur(20px)' : 'blur(10px)',
            maxWidth: maxWidth ? `${maxWidth}px` : undefined,
            whiteSpace: multiline ? 'pre-line' : maxWidth ? 'normal' : 'nowrap',
            color,
            fontWeight: 400,
            fontFamily: FONT,
            fontSize: `${fontSize}px`,
            lineHeight: `${lineHeight}px`,
          }}
        >
          {label}
        </span>,
        document.body,
      )}
    </span>
  );
}
