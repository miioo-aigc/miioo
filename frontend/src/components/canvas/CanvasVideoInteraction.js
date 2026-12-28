// 同一批节点由所有播放器共享，拖动画布时避免每个播放器重复扫描。
const multipleByNodes = new WeakMap();
export function hasMultipleCanvasNodesSelected({ nodes }) {
  if (multipleByNodes.has(nodes)) return multipleByNodes.get(nodes);
  let count = 0;
  const multiple = nodes.some(node => node.selected && ++count > 1);
  multipleByNodes.set(nodes, multiple);
  return multiple;
}

// 未选中时直接播放也要覆盖续期等待期；第一次外部操作后结束临时监听。
export function watchCanvasPlayback(active, containerRef, pause) {
  const capture = { capture: true };
  function dispose() {
    document.removeEventListener('pointerdown', stop, capture);
    document.removeEventListener('canvas-media-preview-open', stop);
    window.removeEventListener('blur', stop);
  }
  function stop(event) {
    if (!shouldPauseCanvasVideo(active, containerRef.current, event.target)) return;
    if (!active) dispose();
    pause();
  }
  document.addEventListener('pointerdown', stop, capture);
  document.addEventListener('canvas-media-preview-open', stop);
  window.addEventListener('blur', stop);
  return dispose;
}

/** 点击卡片自身属于激活操作，不应中断激活态自动播放；点击卡片之外才停止。 */
export function shouldPauseCanvasVideo(active, container, target) {
  if (!active || !container || !target) return true;
  // window 失焦等事件的 target 不是 DOM 节点，contains 会抛 TypeError，按「卡片之外」处理。
  if (typeof Node !== 'undefined' && !(target instanceof Node)) return true;
  return !container.contains(target);
}
