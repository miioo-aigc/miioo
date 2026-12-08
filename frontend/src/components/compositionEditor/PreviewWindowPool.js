/** 每条可见视觉轨道保留当前段、前一段和后两段，沿用原窗口顺序。 */
export function previewWindowPool(windows, cursor) {
  const tracks = new Map();
  for (const window of windows) {
    const track = window.seg.track || 'V1';
    if (!tracks.has(track)) tracks.set(track, []);
    tracks.get(track).push(window);
  }
  const retained = new Set();
  for (const track of tracks.values()) {
    track.sort((a, b) => a.start - b.start);
    const current = track.filter(item => cursor >= item.start && cursor < item.end);
    const previous = track.filter(item => item.end <= cursor).sort((a, b) => b.end - a.end).slice(0, 1);
    const upcoming = track.filter(item => item.start > cursor).slice(0, 2);
    for (const item of [...current, ...previous, ...upcoming]) retained.add(item);
  }
  return windows.filter(item => retained.has(item));
}
