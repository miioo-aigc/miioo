import { useCallback, useLayoutEffect, useRef } from 'react';

/** 固定右侧面板的进出场动画，退出完成后再卸载。 */
export default function useSidePanelMotion(visible = true) {
  const panelRef = useRef(null);
  const animationRef = useRef(null);
  const closingRef = useRef(false);

  useLayoutEffect(() => {
    closingRef.current = false;
    const panel = panelRef.current;
    if (panel && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      animationRef.current = panel.animate(
        [{ translate: 'calc(100% + 24px) 0' }, { translate: '0 0' }],
        { duration: 300, easing: 'ease-out' },
      );
    }
    return () => animationRef.current?.cancel();
  }, [visible]);

  const closePanel = useCallback((onClosed) => {
    if (closingRef.current) return;
    closingRef.current = true;
    const panel = panelRef.current;
    if (!panel || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClosed();
      return;
    }
    const translate = getComputedStyle(panel).translate;
    animationRef.current?.cancel();
    panel.inert = true;
    const animation = panel.animate(
      [{ translate }, { translate: 'calc(100% + 24px) 0' }],
      { duration: 200, easing: 'ease-in', fill: 'forwards' },
    );
    animationRef.current = animation;
    animation.finished.then(onClosed).catch(() => {});
  }, []);

  return { panelRef, closePanel };
}
