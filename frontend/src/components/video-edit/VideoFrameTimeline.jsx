import { useEffect, useRef, useState } from 'react';
import { framePointerPosition } from './FramePointer';

function stopDrag(drag) {
  const current = drag.current;
  if (!current) return;
  drag.current = null;
  cancelAnimationFrame(current.frame);
  delete current.node.dataset.dragging;
  if (current.node.hasPointerCapture(current.id)) current.node.releasePointerCapture(current.id);
}

/** 连续真实帧，滚动只浏览；只挂载可视范围附近的缩略图。 */
export default function VideoFrameTimeline({ times, index, dimensions, thumbnails, requestThumbnails, disabled, onSelect }) {
  const viewport = useRef(null);
  const drag = useRef(null);
  const pointerSelection = useRef(null);
  const [pointer, setPointer] = useState(null);
  const [view, setView] = useState({ left: 0, width: 0 });
  const frameWidth = 58 * (dimensions ? dimensions.width / dimensions.height : 16 / 9);
  const first = Math.max(0, Math.floor(view.left / frameWidth) - 3);
  const last = Math.min(times.length, Math.ceil((view.left + view.width) / frameWidth) + 3);
  useEffect(() => {
    const node = viewport.current;
    const update = () => setView({ left: node.scrollLeft, width: node.clientWidth });
    const wheel = event => {
      if (event.ctrlKey) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientWidth : 1;
      if (node.scrollWidth > node.clientWidth) { event.preventDefault(); node.scrollLeft += delta * scale; }
    };
    const keyboard = event => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      stopDrag(drag);
      pointerSelection.current = null;
      setPointer(null);
    };
    window.addEventListener('keydown', keyboard, true);
    const observer = new ResizeObserver(update);
    observer.observe(node);
    node.addEventListener('scroll', update);
    node.addEventListener('wheel', wheel, { passive: false });
    update();
    return () => { window.removeEventListener('keydown', keyboard, true); observer.disconnect(); node.removeEventListener('scroll', update); node.removeEventListener('wheel', wheel); };
  }, []);
  useEffect(() => {
    const stop = () => stopDrag(drag);
    window.addEventListener('blur', stop);
    return () => { window.removeEventListener('blur', stop); stop(); };
  }, [disabled, times, frameWidth]);
  useEffect(() => {
    const node = viewport.current;
    if (pointerSelection.current === index) return;
    pointerSelection.current = null;
    const left = index * frameWidth;
    if (left < node.scrollLeft) node.scrollLeft = left;
    else if (left + frameWidth > node.scrollLeft + node.clientWidth) node.scrollLeft = left + frameWidth - node.clientWidth;
  }, [index, frameWidth]);
  useEffect(() => {
    if (dimensions && last > first) requestThumbnails(Array.from({ length: last - first }, (_, offset) => first + offset));
  }, [first, last, dimensions, requestThumbnails]);
  const selectAt = clientX => {
    if (disabled || !times.length) return;
    const node = viewport.current;
    const selected = framePointerPosition(clientX, node.getBoundingClientRect(), node.offsetWidth, node.clientLeft, node.scrollLeft, frameWidth, times.length);
    const changed = pointerSelection.current !== selected.index;
    pointerSelection.current = selected.index;
    setPointer({ index: selected.index, offset: selected.position / frameWidth });
    if (changed) onSelect(selected.index);
  };
  const beginDrag = event => {
    if (disabled || event.button !== 0 || drag.current) return;
    event.preventDefault();
    const node = event.currentTarget;
    node.focus({ preventScroll: true });
    node.setPointerCapture(event.pointerId);
    const start = event.clientX;
    const handle = event.target.closest('.frame-playhead');
    const rect = handle?.getBoundingClientRect();
    const offset = rect ? rect.left + rect.width / 2 - start : 0;
    drag.current = { node, id: event.pointerId, start, offset, x: start, frame: null };
    if (!handle) selectAt(start);
  };
  const scrollEdge = now => {
    const active = drag.current;
    if (!active) return;
    const { node, x } = active;
    const rect = node.getBoundingClientRect();
    const edge = Math.min(56, rect.width / 4);
    const speed = Math.min(1, Math.max(0, (x - rect.right + edge) / edge))
      - Math.min(1, Math.max(0, (rect.left + edge - x) / edge));
    active.frame = null;
    if (!speed) return;
    const elapsed = Math.min(40, Math.max(0, now - active.last));
    active.last = now;
    const before = node.scrollLeft;
    active.remainder += speed * elapsed * 1.6;
    const delta = Math.trunc(active.remainder);
    active.remainder -= delta;
    node.scrollLeft += delta;
    if (delta && node.scrollLeft === before) return;
    if (delta) selectAt(x);
    active.frame = requestAnimationFrame(scrollEdge);
  };
  const moveDrag = event => {
    const active = drag.current;
    if (!active || event.pointerId !== active.id || disabled) return;
    if (!active.node.dataset.dragging && Math.abs(event.clientX - active.start) < 3) return;
    active.node.dataset.dragging = 'true';
    const rect = active.node.getBoundingClientRect();
    active.x = Math.max(rect.left + 1, Math.min(rect.right - 2, event.clientX + active.offset));
    selectAt(active.x);
    if (active.frame === null) {
      active.last = performance.now();
      active.remainder = 0;
      active.frame = requestAnimationFrame(scrollEdge);
    }
  };
  const endDrag = event => {
    if (event.pointerId === drag.current?.id) stopDrag(drag);
  };
  return <div ref={viewport} className="frame-filmstrip" role="slider" tabIndex={0} aria-label="选帧时间轴"
    aria-valuemin={1} aria-valuemax={Math.max(1, times.length)} aria-valuenow={index + 1} aria-disabled={disabled}
    aria-valuetext={'第 ' + (index + 1) + ' 帧'}
    onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
    onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
    <div className="frame-filmstrip-content" style={{ width: Math.max(view.width, times.length * frameWidth) }}>
      {Array.from({ length: last - first }, (_, offset) => {
        const frame = first + offset;
        return <div key={frame} className="frame-filmstrip-cell" style={{ left: frame * frameWidth, width: frameWidth }}>
          {thumbnails[frame] ? <img src={thumbnails[frame]} alt="" draggable={false} /> : <span>{frame + 1}</span>}
        </div>;
      })}
      {times.length > 0 && <div className="frame-playhead" style={{ left: (pointer?.index === index ? pointer.offset : index + 0.5) * frameWidth }} />}
    </div>
  </div>;
}
