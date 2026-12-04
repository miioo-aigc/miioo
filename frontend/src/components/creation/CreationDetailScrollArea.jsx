import { useEffect, useRef, useState } from 'react';

/** 详情信息区：仅在对应方向还有隐藏内容时显示 24px 渐隐。 */
export default function CreationDetailScrollArea({ children }) {
  const viewportRef = useRef(null);
  const contentRef = useRef(null);
  const [edges, setEdges] = useState({ top: false, bottom: false });
  useEffect(() => {
    const viewport = viewportRef.current;
    const update = () => {
      const top = viewport.scrollTop > 1;
      const bottom = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop > 1;
      setEdges((previous) => previous.top === top && previous.bottom === bottom ? previous : { top, bottom });
    };
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    observer.observe(contentRef.current);
    viewport.addEventListener('scroll', update, { passive: true });
    update();
    return () => { observer.disconnect(); viewport.removeEventListener('scroll', update); };
  }, []);
  const mask = 'linear-gradient(to bottom, ' + (edges.top ? 'transparent, #000 24px' : '#000, #000 0px') + ', ' + (edges.bottom ? '#000 calc(100% - 24px), transparent' : '#000 100%, #000') + ')';
  return <div ref={viewportRef} style={{ flex: 1, minHeight: 0, overflowY: 'auto', maskImage: mask, WebkitMaskImage: mask }}><div ref={contentRef}>{children}</div></div>;
}
