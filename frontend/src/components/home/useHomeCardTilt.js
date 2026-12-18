/** Third-version home cards: pointer tilt without React frame updates. */
import { useEffect, useRef } from 'react';

export default function useHomeCardTilt(enabled, layoutKey) {
  const ref = useRef(null);
  useEffect(() => {
    if (!enabled || !ref.current) return undefined;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cards = [...ref.current.querySelectorAll('.home-comparison__card:not(:disabled):not(.home-comparison__project-state)')];
    const cleanups = cards.map(card => {
      const reflection = card.querySelector('[data-home-reflection]');
      let frame = 0, bounds, clientX, clientY, dirty = false;
      let lastMove = 0, previous = 0, samples = 0, slow = 0, elapsed = 0;
      let lastLight = 0;
      const invalidate = () => { bounds = null; };
      const clearSamples = () => { previous = samples = slow = elapsed = 0; };
      const reset = () => {
        cancelAnimationFrame(frame);
        frame = lastLight = 0;
        dirty = false;
        invalidate();
        clearSamples();
        card.removeAttribute('data-tilting');
        card.removeAttribute('data-light-mode');
        for (const key of ['rotate-x', 'rotate-y', 'light-x', 'light-y']) {
          card.style.removeProperty(`--card-${key}`);
        }
      };
      // 仅在连续交互中统计渲染帧。每档至少观察约一秒，离开后重新从完整效果开始。
      const sample = now => {
        const dt = now - previous;
        if (dt > 200) clearSamples();
        if (previous) {
          elapsed += dt;
          samples++;
          if (dt > 36) slow++;
          if (elapsed >= 950 && samples >= 8) {
            if (slow / samples >= .65) {
              card.dataset.lightMode = card.dataset.lightMode ? 'static' : 'limited';
            }
            clearSamples();
          }
        }
        previous = now;
      };
      const paint = now => {
        frame = 0;
        if (document.hidden) return reset();
        if (reflection && card.dataset.lightMode !== 'static') {
          if (now - lastMove < 120) {
            sample(now);
            frame = requestAnimationFrame(paint);
          } else clearSamples();
        }
        if (!dirty) return;
        dirty = false;
        if (!bounds) {
          const parent = (card.offsetParent || card.parentElement).getBoundingClientRect();
          bounds = { left: parent.left + card.offsetLeft, top: parent.top + card.offsetTop,
            width: card.offsetWidth, height: card.offsetHeight };
        }
        const x = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
        const y = Math.max(0, Math.min(1, (clientY - bounds.top) / bounds.height));
        const rx = `${(.5 - y) * 20}deg`, ry = `${(x - .5) * 20}deg`;
        card.style.setProperty('--card-rotate-x', rx);
        card.style.setProperty('--card-rotate-y', ry);
        if (reflection && (!card.dataset.lightMode || (card.dataset.lightMode === 'limited' && now - lastLight >= 100))) {
          card.style.setProperty('--card-light-x', rx);
          card.style.setProperty('--card-light-y', ry);
          lastLight = now;
        }
        if (!card.dataset.tilting) card.dataset.tilting = 'true';
      };
      const move = event => {
        if (motion.matches || event.pointerType !== 'mouse') return;
        clientX = event.clientX;
        clientY = event.clientY;
        dirty = true;
        lastMove = performance.now();
        if (!frame) frame = requestAnimationFrame(paint);
      };
      window.addEventListener('resize', invalidate);
      window.addEventListener('scroll', invalidate, true);
      document.addEventListener('visibilitychange', reset);
      card.addEventListener('pointermove', move);
      card.addEventListener('pointerleave', reset);
      card.addEventListener('pointercancel', reset);
      window.addEventListener('blur', reset);
      motion.addEventListener('change', reset);
      return () => {
        reset();
        window.removeEventListener('resize', invalidate);
        window.removeEventListener('scroll', invalidate, true);
        document.removeEventListener('visibilitychange', reset);
        card.removeEventListener('pointermove', move);
        card.removeEventListener('pointerleave', reset);
        card.removeEventListener('pointercancel', reset);
        window.removeEventListener('blur', reset);
        motion.removeEventListener('change', reset);
      };
    });
    return () => cleanups.forEach(cleanup => cleanup());
  }, [enabled, layoutKey]);
  return ref;
}
