/** Keep the first visible round anchored; tail updates follow only near the bottom. */
export function captureConversationScroll(container) {
  const top = container.getBoundingClientRect().top;
  const round = [...container.querySelectorAll('[data-turn-id]')].find((node) => node.getBoundingClientRect().bottom > top);
  return { height: container.scrollHeight, scrollTop: container.scrollTop,
    nearBottom: container.scrollHeight - container.scrollTop - container.clientHeight <= 80,
    anchorId: round?.dataset.turnId, anchorOffset: round ? round.getBoundingClientRect().top - top : 0 };
}
export function restoreConversationScroll(container, previous, { initial = false } = {}) {
  if (initial || !previous || previous.nearBottom) {
    container.scrollTop = container.scrollHeight;
    return;
  }
  const anchor = [...container.querySelectorAll('[data-turn-id]')].find((node) => node.dataset.turnId === previous.anchorId);
  if (anchor) container.scrollTop += anchor.getBoundingClientRect().top - container.getBoundingClientRect().top - previous.anchorOffset;
  else container.scrollTop = previous.scrollTop;
}
