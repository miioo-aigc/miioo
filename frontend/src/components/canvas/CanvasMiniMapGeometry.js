// 引擎会原地更新 nodeLookup，不能按 Map 引用判断是否移动。
export function createGeometrySelector() {
  let snapshot = [];
  return ({ nodeLookup }) => {
    let index = 0, next;
    for (const node of nodeLookup.values()) {
      const { x, y } = node.internals.positionAbsolute;
      const width = node.measured?.width ?? node.width;
      const height = node.measured?.height ?? node.height;
      const old = snapshot[index];
      if (!old || old.id !== node.id || old.type !== node.type || old.hidden !== node.hidden ||
        old.x !== x || old.y !== y || old.width !== width || old.height !== height) {
        next ??= snapshot.slice(0, index);
        next.push({ id: node.id, type: node.type, hidden: node.hidden, x, y, width, height });
      } else if (next) next.push(old);
      index++;
    }
    if (next) snapshot = next;
    else if (index < snapshot.length) snapshot = snapshot.slice(0, index);
    return snapshot;
  };
}

/** 小地图只使用正文边界；组合继续使用 React Flow 的外框。 */
export function getMiniMapRects(nodes, frames) {
  return nodes.filter((node) => !node.hidden).flatMap((node) => {
    const frame = node.type === 'canvasGroup'
      ? { x: 0, y: 0, width: node.width, height: node.height }
      : frames.get(node.id);
    if (!frame?.width || !frame?.height) return [];
    return [{ id: node.id, x: node.x + frame.x, y: node.y + frame.y,
      width: frame.width, height: frame.height }];
  });
}

export function getMiniMapBounds(rects) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const rect of rects) {
    left = Math.min(left, rect.x);
    top = Math.min(top, rect.y);
    right = Math.max(right, rect.x + rect.width);
    bottom = Math.max(bottom, rect.y + rect.height);
  }
  return { left, top, right, bottom };
}

export function getMiniMapView(rects, viewport, width = 174, height = 124) {
  return fitMiniMapBounds(getMiniMapBounds(rects), viewport, width, height);
}

export function fitMiniMapBounds(content, viewport, width = 174, height = 124) {
  const bounds = {
    left: Math.min(content.left, viewport.x), top: Math.min(content.top, viewport.y),
    right: Math.max(content.right, viewport.x + viewport.width),
    bottom: Math.max(content.bottom, viewport.y + viewport.height),
  };
  const scale = Math.max((bounds.right - bounds.left) / width,
    (bounds.bottom - bounds.top) / height, 0.001);
  return { x: (bounds.left + bounds.right - width * scale) / 2,
    y: (bounds.top + bounds.bottom - height * scale) / 2,
    width: width * scale, height: height * scale, scale };
}
