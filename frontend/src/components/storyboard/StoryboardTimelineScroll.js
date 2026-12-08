export function getHorizontalWheelDelta(event) {
  const deltaX = Number(event?.deltaX) || 0;
  const deltaY = Number(event?.deltaY) || 0;
  return Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
}

export function canScrollTimelineInDirection(container, delta) {
  if (!container || !delta) return false;
  const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
  if (delta < 0) return container.scrollLeft > 0;
  return container.scrollLeft < maxScrollLeft - 1;
}

export function getNearestVisibleScrollLeft(container, card) {
  if (!container || !card) return null;
  const visibleLeft = container.scrollLeft;
  const visibleRight = visibleLeft + container.clientWidth;
  const cardLeft = card.offsetLeft;
  const cardRight = cardLeft + card.offsetWidth;

  if (cardLeft < visibleLeft) return cardLeft;
  if (cardRight > visibleRight) return cardRight - container.clientWidth;
  return null;
}
