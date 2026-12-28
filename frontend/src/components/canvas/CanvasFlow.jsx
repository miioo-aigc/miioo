import { createContext, useEffect, useState } from 'react';
import { ReactFlow } from '@xyflow/react';
import { createFrameMonitor } from './CanvasPerformance';

export const ReducedCanvasEffects = createContext(false);

// 平移过程只更新视口；结束时再交给页面持久化，避免逐帧重建节点和序列化文档。
export default function CanvasFlow({ viewport, onCommit, onZoom, suspended, ...props }) {
  const [motion, setMotion] = useState(null);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (suspended) return;
    const sample = createFrameMonitor();
    let frame, last = false;
    const tick = time => {
      const next = sample(time);
      if (next !== last) setReduced(last = next);
      frame = requestAnimationFrame(tick);
    };
    const resume = () => {
      cancelAnimationFrame(frame);
      sample(undefined);
      if (!document.hidden) frame = requestAnimationFrame(tick);
    };
    setReduced(false);
    resume();
    document.addEventListener('visibilitychange', resume);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      cancelAnimationFrame(frame);
    };
  }, [suspended]);
  return <ReducedCanvasEffects.Provider value={reduced || suspended}>
    <ReactFlow {...props} viewport={motion?.base === viewport ? motion.view : viewport}
      onMove={(_, view) => {
        setMotion({ base: viewport, view });
        onZoom(view.zoom);
      }}
      onMoveEnd={(_, view) => {
        setMotion(null);
        onCommit(view);
        onZoom(view.zoom);
      }} />
  </ReducedCanvasEffects.Provider>;
}
