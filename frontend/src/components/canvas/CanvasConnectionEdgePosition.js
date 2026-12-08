export function getCanvasEdgePointerPosition(event) {
  const clientX = event?.clientX;
  const clientY = event?.clientY;
  const screenMatrix = event?.currentTarget?.getScreenCTM?.();
  const point = event?.currentTarget?.ownerSVGElement?.createSVGPoint?.();

  if (!Number.isFinite(clientX) || !Number.isFinite(clientY) || !screenMatrix || !point) return null;

  point.x = clientX;
  point.y = clientY;
  const flowPoint = point.matrixTransform(screenMatrix.inverse());

  if (!Number.isFinite(flowPoint?.x) || !Number.isFinite(flowPoint?.y)) return null;
  return { x: flowPoint.x, y: flowPoint.y };
}

function getDistanceSquared(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function getNearestCanvasPathPoint(pathElement, pointerPosition, { sampleCount = 32, refineSteps = 8 } = {}) {
  if (!pathElement || !pointerPosition) return pointerPosition;
  if (typeof pathElement.getTotalLength !== 'function' || typeof pathElement.getPointAtLength !== 'function') return pointerPosition;

  let pathLength;
  try {
    pathLength = pathElement.getTotalLength();
  } catch {
    return pointerPosition;
  }
  if (!Number.isFinite(pathLength) || pathLength <= 0) return pointerPosition;

  const samples = Math.max(2, sampleCount);
  let bestLength = 0;
  let bestPoint = pathElement.getPointAtLength(0);
  let bestDistance = getDistanceSquared(bestPoint, pointerPosition);

  for (let index = 1; index <= samples; index += 1) {
    const length = pathLength * index / samples;
    const point = pathElement.getPointAtLength(length);
    const distance = getDistanceSquared(point, pointerPosition);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestPoint = point;
      bestLength = length;
    }
  }

  let lower = Math.max(0, bestLength - pathLength / samples);
  let upper = Math.min(pathLength, bestLength + pathLength / samples);
  const goldenRatio = (Math.sqrt(5) - 1) / 2;
  for (let step = 0; step < Math.max(0, refineSteps); step += 1) {
    const left = upper - (upper - lower) * goldenRatio;
    const right = lower + (upper - lower) * goldenRatio;
    const leftPoint = pathElement.getPointAtLength(left);
    const rightPoint = pathElement.getPointAtLength(right);
    if (getDistanceSquared(leftPoint, pointerPosition) <= getDistanceSquared(rightPoint, pointerPosition)) {
      upper = right;
    } else {
      lower = left;
    }
  }

  const refinedLength = (lower + upper) / 2;
  const refinedPoint = pathElement.getPointAtLength(refinedLength);
  return getDistanceSquared(refinedPoint, pointerPosition) <= bestDistance ? refinedPoint : bestPoint;
}
