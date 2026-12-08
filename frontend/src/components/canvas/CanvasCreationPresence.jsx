import { useEffect, useRef, useState } from 'react';

// 展开完成后释放动画合成层，避免祖先透明度动画限制输入框的背景模糊采样。
export default function CanvasCreationPresence({ open, children, className = 'canvas-creation-presence' }) {
  const [present, setPresent] = useState(open);
  const elementRef = useRef(null);
  if (open && !present) setPresent(true);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    let cancelled = false;
    let finished = false;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const current = getComputedStyle(element);
    const surface = element.querySelector('.composer-surface');
    const start = { transform: current.transform, ...(surface ? {} : { opacity: current.opacity }) };
    const frames = open
      ? [start, { transform: 'scale(1.05)', ...(surface ? {} : { opacity: 1 }), offset: 0.72 }, { transform: 'scale(1)', ...(surface ? {} : { opacity: 1 }) }]
      : [start, { transform: 'scale(1.015)', ...(surface ? {} : { opacity: 1 }), offset: 0.18 }, { transform: 'scale(0.3)', ...(surface ? {} : { opacity: 0 }) }];
    const timing = { duration: reduced ? 0 : open ? 300 : 200, easing: 'ease-out', fill: 'forwards' };
    const effects = [];
    if (surface) {
      const targetFilter = open ? 'blur(20px) saturate(135%)' : 'blur(0px) saturate(100%)';
      const currentFilter = getComputedStyle(surface).backdropFilter;
      const blurAnimation = surface.animate([
        { backdropFilter: currentFilter, webkitBackdropFilter: currentFilter },
        { backdropFilter: targetFilter, webkitBackdropFilter: targetFilter },
      ], timing);
      effects.push({ animation: blurAnimation, element: surface, final: { backdropFilter: targetFilter, webkitBackdropFilter: targetFilter } });
      {
        const targetOpacity = open ? '1' : '0';
        effects.push({ animation: surface.animate([{ opacity: getComputedStyle(surface).opacity }, { opacity: targetOpacity }], timing),
          element: surface, final: { opacity: targetOpacity } });
      }
    }
    const animation = element.animate(frames, {
      duration: reduced ? 0 : open ? 300 : 200,
      easing: 'ease-out',
      fill: 'forwards',
    });
    animation.finished.then(() => {
      if (cancelled) return;
      finished = true;
      for (const effect of effects) {
        Object.assign(effect.element.style, effect.final);
        effect.animation.cancel();
      }
      if (open) {
        // 静态状态覆盖初始隐藏样式；不保留 forwards 动画或 scale(1) 变换。
        element.style.opacity = '1';
        element.style.transform = 'none';
        animation.cancel();
      } else {
        setPresent(false);
      }
    }).catch(() => {});
    return () => {
      cancelled = true;
      // 保留当前帧，让快速反向切换从当前位置继续。
      if (!finished && element.isConnected && animation.playState !== 'idle') animation.commitStyles();
      animation.cancel();
      for (const effect of effects) {
        if (!finished && effect.element.isConnected && effect.animation.playState !== 'idle') effect.animation.commitStyles();
        effect.animation.cancel();
      }
    };
  }, [open, present]);

  if (!present) return null;
  return <div className={className} ref={elementRef} inert={!open} aria-hidden={!open}>
    {children}
  </div>;
}
