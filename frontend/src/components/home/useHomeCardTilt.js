/** Third-version home cards: pointer tilt without React frame updates. */
import { useEffect, useRef } from 'react';

export default function useHomeCardTilt(enabled, layoutKey) {
  const ref = useRef(null);
  useEffect(() => {
    if (!enabled || !ref.current) return undefined;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cards = [...ref.current.querySelectorAll('.home-comparison__card:not(:disabled):not(.home-comparison__project-state)')];
    const cleanups = cards.map(card => {
      let frame = 0;
      let x = .5, y = .5;
      const reset = () => {
        cancelAnimationFrame(frame); frame = 0;
        card.removeAttribute('data-tilting');
        ['--card-rotate-x', '--card-rotate-y'].forEach(name => card.style.removeProperty(name));
      };
      const paint = () => {
        frame = 0;
        card.style.setProperty('--card-rotate-x', `${(0.5 - y) * 20}deg`);
        card.style.setProperty('--card-rotate-y', `${(x - 0.5) * 20}deg`);
        card.dataset.tilting = 'true';
      };
      const move = event => {
        if (motion.matches || event.pointerType !== 'mouse') return;
        // Layout dimensions stay stable while the card itself rotates.
        const parent = (card.offsetParent || card.parentElement).getBoundingClientRect();
        x = Math.max(0, Math.min(1, (event.clientX - parent.left - card.offsetLeft) / card.offsetWidth));
        y = Math.max(0, Math.min(1, (event.clientY - parent.top - card.offsetTop) / card.offsetHeight));
        if (!frame) frame = requestAnimationFrame(paint);
      };
      card.addEventListener('pointermove', move);
      card.addEventListener('pointerleave', reset);
      card.addEventListener('pointercancel', reset);
      window.addEventListener('blur', reset);
      motion.addEventListener('change', reset);
      return () => {
        reset();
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
