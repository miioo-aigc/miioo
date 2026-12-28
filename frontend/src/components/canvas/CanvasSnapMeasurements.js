/** 读取正文布局尺寸，不使用含输入框的节点尺寸或受拖动变形影响的屏幕矩形。 */
export function measureCanvasSnapFrames(container, observer) {
  const frames = new Map();
  container?.querySelectorAll('.react-flow__node').forEach((node) => {
    const frame = node.querySelector(':scope > .canvas-node > .canvas-node__frame');
    if (!frame) return;
    observer?.observe(frame);
    const { offsetWidth: width, offsetHeight: height } = frame;
    if (!width || !height) return;
    frames.set(node.dataset.id, {
      x: frame.offsetLeft, y: frame.offsetTop,
      width, height,
    });
  });
  return frames;
}

export function createSnapSession(container, zoom) {
  let frames;
  const invalidate = () => { frames = null; };
  const sizes = new ResizeObserver(entries => {
    for (const { target } of entries) {
      const frame = frames?.get(target.closest('.react-flow__node')?.dataset.id);
      if (!frame || frame.width !== target.offsetWidth || frame.height !== target.offsetHeight ||
          frame.x !== target.offsetLeft || frame.y !== target.offsetTop) {
        invalidate();
        break;
      }
    }
  });
  const structure = new MutationObserver(invalidate);
  structure.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-id'] });
  return {
    container, zoom,
    read() {
      if (structure.takeRecords().length) invalidate();
      if (!frames) {
        sizes.disconnect();
        frames = measureCanvasSnapFrames(container, sizes);
      }
      return frames;
    },
    dispose() { sizes.disconnect(); structure.disconnect(); invalidate(); },
  };
}
