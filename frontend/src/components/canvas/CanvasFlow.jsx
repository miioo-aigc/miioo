import { useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { prepareCanvasNodes } from './CanvasNodeReuse.js';
import { ReactFlow, useReactFlow } from '@xyflow/react';
import { createCanvasSampling } from './CanvasPerformance';

import { ReducedCanvasEffects, CanvasSampling } from './CanvasEffectsContext';

// 仅应用外部加载的视口。上次松手的提交可能在下一次拖动开始后才渲染。
function ExternalViewport({ viewport, committed }) {
  const { setViewport, viewportInitialized } = useReactFlow();
  const previous = useRef(viewport);
  useLayoutEffect(() => {
    if (!viewportInitialized || previous.current === viewport) return;
    previous.current = viewport;
    if (!committed.has(viewport)) void setViewport(viewport);
  }, [viewport, committed, setViewport, viewportInitialized]);
  return null;
}

// 平移由引擎独占，页面只保存结束位置，不把中间帧回写给引擎。
export default function CanvasFlow({ viewport, onCommit, onZoom, suspended, children, nodes, ...props }) {
  const [cache] = useState(() => ({ current: null }));
  const previous = cache.current;
  const batch = useMemo(() => prepareCanvasNodes(previous, nodes), [previous, nodes]);
  useInsertionEffect(() => {
    batch.commit(cache);
  }, [batch, cache]);
  const [committed] = useState(() => new WeakSet());
  const [reduced, setReduced] = useState(false);
  const [sampling] = useState(() => {
    let last = false;
    return createCanvasSampling(fn => requestAnimationFrame(fn), id => cancelAnimationFrame(id), next => {
      if (last !== next) setReduced(last = next);
    });
  });
  const zoom = useRef(viewport.zoom);
  useLayoutEffect(() => {
    if (!committed.has(viewport)) zoom.current = viewport.zoom;
  }, [viewport, committed]);
  const move = (_, view) => {
    sampling.wake();
    if (zoom.current !== view.zoom) {
      zoom.current = view.zoom;
      onZoom(view.zoom);
    }
  };
  useEffect(() => {
    const resume = () => sampling.pause(suspended || document.hidden);
    resume();
    document.addEventListener('visibilitychange', resume);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      sampling.pause(true);
    };
  }, [suspended, sampling]);
  return <CanvasSampling.Provider value={sampling}><ReducedCanvasEffects.Provider value={reduced || suspended}>
    <ReactFlow {...props} nodes={batch.nodes} defaultViewport={viewport}
      onMove={move}
      onNodeDrag={(...args) => {
        sampling.wake();
        props.onNodeDrag?.(...args);
      }}
      onMoveEnd={(_, view) => {
        move(_, view);
        if (viewport.x === view.x && viewport.y === view.y && viewport.zoom === view.zoom) return;
        committed.add(view);
        onCommit(view);
      }}>
      <ExternalViewport viewport={viewport} committed={committed} />
      {children}
    </ReactFlow>
  </ReducedCanvasEffects.Provider></CanvasSampling.Provider>;
}
