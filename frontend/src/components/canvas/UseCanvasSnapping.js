import { useCallback, useEffect, useRef, useState } from 'react';
import { snapCanvasNodes } from './CanvasSnapping';
import { createSnapSession, measureCanvasSnapFrames } from './CanvasSnapMeasurements';

export function useCanvasSnapping(canvasId, containerRef) {
  const previous = useRef({});
  const session = useRef(null);
  const [display, setDisplay] = useState({ canvasId: null, guides: [] });
  const [enabled, setEnabled] = useState(false);
  const clear = useCallback(() => {
    session.current?.dispose();
    session.current = null;
    previous.current = {};
    setDisplay(old => old.guides.length ? { canvasId: null, guides: [] } : old);
  }, []);
  useEffect(() => {
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('blur', clear);
      session.current?.dispose();
      session.current = null;
    };
  }, [clear, canvasId]);
  const apply = useCallback((nodes, ids, zoom) => {
    if (!enabled) return nodes;
    const container = containerRef.current;
    if (session.current?.container !== container || session.current?.zoom !== zoom) {
      session.current?.dispose();
      session.current = container && typeof ResizeObserver !== 'undefined' && typeof MutationObserver !== 'undefined'
        ? createSnapSession(container, zoom) : null;
    }
    const frames = session.current?.read() ?? measureCanvasSnapFrames(container);
    const result = snapCanvasNodes(nodes, ids, zoom, previous.current.canvasId === canvasId ? previous.current : {}, frames);
    previous.current = { locks: result.locks, box: result.box, canvasId };
    setDisplay(old => !old.guides.length && !result.guides.length ? old : { canvasId, guides: result.guides });
    return result.nodes;
  }, [canvasId, enabled, containerRef]);
  const toggle = useCallback((value) => { clear(); setEnabled(value); }, [clear]);
  return { enabled, toggle, guides: enabled && display.canvasId === canvasId ? display.guides : [], apply, clear };
}
